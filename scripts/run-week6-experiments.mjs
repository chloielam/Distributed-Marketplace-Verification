#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const config = {
  authBaseUrl: process.env.AUTH_BASE_URL || 'http://localhost:3001/api',
  listingBaseUrl: process.env.LISTING_BASE_URL || 'http://localhost:3002/api',
  notificationBaseUrl:
    process.env.NOTIFICATION_BASE_URL || 'http://localhost:3003/api',
  rabbitBaseUrl: process.env.RABBIT_BASE_URL || 'http://localhost:15672/api',
  rabbitUsername: process.env.RABBITMQ_USERNAME || 'guest',
  rabbitPassword: process.env.RABBITMQ_PASSWORD || 'guest',
  queueName: process.env.LISTING_EVENTS_QUEUE || 'listing-events',
  outputRoot:
    process.env.EXPERIMENT_OUTPUT_ROOT || 'artifacts/experiments',
  userEmail:
    process.env.EXPERIMENT_USER_EMAIL || 'verification-runner@mun.ca',
  userPassword:
    process.env.EXPERIMENT_USER_PASSWORD || 'Verification123!',
  userFirstName:
    process.env.EXPERIMENT_USER_FIRST_NAME || 'Verification Runner',
  authDelayMs: Number(process.env.EXPERIMENT_AUTH_DELAY_MS || 2000),
  notificationDelayMs: Number(
    process.env.EXPERIMENT_NOTIFICATION_DELAY_MS || 3000,
  ),
  duplicatePublishes: Number(
    process.env.EXPERIMENT_DUPLICATE_PUBLISHES || 2,
  ),
  processingWaitMs: Number(process.env.EXPERIMENT_PROCESSING_WAIT_MS || 5000),
  recoveryWaitMs: Number(process.env.EXPERIMENT_RECOVERY_WAIT_MS || 7000),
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

const composeCommand = detectComposeCommand();
const serviceMap = {
  auth: {
    name: 'auth-service',
    baseUrl: config.authBaseUrl,
  },
  listing: {
    name: 'listing-service',
    baseUrl: config.listingBaseUrl,
  },
  notification: {
    name: 'notification-service',
    baseUrl: config.notificationBaseUrl,
  },
};

const summary = {
  startedAt: new Date().toISOString(),
  status: 'running',
  config,
  outputDirectory: '',
  composeCommand,
  experiments: [],
};

async function main() {
  const runDir = path.join(config.outputRoot, timestampSlug());
  summary.outputDirectory = runDir;
  await mkdir(path.join(runDir, 'baseline'), { recursive: true });

  await writeJson(path.join(runDir, 'run-config.json'), config);
  await writeJson(path.join(runDir, 'compose-command.json'), {
    composeCommand,
  });

  await waitForServices(runDir);
  await snapshotHealth(path.join(runDir, 'baseline'));
  await snapshotMetrics(path.join(runDir, 'baseline', 'metrics'));
  const user = await ensureUserAndSession(path.join(runDir, 'baseline'));

  await runExperiment(runDir, 'duplicate-events', async (dir) => {
    await resetAllFaults();
    await waitForSystemIdle(dir, 'before-duplicate-events');
    const beforeSummary = await getNotificationSummary();
    const beforeDeliveries = await getNotificationDeliveries();
    const faultConfig = await setFault(
      serviceMap.listing.baseUrl,
      { listingCreatedDuplicatePublishes: config.duplicatePublishes },
      dir,
      'listing-fault.json',
    );

    const listingResponse = await createListing(user.cookie, 'duplicate-events');
    const settled = await waitForDuplicateOutcome(
      listingResponse.json?.id,
      beforeDeliveries,
      beforeSummary,
      config.duplicatePublishes,
      dir,
      'duplicate-settle',
    );

    const afterSummary = settled.summary;
    const afterDeliveries = settled.deliveries;
    const delivery = settled.delivery;

    await writeJson(path.join(dir, 'result.json'), {
      faultConfig,
      listingResponse: compactResponse(listingResponse),
      beforeSummary,
      afterSummary,
      delivery,
      expectationMet:
        Boolean(delivery) &&
        Number(delivery.duplicateCount || 0) >= config.duplicatePublishes,
    });
  });

  await runExperiment(runDir, 'notification-failure', async (dir) => {
    await resetAllFaults();
    await waitForSystemIdle(dir, 'before-notification-failure');
    const beforeSummary = await getNotificationSummary();
    const beforeDeliveries = await getNotificationDeliveries();
    const faultConfig = await setFault(
      serviceMap.notification.baseUrl,
      { forceNotificationProcessingFailure: true },
      dir,
      'notification-fault.json',
    );

    const listingResponse = await createListing(
      user.cookie,
      'notification-failure',
    );
    const settled = await waitForListingDelivery(
      listingResponse.json?.id,
      beforeDeliveries,
      dir,
      'notification-failure-settle',
    );

    const afterSummary = settled.summary;
    const delivery = settled.delivery;

    await writeJson(path.join(dir, 'result.json'), {
      faultConfig,
      listingResponse: compactResponse(listingResponse),
      beforeSummary,
      afterSummary,
      delivery,
      expectationMet: delivery?.status === 'FAILED',
    });
  });

  await runExperiment(runDir, 'notification-pause-recovery', async (dir) => {
    await resetAllFaults();
    await waitForSystemIdle(dir, 'before-notification-pause-recovery');
    const beforeSummary = await getNotificationSummary();
    const beforeDeliveries = await getNotificationDeliveries();
    const faultConfig = await setFault(
      serviceMap.notification.baseUrl,
      { pauseNotificationConsumer: true },
      dir,
      'notification-fault.json',
    );

    const createdListings = [];
    createdListings.push(
      compactResponse(await createListing(user.cookie, 'pause-recovery-a')),
    );
    createdListings.push(
      compactResponse(await createListing(user.cookie, 'pause-recovery-b')),
    );

    const pausedQueue = await waitForQueueBacklog(
      createdListings.length,
      dir,
      'pause-backlog',
    );
    const pausedSummary = await getNotificationSummary();
    await writeJson(path.join(dir, 'paused-state.json'), {
      faultConfig,
      createdListings,
      pausedQueue,
      pausedSummary,
    });

    await deleteFault(serviceMap.notification.baseUrl);
    const recovered = await waitForListingsProcessed(
      createdListings.map((listing) => listing.json?.id).filter(Boolean),
      beforeDeliveries,
      dir,
      'pause-recovery-settle',
    );

    const recoveredQueue = recovered.queue;
    const recoveredSummary = recovered.summary;
    const deliveries = recovered.deliveries;

    await writeJson(path.join(dir, 'result.json'), {
      beforeSummary,
      pausedQueue,
      pausedSummary,
      recoveredQueue,
      recoveredSummary,
      deliveries: deliveries.filter((delivery) =>
        createdListings.some((listing) => listing.json?.id === delivery.listingId),
      ),
      expectationMet:
        Number(pausedQueue.messages || 0) >= createdListings.length &&
        createdListings.every((listing) =>
          deliveries.some(
            (delivery) =>
              delivery.listingId === listing.json?.id &&
              delivery.status === 'PROCESSED',
          ),
        ),
    });
  });

  await runExperiment(runDir, 'auth-forced-failure', async (dir) => {
    await resetAllFaults();
    await waitForSystemIdle(dir, 'before-auth-forced-failure');
    const faultConfig = await setFault(
      serviceMap.auth.baseUrl,
      { forceAuthValidationFailure: true },
      dir,
      'auth-fault.json',
    );
    const response = await getOwnListings(user.cookie);

    await writeJson(path.join(dir, 'result.json'), {
      faultConfig,
      response: compactResponse(response),
      expectationMet: response.status === 401,
    });
  });

  await runExperiment(runDir, 'auth-delay', async (dir) => {
    await resetAllFaults();
    await waitForSystemIdle(dir, 'before-auth-delay');
    const faultConfig = await setFault(
      serviceMap.auth.baseUrl,
      { authValidationDelayMs: config.authDelayMs },
      dir,
      'auth-fault.json',
    );
    const response = await getOwnListings(user.cookie);

    await writeJson(path.join(dir, 'result.json'), {
      faultConfig,
      response: compactResponse(response),
      expectationMet:
        response.ok && response.durationMs >= Math.max(500, config.authDelayMs - 200),
    });
  });

  await resetAllFaults();
  const failedExperiments = summary.experiments.filter(
    (experiment) => experiment.status !== 'completed',
  );
  summary.status = failedExperiments.length ? 'failed' : 'completed';
  summary.finishedAt = new Date().toISOString();
  await writeJson(path.join(runDir, 'summary.json'), summary);

  if (failedExperiments.length) {
    throw new Error(
      `Week 6 experiments failed: ${failedExperiments
        .map((experiment) => experiment.name)
        .join(', ')}`,
    );
  }

  console.log(`Experiment run complete: ${runDir}`);
}

async function runExperiment(runDir, name, callback) {
  const dir = path.join(runDir, name);
  await mkdir(dir, { recursive: true });
  const startedAt = new Date();
  const startedIso = startedAt.toISOString();

  const record = {
    name,
    startedAt: startedIso,
    status: 'completed',
  };

  try {
    await callback(dir);
  } catch (error) {
    record.status = 'failed';
    record.error = error instanceof Error ? error.message : String(error);
    await writeJson(path.join(dir, 'error.json'), {
      message: record.error,
      stack: error instanceof Error ? error.stack : undefined,
    });
  } finally {
    await bestEffort(() => snapshotMetrics(path.join(dir, 'metrics')));
    await bestEffort(() => snapshotHealth(path.join(dir, 'health')));
    await bestEffort(() => captureLogs(startedIso, path.join(dir, 'logs')));
    record.finishedAt = new Date().toISOString();
    summary.experiments.push(record);
  }
}

async function ensureUserAndSession(dir) {
  const seedPayload = {
    email: config.userEmail,
    password: config.userPassword,
    firstName: config.userFirstName,
    verified: true,
  };

  const seedResponse = await httpJson(
    `${config.authBaseUrl}/test-support/seed-user`,
    {
      method: 'POST',
      json: seedPayload,
    },
  );
  requireOk(seedResponse, 'Failed to seed experiment user');
  await writeJson(path.join(dir, 'seed-user.json'), compactResponse(seedResponse));

  const loginResponse = await httpJson(`${config.authBaseUrl}/auth/login`, {
    method: 'POST',
    json: {
      email: config.userEmail,
      password: config.userPassword,
    },
  });
  requireOk(loginResponse, 'Failed to log in experiment user');

  const cookie = extractCookie(loginResponse);
  if (!cookie) {
    throw new Error('Auth login did not return a session cookie');
  }

  await writeJson(path.join(dir, 'login.json'), {
    ...compactResponse(loginResponse),
    cookieCaptured: true,
  });

  return { cookie };
}

async function snapshotHealth(dir) {
  await mkdir(dir, { recursive: true });
  await writeJson(path.join(dir, 'auth-service.json'), compactResponse(
    await httpJson(`${config.authBaseUrl}/health`),
  ));
  await writeJson(path.join(dir, 'listing-service.json'), compactResponse(
    await httpJson(`${config.listingBaseUrl}/health`),
  ));
  await writeJson(path.join(dir, 'notification-service.json'), compactResponse(
    await httpJson(`${config.notificationBaseUrl}/health`),
  ));
}

async function waitForSystemIdle(dir, label) {
  const attempts = [];
  let stableCycles = 0;
  let previousKey = null;
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const queue = await getQueueState();
    const summary = await getNotificationSummary();
    const snapshot = {
      checkedAt: new Date().toISOString(),
      queueMessages: Number(queue.messages || 0),
      queueReadyMessages: Number(queue.messages_ready || 0),
      summary,
    };
    attempts.push(snapshot);

    const currentKey = JSON.stringify({
      messages: snapshot.queueMessages,
      ready: snapshot.queueReadyMessages,
      total: summary.total,
      processed: summary.processed,
      failed: summary.failed,
      duplicatesIgnored: summary.duplicatesIgnored,
    });

    if (
      snapshot.queueMessages === 0 &&
      snapshot.queueReadyMessages === 0 &&
      currentKey === previousKey
    ) {
      stableCycles += 1;
      if (stableCycles >= config.settleStableCycles) {
        await writeJson(path.join(dir, `${label}.json`), {
          settled: true,
          attempts,
        });
        return true;
      }
    } else {
      stableCycles = 0;
    }

    previousKey = currentKey;
    await sleep(config.settlePollMs);
  }

  await writeJson(path.join(dir, `${label}.json`), {
    settled: false,
    attempts,
  });
  throw new Error(`System did not settle before ${label}`);
}

async function waitForServices(runDir) {
  const startedAt = Date.now();
  const attempts = [];

  while (Date.now() - startedAt < config.serviceReadyTimeoutMs) {
    const probe = await Promise.all([
      probeHealth(`${config.authBaseUrl}/health`, 'auth-service'),
      probeHealth(`${config.listingBaseUrl}/health`, 'listing-service'),
      probeHealth(`${config.notificationBaseUrl}/health`, 'notification-service'),
    ]);

    attempts.push({
      checkedAt: new Date().toISOString(),
      probe,
    });

    if (probe.every((entry) => entry.ok)) {
      await writeJson(path.join(runDir, 'service-readiness.json'), {
        ready: true,
        attempts,
      });
      return;
    }

    await sleep(config.fetchRetryDelayMs);
  }

  await writeJson(path.join(runDir, 'service-readiness.json'), {
    ready: false,
    attempts,
  });
  throw new Error(
    `Services did not become ready within ${config.serviceReadyTimeoutMs}ms`,
  );
}

async function snapshotMetrics(dir) {
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, 'auth-service.prom'),
    await httpText(`${config.authBaseUrl}/metrics`),
    'utf8',
  );
  await writeFile(
    path.join(dir, 'listing-service.prom'),
    await httpText(`${config.listingBaseUrl}/metrics`),
    'utf8',
  );
  await writeFile(
    path.join(dir, 'notification-service.prom'),
    await httpText(`${config.notificationBaseUrl}/metrics`),
    'utf8',
  );
}

async function captureLogs(since, dir) {
  await mkdir(dir, { recursive: true });
  for (const service of Object.values(serviceMap)) {
    const contents = getComposeLogs(service.name, since);
    await writeFile(path.join(dir, `${service.name}.log`), contents, 'utf8');
  }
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

async function setFault(baseUrl, payload, dir, fileName) {
  const response = await httpJson(`${baseUrl}/test-support/faults`, {
    method: 'POST',
    json: payload,
  });
  requireOk(response, `Failed to configure fault on ${baseUrl}`);
  await writeJson(path.join(dir, fileName), compactResponse(response));
  return response.json;
}

async function getOwnListings(cookie) {
  return httpJson(`${config.listingBaseUrl}/me/listings`, {
    headers: {
      cookie,
    },
  });
}

async function createListing(cookie, suffix) {
  const response = await httpJson(`${config.listingBaseUrl}/me/listings`, {
    method: 'POST',
    headers: {
      cookie,
    },
    json: {
      title: `Verification ${suffix} ${Date.now()}`,
      description: 'Automated experiment listing',
      price: 25,
      category: 'Verification',
      city: "St. John's",
      campus: "St. John's",
      imageUrls: [],
    },
  });
  requireOk(response, 'Failed to create experiment listing');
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

async function waitForDuplicateOutcome(
  listingId,
  beforeDeliveries,
  beforeSummary,
  expectedDuplicatePublishes,
  dir,
  label,
) {
  const attempts = [];
  const targetDuplicates = beforeSummary.duplicatesIgnored + expectedDuplicatePublishes;
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const summary = await getNotificationSummary();
    const deliveries = await getNotificationDeliveries();
    const delivery = findDeliveryForListing(deliveries, listingId, beforeDeliveries);
    const queue = await getQueueState();
    const snapshot = {
      checkedAt: new Date().toISOString(),
      summary,
      queueMessages: Number(queue.messages || 0),
      delivery,
    };
    attempts.push(snapshot);

    if (
      delivery &&
      Number(delivery.duplicateCount || 0) >= expectedDuplicatePublishes &&
      summary.duplicatesIgnored >= targetDuplicates &&
      Number(queue.messages || 0) === 0
    ) {
      await writeJson(path.join(dir, `${label}.json`), {
        settled: true,
        attempts,
      });
      return { summary, deliveries, delivery };
    }

    await sleep(config.settlePollMs);
  }

  const summary = await getNotificationSummary();
  const deliveries = await getNotificationDeliveries();
  const delivery = findDeliveryForListing(deliveries, listingId, beforeDeliveries);
  await writeJson(path.join(dir, `${label}.json`), {
    settled: false,
    attempts,
    finalSummary: summary,
    finalDelivery: delivery,
  });
  return { summary, deliveries, delivery };
}

async function waitForListingDelivery(listingId, beforeDeliveries, dir, label) {
  const attempts = [];
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const summary = await getNotificationSummary();
    const deliveries = await getNotificationDeliveries();
    const delivery = findDeliveryForListing(deliveries, listingId, beforeDeliveries);
    const queue = await getQueueState();
    attempts.push({
      checkedAt: new Date().toISOString(),
      summary,
      queueMessages: Number(queue.messages || 0),
      delivery,
    });

    if (delivery && Number(queue.messages || 0) === 0) {
      await writeJson(path.join(dir, `${label}.json`), {
        settled: true,
        attempts,
      });
      return { summary, deliveries, delivery };
    }

    await sleep(config.settlePollMs);
  }

  const summary = await getNotificationSummary();
  const deliveries = await getNotificationDeliveries();
  const delivery = findDeliveryForListing(deliveries, listingId, beforeDeliveries);
  await writeJson(path.join(dir, `${label}.json`), {
    settled: false,
    attempts,
    finalSummary: summary,
    finalDelivery: delivery,
  });
  return { summary, deliveries, delivery };
}

async function waitForQueueBacklog(minMessages, dir, label) {
  const attempts = [];
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const queue = await getQueueState();
    attempts.push({
      checkedAt: new Date().toISOString(),
      messages: Number(queue.messages || 0),
      messagesReady: Number(queue.messages_ready || 0),
    });

    if (Number(queue.messages || 0) >= minMessages) {
      await writeJson(path.join(dir, `${label}.json`), {
        settled: true,
        attempts,
        finalQueue: queue,
      });
      return queue;
    }

    await sleep(config.settlePollMs);
  }

  const queue = await getQueueState();
  await writeJson(path.join(dir, `${label}.json`), {
    settled: false,
    attempts,
    finalQueue: queue,
  });
  return queue;
}

async function waitForListingsProcessed(listingIds, beforeDeliveries, dir, label) {
  const attempts = [];
  const beforeIds = new Set(beforeDeliveries.map((delivery) => delivery.eventId));
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.settleTimeoutMs) {
    const queue = await getQueueState();
    const summary = await getNotificationSummary();
    const deliveries = await getNotificationDeliveries();
    const relevantDeliveries = deliveries.filter(
      (delivery) =>
        listingIds.includes(delivery.listingId) && !beforeIds.has(delivery.eventId),
    );

    attempts.push({
      checkedAt: new Date().toISOString(),
      queueMessages: Number(queue.messages || 0),
      summary,
      relevantDeliveries,
    });

    if (
      relevantDeliveries.length >= listingIds.length &&
      listingIds.every((listingId) =>
        relevantDeliveries.some(
          (delivery) =>
            delivery.listingId === listingId &&
            delivery.status === 'PROCESSED',
        ),
      ) &&
      Number(queue.messages || 0) === 0
    ) {
      await writeJson(path.join(dir, `${label}.json`), {
        settled: true,
        attempts,
      });
      return { queue, summary, deliveries };
    }

    await sleep(config.settlePollMs);
  }

  const queue = await getQueueState();
  const summary = await getNotificationSummary();
  const deliveries = await getNotificationDeliveries();
  await writeJson(path.join(dir, `${label}.json`), {
    settled: false,
    attempts,
    finalQueue: queue,
    finalSummary: summary,
  });
  return { queue, summary, deliveries };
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

async function getQueueState() {
  const encodedVhost = encodeURIComponent('/');
  const encodedQueue = encodeURIComponent(config.queueName);
  const response = await fetch(
    `${config.rabbitBaseUrl}/queues/${encodedVhost}/${encodedQueue}`,
    {
      headers: {
        Authorization: basicAuth(config.rabbitUsername, config.rabbitPassword),
      },
    },
  );

  const text = await response.text();
  const json = safeJson(text);
  if (!response.ok) {
    throw new Error(`RabbitMQ queue lookup failed: ${response.status} ${text}`);
  }
  return json;
}

async function httpText(url) {
  const response = await fetchWithRetry(url);
  return response.text();
}

async function httpJson(url, options = {}) {
  const startedAt = Date.now();
  const headers = {
    Accept: 'application/json',
    ...(options.json ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const response = await fetchWithRetry(url, {
    method: options.method || 'GET',
    headers,
    body: options.json ? JSON.stringify(options.json) : options.body,
  });

  const durationMs = Date.now() - startedAt;
  const bodyText = await response.text();
  const json = safeJson(bodyText);

  return {
    ok: response.ok,
    status: response.status,
    headers: toHeaderObject(response),
    bodyText,
    json,
    durationMs,
  };
}

function compactResponse(response) {
  return {
    ok: response.ok,
    status: response.status,
    durationMs: response.durationMs,
    headers: response.headers,
    json: response.json,
    bodyText:
      response.bodyText && !response.json ? response.bodyText.slice(0, 4000) : undefined,
  };
}

function extractCookie(response) {
  const header = response.headers['set-cookie'];
  if (!header) return null;
  return header.split(';')[0];
}

function toHeaderObject(response) {
  const headers = Object.fromEntries(response.headers.entries());
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) {
    headers['set-cookie'] = setCookie;
  }
  return headers;
}

function requireOk(response, message) {
  if (response.ok) return;
  const body =
    response.bodyText && response.bodyText.length
      ? response.bodyText.slice(0, 500)
      : 'No response body';
  throw new Error(`${message}: HTTP ${response.status} ${body}`);
}

async function probeHealth(url, service) {
  try {
    const response = await httpJson(url);
    return {
      service,
      ok: response.ok,
      status: response.status,
      json: response.json,
    };
  } catch (error) {
    return {
      service,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function fetchWithRetry(url, init) {
  let lastError;

  for (let attempt = 0; attempt <= config.fetchRetryCount; attempt += 1) {
    try {
      return await fetch(url, init);
    } catch (error) {
      lastError = error;
      if (attempt === config.fetchRetryCount) {
        break;
      }
      await sleep(config.fetchRetryDelayMs);
    }
  }

  throw lastError;
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function basicAuth(username, password) {
  const token = Buffer.from(`${username}:${password}`).toString('base64');
  return `Basic ${token}`;
}

function detectComposeCommand() {
  const candidates = [
    ['docker', 'compose'],
    ['docker-compose'],
  ];

  for (const candidate of candidates) {
    const probe = spawnSync(candidate[0], [...candidate.slice(1), 'version'], {
      encoding: 'utf8',
    });
    if (probe.status === 0) {
      return candidate;
    }
  }

  return null;
}

function getComposeLogs(serviceName, since) {
  if (!composeCommand) {
    return 'Docker compose command not available; logs were not captured.\n';
  }

  const result = spawnSync(
    composeCommand[0],
    [...composeCommand.slice(1), 'logs', '--since', since, serviceName],
    {
      encoding: 'utf8',
      cwd: process.cwd(),
    },
  );

  if (result.status !== 0) {
    return [
      `Failed to capture logs for ${serviceName}.`,
      result.stderr || '',
    ].join('\n');
  }

  return result.stdout;
}

function timestampSlug() {
  return new Date().toISOString().replaceAll(':', '-').replace(/\..+/, '');
}

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function bestEffort(work) {
  try {
    await work();
  } catch {
    // Keep the experiment run moving even if artifact capture fails.
  }
}

main().catch(async (error) => {
  summary.finishedAt = new Date().toISOString();
  summary.status = 'failed';
  summary.error = error instanceof Error ? error.message : String(error);

  if (summary.outputDirectory) {
    await writeJson(path.join(summary.outputDirectory, 'summary.json'), summary);
  }

  console.error(error);
  process.exitCode = 1;
});
