# Week 6 Monitoring and Fault Injection

## Summary

Week 6 converts the week 5 instrumentation into an actual experiment environment. The repository now includes a local monitoring stack and a controlled fault-injection interface so the project can produce measurable verification evidence.

## What Was Added

### Monitoring stack

- `prometheus` service in `docker-compose.yml`
- `grafana` service in `docker-compose.yml`
- Prometheus scrape config for:
  - `auth-service`
  - `listing-service`
  - `notification-service`
- pre-provisioned Grafana dashboard

### Experiment controls

All services now expose `GET/POST/DELETE /api/test-support/faults` when `ENABLE_TEST_SUPPORT=true`.

Supported fault controls:

- `authValidationDelayMs`
- `forceAuthValidationFailure`
- `listingCreatedDuplicatePublishes`
- `notificationProcessingDelayMs`
- `forceNotificationProcessingFailure`
- `pauseNotificationConsumer`

## Example Experiments

### E1: Auth validation delay

Set:

```json
{
  "authValidationDelayMs": 2000
}
```

Expected evidence:

- higher latency on protected listing routes
- matching trace IDs in `listing-service` and `auth-service`
- increased fault injection counter in metrics

### E2: Duplicate event publication

Set:

```json
{
  "listingCreatedDuplicatePublishes": 2
}
```

Expected evidence:

- one listing creation request
- three queue publications total for the same event payload
- notification duplicate detection logs
- `marketplace_notification_events_total{outcome="duplicate"}` increases

### E3: Notification processing failure

Set:

```json
{
  "forceNotificationProcessingFailure": true
}
```

Expected evidence:

- failure record stored by `notification-service`
- failed notification metric increases
- structured logs contain event ID and trace ID for the failure

### E4: Consumer pause and recovery

Set:

```json
{
  "pauseNotificationConsumer": true
}
```

Create one or more listings, then reset faults.

Expected evidence:

- notification processing temporarily stops
- queue backlog can build in RabbitMQ
- after reset, processing resumes and lag becomes visible in metrics/logs

## Monitoring Endpoints

- Prometheus UI: `http://localhost:9090`
- Grafana UI: `http://localhost:3004`
- Auth metrics: `http://localhost:3001/api/metrics`
- Listing metrics: `http://localhost:3002/api/metrics`
- Notification metrics: `http://localhost:3003/api/metrics`

Default Grafana login:

- username: `admin`
- password: `admin`

## Automation Script

Run from the repository root:

```bash
node scripts/run-week6-experiments.mjs
```

The runner:

- seeds a verified test user in `auth-service`
- logs in and reuses the session for protected listing routes
- executes the main week 6 experiments
- waits for the notification path to settle so evidence is less affected by cross-experiment timing noise
- saves per-experiment logs, metrics, health snapshots, queue state, and HTTP outputs under `artifacts/experiments/<timestamp>/`

## Suggested Evidence for the Report

- screenshots of Grafana panels before and during injected faults
- Prometheus query results for request latency and fault counters
- log excerpts sharing the same `traceId` across services
- notification delivery table rows proving duplicate detection or failure handling
