#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const config = {
  trials: Number(process.env.EXPERIMENT_COMPARISON_TRIALS || 3),
  outputRoot:
    process.env.EXPERIMENT_COMPARISON_OUTPUT_ROOT || 'artifacts/comparisons',
  week7Runner:
    process.env.EXPERIMENT_WEEK7_RUNNER || 'scripts/run-week7-study.mjs',
  authBaseUrl: process.env.AUTH_BASE_URL || 'http://localhost:3001/api',
  listingBaseUrl: process.env.LISTING_BASE_URL || 'http://localhost:3002/api',
  notificationBaseUrl:
    process.env.NOTIFICATION_BASE_URL || 'http://localhost:3003/api',
  rabbitBaseUrl: process.env.RABBIT_BASE_URL || 'http://localhost:15672/api',
  rabbitUsername: process.env.RABBITMQ_USERNAME || 'guest',
  rabbitPassword: process.env.RABBITMQ_PASSWORD || 'guest',
  queueName: process.env.LISTING_EVENTS_QUEUE || 'listing-events',
  userEmail:
    process.env.EXPERIMENT_USER_EMAIL || 'verification-runner@mun.ca',
  userPassword:
    process.env.EXPERIMENT_USER_PASSWORD || 'Verification123!',
  userFirstName:
    process.env.EXPERIMENT_USER_FIRST_NAME || 'Verification Runner',
  settleTimeoutMs: Number(process.env.EXPERIMENT_SETTLE_TIMEOUT_MS || 20000),
  settlePollMs: Number(process.env.EXPERIMENT_SETTLE_POLL_MS || 1000),
  settleStableCycles: Number(
    process.env.EXPERIMENT_SETTLE_STABLE_CYCLES || 3,
  ),
  serviceReadyTimeoutMs: Number(
    process.env.EXPERIMENT_SERVICE_READY_TIMEOUT_MS || 120000,
  ),
  fetchRetryCount: Number(process.env.EXPERIMENT_FETCH_RETRY_COUNT || 5),
  fetchRetryDelayMs: Number(process.env.EXPERIMENT_FETCH_RETRY_DELAY_MS || 2000),
};

async function main() {
  const comparisonDir = path.join(config.outputRoot, timestampSlug());
  await mkdir(comparisonDir, { recursive: true });

  const baseline = await runBaselineStudy(comparisonDir);
  const faultStudy = await runFaultStudy();
  const comparison = buildComparisonSummary(baseline, faultStudy);

  await writeJson(path.join(comparisonDir, 'baseline-summary.json'), baseline);
  await writeJson(path.join(comparisonDir, 'fault-study-summary.json'), {
    studyDirectory: faultStudy.studyDirectory,
    aggregate: faultStudy.aggregate,
    trials: faultStudy.trials,
  });
  await writeJson(
    path.join(comparisonDir, 'comparison-summary.json'),
    comparison,
  );
  await writeFile(
    path.join(comparisonDir, 'comparison-report.md'),
    buildComparisonReport(comparison),
    'utf8',
  );

  console.log(`Week 8 comparison complete: ${comparisonDir}`);
}

async function runBaselineStudy(comparisonDir) {
  await waitForServices();
  const user = await ensureUserAndSession();

  const study = {
    startedAt: new Date().toISOString(),
    trials: [],
  };

  for (let trial = 1; trial <= config.trials; trial += 1) {
    await resetAllFaults();
    await waitForSystemIdle();

    const beforeSummary = await getNotificationSummary();
    const beforeDeliveries = await getNotificationDeliveries();
    const authResponse = await getOwnListings(user.cookie);
    requireOk(authResponse, `Baseline auth request failed in trial ${trial}`);

    const listingResponse = await createListing(user.cookie, `baseline-${trial}`);
    const settled = await waitForListingDelivery(
      listingResponse.json?.id,
      beforeDeliveries,
    );

    const afterSummary = settled.summary;
    const delivery = settled.delivery;
    const queue = await getQueueState();
    const trialRecord = {
      trial,
      authLatencyMs: authResponse.durationMs,
      beforeSummary,
      afterSummary,
      processedDelta: afterSummary.processed - beforeSummary.processed,
      duplicateDelta:
        afterSummary.duplicatesIgnored - beforeSummary.duplicatesIgnored,
      failureDelta: afterSummary.failed - beforeSummary.failed,
      endQueueMessages: Number(queue.messages || 0),
      deliveryStatus: delivery?.status ?? null,
      expectationMet:
        authResponse.ok &&
        (afterSummary.processed - beforeSummary.processed) === 1 &&
        (afterSummary.duplicatesIgnored - beforeSummary.duplicatesIgnored) === 0 &&
        (afterSummary.failed - beforeSummary.failed) === 0 &&
        Number(queue.messages || 0) === 0 &&
        delivery?.status === 'PROCESSED',
    };

    study.trials.push(trialRecord);
  }

  study.finishedAt = new Date().toISOString();
  study.aggregate = buildBaselineAggregate(study.trials);
  await writeFile(
    path.join(comparisonDir, 'baseline-trial-summary.csv'),
    buildBaselineCsv(study.trials),
    'utf8',
  );
  return study;
}

function buildBaselineAggregate(trials) {
  return {
    totalTrials: trials.length,
    passRate: passRate(trials, 'expectationMet'),
    metricSummary: {
      authLatencyMs: summariseNumbers(trials.map((trial) => trial.authLatencyMs)),
      processedDelta: summariseNumbers(
        trials.map((trial) => trial.processedDelta),
      ),
      duplicateDelta: summariseNumbers(
        trials.map((trial) => trial.duplicateDelta),
      ),
      failureDelta: summariseNumbers(trials.map((trial) => trial.failureDelta)),
      endQueueMessages: summariseNumbers(
        trials.map((trial) => trial.endQueueMessages),
      ),
    },
  };
}

async function runFaultStudy() {
  const result = spawnSync('node', [config.week7Runner], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      EXPERIMENT_STUDY_TRIALS: String(config.trials),
    },
    maxBuffer: 1024 * 1024 * 10,
  });

  const stdout = result.stdout || '';
  const stderr = result.stderr || '';
  const combined = `${stdout}\n${stderr}`;
  const match = combined.match(/Week 7 study complete:\s+(.+)\s*$/m);
  const studyDirectory = match?.[1]?.trim();

  if (result.status !== 0 || !studyDirectory) {
    throw new Error(`Week 7 study failed:\n${combined}`);
  }

  const summary = await readJson(path.join(studyDirectory, 'study-summary.json'));
  return {
    studyDirectory,
    ...summary,
  };
}

function buildComparisonSummary(baseline, faultStudy) {
  const baselineMetrics = baseline.aggregate.metricSummary;
  const faultMetrics = faultStudy.aggregate.metricSummary;

  return {
    startedAt: baseline.startedAt,
    finishedAt: new Date().toISOString(),
    baseline: {
      totalTrials: baseline.aggregate.totalTrials,
      passRate: baseline.aggregate.passRate,
      metrics: baselineMetrics,
    },
    faultStudy: {
      studyDirectory: faultStudy.studyDirectory,
      totalTrials: faultStudy.aggregate.totalTrials,
      passRates: faultStudy.aggregate.experimentPassRate,
      metrics: faultMetrics,
    },
    comparisons: {
      authLatencyIncreaseMs:
        faultMetrics.authDelayMs.mean - baselineMetrics.authLatencyMs.mean,
      duplicateDeltaIncrease:
        faultMetrics.duplicateDelta.mean - baselineMetrics.duplicateDelta.mean,
      failureDeltaIncrease:
        faultMetrics.failureDelta.mean - baselineMetrics.failureDelta.mean,
      pauseQueueIncrease:
        faultMetrics.pauseQueuedMessages.mean - baselineMetrics.endQueueMessages.mean,
      processedDeltaIncrease:
        faultMetrics.pauseProcessedDelta.mean - baselineMetrics.processedDelta.mean,
    },
    conclusions: [
      `Baseline protected-route latency averaged ${baselineMetrics.authLatencyMs.mean} ms, while injected auth delay averaged ${faultMetrics.authDelayMs.mean} ms.`,
      `Baseline duplicate delta remained ${baselineMetrics.duplicateDelta.mean}, while duplicate-fault trials averaged ${faultMetrics.duplicateDelta.mean}.`,
      `Baseline failure delta remained ${baselineMetrics.failureDelta.mean}, while notification-failure trials averaged ${faultMetrics.failureDelta.mean}.`,
      `Baseline queue backlog averaged ${baselineMetrics.endQueueMessages.mean}, while pause/recovery trials averaged ${faultMetrics.pauseQueuedMessages.mean} queued messages before recovery.`,
    ],
  };
}

function buildComparisonReport(comparison) {
  return `# Week 8 Comparison Report

## Overview

- Baseline trials: ${comparison.baseline.totalTrials}
- Fault-study trials: ${comparison.faultStudy.totalTrials}
- Baseline pass rate: ${formatPassRate(comparison.baseline.passRate)}
- Fault duplicate pass rate: ${formatPassRate(
    comparison.faultStudy.passRates.duplicateEvents,
  )}
- Fault notification failure pass rate: ${formatPassRate(
    comparison.faultStudy.passRates.notificationFailure,
  )}
- Fault pause/recovery pass rate: ${formatPassRate(
    comparison.faultStudy.passRates.notificationPauseRecovery,
  )}
- Fault auth delay pass rate: ${formatPassRate(
    comparison.faultStudy.passRates.authDelay,
  )}

## Baseline vs Fault

- Baseline auth latency mean: ${comparison.baseline.metrics.authLatencyMs.mean} ms
- Fault auth delay mean: ${comparison.faultStudy.metrics.authDelayMs.mean} ms
- Auth latency increase: ${comparison.comparisons.authLatencyIncreaseMs} ms

- Baseline duplicate delta mean: ${comparison.baseline.metrics.duplicateDelta.mean}
- Fault duplicate delta mean: ${comparison.faultStudy.metrics.duplicateDelta.mean}
- Duplicate delta increase: ${comparison.comparisons.duplicateDeltaIncrease}

- Baseline failure delta mean: ${comparison.baseline.metrics.failureDelta.mean}
- Fault failure delta mean: ${comparison.faultStudy.metrics.failureDelta.mean}
- Failure delta increase: ${comparison.comparisons.failureDeltaIncrease}

- Baseline queue messages mean: ${comparison.baseline.metrics.endQueueMessages.mean}
- Fault paused queue mean: ${comparison.faultStudy.metrics.pauseQueuedMessages.mean}
- Queue increase: ${comparison.comparisons.pauseQueueIncrease}

## Conclusions

${comparison.conclusions.map((line) => `- ${line}`).join('\n')}
`;
}

async function ensureUserAndSession() {
  const seedResponse = await httpJson(`${config.authBaseUrl}/test-support/seed-user`, {
    method: 'POST',
    json: {
      email: config.userEmail,
      password: config.userPassword,
      firstName: config.userFirstName,
      verified: true,
    },
  });
  requireOk(seedResponse, 'Failed to seed comparison user');

  const loginResponse = await httpJson(`${config.authBaseUrl}/auth/login`, {
    method: 'POST',
    json: {
      email: config.userEmail,
      password: config.userPassword,
    },
  });
  requireOk(loginResponse, 'Failed to log in comparison user');

  const cookie = extractCookie(loginResponse);
  if (!cookie) {
    throw new Error('Comparison login did not return a session cookie');
  }

  return { cookie };
}

async function waitForServices() {
  const startedAt = Date.now();
  while (Date.now() - startedAt < config.serviceReadyTimeoutMs) {
    const probes = await Promise.all([
      probeHealth(`${config.authBaseUrl}/health`),
      probeHealth(`${config.listingBaseUrl}/health`),
      probeHealth(`${config.notificationBaseUrl}/health`),
    ]);
    if (probes.every(Boolean)) return;
    await sleep(config.fetchRetryDelayMs);
  }
  throw new Error('Services did not become ready for week 8 comparison');
}

async function probeHealth(url) {
  try {
    const response = await httpJson(url);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForSystemIdle() {
  let stableCycles = 0;
  let previousKey = null;
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const queue = await getQueueState();
    const summary = await getNotificationSummary();
    const currentKey = JSON.stringify({
      messages: Number(queue.messages || 0),
      ready: Number(queue.messages_ready || 0),
      total: summary.total,
      processed: summary.processed,
      failed: summary.failed,
      duplicatesIgnored: summary.duplicatesIgnored,
    });

    if (
      Number(queue.messages || 0) === 0 &&
      Number(queue.messages_ready || 0) === 0 &&
      currentKey === previousKey
    ) {
      stableCycles += 1;
      if (stableCycles >= config.settleStableCycles) return;
    } else {
      stableCycles = 0;
    }

    previousKey = currentKey;
    await sleep(config.settlePollMs);
  }

  throw new Error('System did not settle during week 8 baseline preparation');
}

async function waitForListingDelivery(listingId, beforeDeliveries) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const summary = await getNotificationSummary();
    const deliveries = await getNotificationDeliveries();
    const delivery = findDeliveryForListing(deliveries, listingId, beforeDeliveries);
    const queue = await getQueueState();
    if (delivery && Number(queue.messages || 0) === 0) {
      return { summary, delivery };
    }
    await sleep(config.settlePollMs);
  }

  const summary = await getNotificationSummary();
  const deliveries = await getNotificationDeliveries();
  return {
    summary,
    delivery: findDeliveryForListing(deliveries, listingId, beforeDeliveries),
  };
}

async function resetAllFaults() {
  await Promise.all([
    deleteFault(config.authBaseUrl),
    deleteFault(config.listingBaseUrl),
    deleteFault(config.notificationBaseUrl),
  ]);
}

async function deleteFault(baseUrl) {
  return httpJson(`${baseUrl}/test-support/faults`, {
    method: 'DELETE',
  }).catch(() => null);
}

async function getOwnListings(cookie) {
  return httpJson(`${config.listingBaseUrl}/me/listings`, {
    headers: { cookie },
  });
}

async function createListing(cookie, suffix) {
  const response = await httpJson(`${config.listingBaseUrl}/me/listings`, {
    method: 'POST',
    headers: { cookie },
    json: {
      title: `Comparison ${suffix} ${Date.now()}`,
      description: 'Automated comparison listing',
      price: 25,
      category: 'Verification',
      city: "St. John's",
      campus: "St. John's",
      imageUrls: [],
    },
  });
  requireOk(response, 'Failed to create baseline comparison listing');
  return response;
}

async function getNotificationSummary() {
  const response = await httpJson(
    `${config.notificationBaseUrl}/notifications/debug/summary`,
  );
  requireOk(response, 'Failed to read notification summary');
  return response.json;
}

async function getNotificationDeliveries() {
  const response = await httpJson(
    `${config.notificationBaseUrl}/notifications/debug`,
  );
  requireOk(response, 'Failed to read notification deliveries');
  return Array.isArray(response.json) ? response.json : [];
}

async function getQueueState() {
  const encodedVhost = encodeURIComponent('/');
  const encodedQueue = encodeURIComponent(config.queueName);
  const response = await fetchWithRetry(
    `${config.rabbitBaseUrl}/queues/${encodedVhost}/${encodedQueue}`,
    {
      headers: {
        Authorization: basicAuth(config.rabbitUsername, config.rabbitPassword),
      },
    },
  );
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Queue lookup failed: HTTP ${response.status} ${text}`);
  }
  return safeJson(text) ?? {};
}

function findDeliveryForListing(deliveries, listingId, previousDeliveries = []) {
  if (!listingId) return null;
  const previousIds = new Set(previousDeliveries.map((delivery) => delivery.eventId));
  const matches = deliveries.filter((delivery) => delivery.listingId === listingId);
  return (
    matches.find((delivery) => !previousIds.has(delivery.eventId)) ||
    matches[0] ||
    null
  );
}

async function httpJson(url, options = {}) {
  const startedAt = Date.now();
  const response = await fetchWithRetry(url, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      ...(options.json ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    body: options.json ? JSON.stringify(options.json) : options.body,
  });

  const bodyText = await response.text();
  return {
    ok: response.ok,
    status: response.status,
    headers: toHeaderObject(response),
    json: safeJson(bodyText),
    bodyText,
    durationMs: Date.now() - startedAt,
  };
}

async function fetchWithRetry(url, init) {
  let lastError;
  for (let attempt = 0; attempt <= config.fetchRetryCount; attempt += 1) {
    try {
      return await fetch(url, init);
    } catch (error) {
      lastError = error;
      if (attempt === config.fetchRetryCount) break;
      await sleep(config.fetchRetryDelayMs);
    }
  }
  throw lastError;
}

function buildBaselineCsv(trials) {
  const header = [
    'trial',
    'auth_latency_ms',
    'processed_delta',
    'duplicate_delta',
    'failure_delta',
    'end_queue_messages',
    'delivery_status',
    'expectation_met',
  ];

  const rows = trials.map((trial) => [
    trial.trial,
    trial.authLatencyMs,
    trial.processedDelta,
    trial.duplicateDelta,
    trial.failureDelta,
    trial.endQueueMessages,
    trial.deliveryStatus,
    trial.expectationMet,
  ]);

  return [header, ...rows]
    .map((row) => row.map(csvEscape).join(','))
    .join('\n')
    .concat('\n');
}

function passRate(items, key) {
  const passed = items.filter((item) => item[key]).length;
  return {
    passed,
    total: items.length,
    ratio: Number((passed / Math.max(1, items.length)).toFixed(3)),
  };
}

function summariseNumbers(values) {
  const usable = values.filter((value) => Number.isFinite(value));
  if (!usable.length) {
    return { count: 0, min: null, max: null, mean: null };
  }
  const sum = usable.reduce((total, value) => total + value, 0);
  return {
    count: usable.length,
    min: Math.min(...usable),
    max: Math.max(...usable),
    mean: Number((sum / usable.length).toFixed(2)),
  };
}

function formatPassRate(value) {
  return `${value.passed}/${value.total} (${value.ratio})`;
}

function requireOk(response, message) {
  if (response.ok) return;
  throw new Error(
    `${message}: HTTP ${response.status} ${response.bodyText?.slice(0, 500) || ''}`,
  );
}

function extractCookie(response) {
  const header = response.headers['set-cookie'];
  return header ? header.split(';')[0] : null;
}

function toHeaderObject(response) {
  const headers = Object.fromEntries(response.headers.entries());
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) headers['set-cookie'] = setCookie;
  return headers;
}

function csvEscape(value) {
  const stringValue = String(value ?? '');
  if (stringValue.includes(',') || stringValue.includes('"')) {
    return `"${stringValue.replaceAll('"', '""')}"`;
  }
  return stringValue;
}

function basicAuth(username, password) {
  const token = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${token}`;
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function timestampSlug() {
  return new Date().toISOString().replaceAll(':', '-').replace(/\..+/, '');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
