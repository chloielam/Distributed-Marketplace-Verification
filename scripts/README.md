# Experiment Scripts

## Week 6 Runner

Run from the repository root:

```bash
node scripts/run-week6-experiments.mjs
```

Make sure the services, MySQL, RabbitMQ, and the week 6 compose stack are already running before you execute it.

The script:

- seeds a verified test user through `auth-service`
- logs in and stores the session cookie in memory
- runs the core week 6 experiments
- waits for queue and notification state to settle between experiments
- saves metrics, health snapshots, HTTP responses, queue state, and service logs

Results are written under:

```text
artifacts/experiments/<timestamp>/
```

## Optional environment variables

- `AUTH_BASE_URL`
- `LISTING_BASE_URL`
- `NOTIFICATION_BASE_URL`
- `RABBIT_BASE_URL`
- `EXPERIMENT_OUTPUT_ROOT`
- `EXPERIMENT_USER_EMAIL`
- `EXPERIMENT_USER_PASSWORD`
- `EXPERIMENT_USER_FIRST_NAME`
- `EXPERIMENT_AUTH_DELAY_MS`
- `EXPERIMENT_NOTIFICATION_DELAY_MS`
- `EXPERIMENT_DUPLICATE_PUBLISHES`
- `EXPERIMENT_PROCESSING_WAIT_MS`
- `EXPERIMENT_RECOVERY_WAIT_MS`

## Week 7 Study Runner

Run from the repository root:

```bash
node scripts/run-week7-study.mjs
```

The study runner:

- executes the week 6 runner repeatedly
- collects the output directory from each trial
- builds:
  - `artifacts/studies/<timestamp>/study-summary.json`
  - `artifacts/studies/<timestamp>/trial-summary.csv`
  - `artifacts/studies/<timestamp>/study-report.md`

Optional environment variables:

- `EXPERIMENT_STUDY_TRIALS`
- `EXPERIMENT_STUDY_OUTPUT_ROOT`
- `EXPERIMENT_WEEK6_RUNNER`

## Week 8 Comparison Runner

Run from the repository root:

```bash
node scripts/run-week8-comparison.mjs
```

The comparison runner:

- runs baseline no-fault trials
- runs the week 7 repeated fault study
- builds:
  - `artifacts/comparisons/<timestamp>/baseline-summary.json`
  - `artifacts/comparisons/<timestamp>/fault-study-summary.json`
  - `artifacts/comparisons/<timestamp>/comparison-summary.json`
  - `artifacts/comparisons/<timestamp>/comparison-report.md`

Optional environment variables:

- `EXPERIMENT_COMPARISON_TRIALS`
- `EXPERIMENT_COMPARISON_OUTPUT_ROOT`
- `EXPERIMENT_WEEK7_RUNNER`
