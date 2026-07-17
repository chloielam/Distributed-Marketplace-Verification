#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const config = {
  trials: Number(process.env.EXPERIMENT_STUDY_TRIALS || 3),
  outputRoot: process.env.EXPERIMENT_STUDY_OUTPUT_ROOT || 'artifacts/studies',
  week6Runner:
    process.env.EXPERIMENT_WEEK6_RUNNER || 'scripts/run-week6-experiments.mjs',
};

async function main() {
  const studyDir = path.join(config.outputRoot, timestampSlug());
  await mkdir(studyDir, { recursive: true });

  const studySummary = {
    startedAt: new Date().toISOString(),
    config,
    studyDirectory: studyDir,
    trials: [],
  };

  for (let trial = 1; trial <= config.trials; trial += 1) {
    const trialResult = runWeek6Trial(trial);
    if (!trialResult.outputDirectory) {
      throw new Error(`Trial ${trial} did not report an output directory`);
    }

    const runData = await loadWeek6Run(trialResult.outputDirectory);
    const trialSummary = buildTrialSummary(trial, runData, trialResult.stdout);
    studySummary.trials.push(trialSummary);
  }

  const aggregate = buildAggregateSummary(studySummary.trials);
  studySummary.finishedAt = new Date().toISOString();
  studySummary.aggregate = aggregate;

  await writeJson(path.join(studyDir, 'study-summary.json'), studySummary);
  await writeFile(
    path.join(studyDir, 'trial-summary.csv'),
    buildTrialCsv(studySummary.trials),
    'utf8',
  );
  await writeFile(
    path.join(studyDir, 'study-report.md'),
    buildMarkdownReport(studySummary),
    'utf8',
  );

  console.log(`Week 7 study complete: ${studyDir}`);
}

function runWeek6Trial(trialNumber) {
  const result = spawnSync('node', [config.week6Runner], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: process.env,
    maxBuffer: 1024 * 1024 * 10,
  });

  const stdout = result.stdout || '';
  const stderr = result.stderr || '';
  const combined = `${stdout}\n${stderr}`;
  const match = combined.match(/Experiment run complete:\s+(.+)\s*$/m);
  const outputDirectory = match?.[1]?.trim();

  if (result.status !== 0) {
    throw new Error(
      `Week 6 runner failed in trial ${trialNumber}:\n${combined}`,
    );
  }

  return {
    trialNumber,
    status: result.status,
    stdout,
    stderr,
    outputDirectory,
  };
}

async function loadWeek6Run(runDir) {
  const summary = await readJson(path.join(runDir, 'summary.json'));
  const failedExperiments = Array.isArray(summary.experiments)
    ? summary.experiments.filter((item) => item.status !== 'completed')
    : [];

  if (failedExperiments.length) {
    throw new Error(
      `Week 6 run ${runDir} contains failed experiments: ${failedExperiments
        .map((item) => item.name)
        .join(', ')}`,
    );
  }

  const results = {
    duplicateEvents: await readJson(path.join(runDir, 'duplicate-events', 'result.json')),
    notificationFailure: await readJson(
      path.join(runDir, 'notification-failure', 'result.json'),
    ),
    notificationPauseRecovery: await readJson(
      path.join(runDir, 'notification-pause-recovery', 'result.json'),
    ),
    authForcedFailure: await readJson(
      path.join(runDir, 'auth-forced-failure', 'result.json'),
    ),
    authDelay: await readJson(path.join(runDir, 'auth-delay', 'result.json')),
  };

  return { runDir, summary, results };
}

function buildTrialSummary(trialNumber, runData, stdout) {
  const duplicateDelta =
    runData.results.duplicateEvents.afterSummary.duplicatesIgnored -
    runData.results.duplicateEvents.beforeSummary.duplicatesIgnored;
  const notificationFailureDelta =
    runData.results.notificationFailure.afterSummary.failed -
    runData.results.notificationFailure.beforeSummary.failed;
  const pauseProcessedDelta =
    runData.results.notificationPauseRecovery.recoveredSummary.processed -
    runData.results.notificationPauseRecovery.beforeSummary.processed;

  return {
    trial: trialNumber,
    runDirectory: runData.runDir,
    startedAt: runData.summary.startedAt,
    finishedAt: runData.summary.finishedAt,
    week6Status: runData.summary.experiments.every((item) => item.status === 'completed')
      ? 'completed'
      : 'degraded',
    experimentPasses: {
      duplicateEvents: runData.results.duplicateEvents.expectationMet,
      notificationFailure: runData.results.notificationFailure.expectationMet,
      notificationPauseRecovery:
        runData.results.notificationPauseRecovery.expectationMet,
      authForcedFailure: runData.results.authForcedFailure.expectationMet,
      authDelay: runData.results.authDelay.expectationMet,
    },
    metrics: {
      duplicateDelta,
      duplicateCount:
        runData.results.duplicateEvents.delivery?.duplicateCount ?? null,
      failureDelta: notificationFailureDelta,
      failedStatus:
        runData.results.notificationFailure.delivery?.status ?? null,
      pauseQueuedMessages:
        runData.results.notificationPauseRecovery.pausedQueue?.messages ?? null,
      pauseProcessedDelta,
      recoveredQueueMessages:
        runData.results.notificationPauseRecovery.recoveredQueue?.messages ?? null,
      authForcedFailureStatus:
        runData.results.authForcedFailure.response?.status ?? null,
      authDelayMs: runData.results.authDelay.response?.durationMs ?? null,
    },
    rawStdoutTail: stdout.trim().split('\n').slice(-5),
  };
}

function buildAggregateSummary(trials) {
  const totalTrials = trials.length;
  const metricValues = {
    duplicateDelta: trials.map((trial) => trial.metrics.duplicateDelta),
    duplicateCount: trials.map((trial) => trial.metrics.duplicateCount),
    failureDelta: trials.map((trial) => trial.metrics.failureDelta),
    pauseQueuedMessages: trials.map((trial) => trial.metrics.pauseQueuedMessages),
    pauseProcessedDelta: trials.map((trial) => trial.metrics.pauseProcessedDelta),
    recoveredQueueMessages: trials.map(
      (trial) => trial.metrics.recoveredQueueMessages,
    ),
    authDelayMs: trials.map((trial) => trial.metrics.authDelayMs),
  };

  return {
    totalTrials,
    experimentPassRate: {
      duplicateEvents: passRate(trials, 'duplicateEvents'),
      notificationFailure: passRate(trials, 'notificationFailure'),
      notificationPauseRecovery: passRate(trials, 'notificationPauseRecovery'),
      authForcedFailure: passRate(trials, 'authForcedFailure'),
      authDelay: passRate(trials, 'authDelay'),
    },
    metricSummary: {
      duplicateDelta: summariseNumbers(metricValues.duplicateDelta),
      duplicateCount: summariseNumbers(metricValues.duplicateCount),
      failureDelta: summariseNumbers(metricValues.failureDelta),
      pauseQueuedMessages: summariseNumbers(metricValues.pauseQueuedMessages),
      pauseProcessedDelta: summariseNumbers(metricValues.pauseProcessedDelta),
      recoveredQueueMessages: summariseNumbers(
        metricValues.recoveredQueueMessages,
      ),
      authDelayMs: summariseNumbers(metricValues.authDelayMs),
    },
  };
}

function passRate(trials, key) {
  const passed = trials.filter((trial) => trial.experimentPasses[key]).length;
  return {
    passed,
    total: trials.length,
    ratio: Number((passed / Math.max(1, trials.length)).toFixed(3)),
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

function buildTrialCsv(trials) {
  const header = [
    'trial',
    'run_directory',
    'duplicate_pass',
    'duplicate_delta',
    'duplicate_count',
    'notification_failure_pass',
    'failure_delta',
    'failed_status',
    'pause_recovery_pass',
    'pause_queued_messages',
    'pause_processed_delta',
    'recovered_queue_messages',
    'auth_forced_failure_pass',
    'auth_forced_failure_status',
    'auth_delay_pass',
    'auth_delay_ms',
  ];

  const rows = trials.map((trial) => [
    trial.trial,
    trial.runDirectory,
    trial.experimentPasses.duplicateEvents,
    trial.metrics.duplicateDelta,
    trial.metrics.duplicateCount,
    trial.experimentPasses.notificationFailure,
    trial.metrics.failureDelta,
    trial.metrics.failedStatus,
    trial.experimentPasses.notificationPauseRecovery,
    trial.metrics.pauseQueuedMessages,
    trial.metrics.pauseProcessedDelta,
    trial.metrics.recoveredQueueMessages,
    trial.experimentPasses.authForcedFailure,
    trial.metrics.authForcedFailureStatus,
    trial.experimentPasses.authDelay,
    trial.metrics.authDelayMs,
  ]);

  return [header, ...rows]
    .map((row) => row.map(csvEscape).join(','))
    .join('\n')
    .concat('\n');
}

function buildMarkdownReport(studySummary) {
  const { aggregate } = studySummary;
  return `# Week 7 Study Report

## Summary

- Trials executed: ${aggregate.totalTrials}
- Duplicate-events pass rate: ${formatPassRate(
    aggregate.experimentPassRate.duplicateEvents,
  )}
- Notification-failure pass rate: ${formatPassRate(
    aggregate.experimentPassRate.notificationFailure,
  )}
- Notification-pause-recovery pass rate: ${formatPassRate(
    aggregate.experimentPassRate.notificationPauseRecovery,
  )}
- Auth-forced-failure pass rate: ${formatPassRate(
    aggregate.experimentPassRate.authForcedFailure,
  )}
- Auth-delay pass rate: ${formatPassRate(
    aggregate.experimentPassRate.authDelay,
  )}

## Aggregated Metrics

- Duplicate delta mean: ${aggregate.metricSummary.duplicateDelta.mean}
- Duplicate count mean: ${aggregate.metricSummary.duplicateCount.mean}
- Failure delta mean: ${aggregate.metricSummary.failureDelta.mean}
- Pause queued messages mean: ${aggregate.metricSummary.pauseQueuedMessages.mean}
- Pause processed delta mean: ${aggregate.metricSummary.pauseProcessedDelta.mean}
- Recovered queue messages mean: ${aggregate.metricSummary.recoveredQueueMessages.mean}
- Auth delay mean: ${aggregate.metricSummary.authDelayMs.mean} ms

## Trial Runs

${studySummary.trials
  .map(
    (trial) => `### Trial ${trial.trial}

- Run directory: \`${trial.runDirectory}\`
- Duplicate delta: ${trial.metrics.duplicateDelta}
- Duplicate count: ${trial.metrics.duplicateCount}
- Failure delta: ${trial.metrics.failureDelta}
- Pause queued messages: ${trial.metrics.pauseQueuedMessages}
- Pause processed delta: ${trial.metrics.pauseProcessedDelta}
- Recovered queue messages: ${trial.metrics.recoveredQueueMessages}
- Auth forced failure status: ${trial.metrics.authForcedFailureStatus}
- Auth delay: ${trial.metrics.authDelayMs} ms
`,
  )
  .join('\n')}
`;
}

function formatPassRate(value) {
  return `${value.passed}/${value.total} (${value.ratio})`;
}

function csvEscape(value) {
  const stringValue = String(value ?? '');
  if (stringValue.includes(',') || stringValue.includes('"')) {
    return `"${stringValue.replaceAll('"', '""')}"`;
  }
  return stringValue;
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

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
