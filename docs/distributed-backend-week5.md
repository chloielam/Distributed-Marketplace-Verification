# Week 5 Instrumentation: Runtime Evidence Collection

## Summary

Week 5 adds the minimum instrumentation required to turn the backend into a verification platform rather than only a functional distributed prototype.

The implementation focus is:

- shared trace IDs across service boundaries,
- structured logs with consistent fields,
- Prometheus-compatible metrics endpoints,
- instrumentation of the critical path from auth validation to event-driven notification processing.

## Implemented Evidence Path

The monitored path now covers:

1. incoming request reaches `listing-service`,
2. `listing-service` forwards trace context to `auth-service`,
3. `listing-service` publishes `listing.created`,
4. `notification-service` receives and processes or rejects the event,
5. all services expose metrics on `GET /api/metrics`.

## Runtime Signals Added

- HTTP request count and latency
- auth validation failure count
- listing event publish count
- notification event outcome count
- notification processing latency
- service-up indicator

## Repository Impact

Week 5 mainly changes the backend runtime itself:

- shared instrumentation module
- structured logging helper
- request trace context
- metrics service and endpoint
- instrumentation added to auth, listing, and notification critical paths
