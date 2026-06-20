# Distributed Marketplace Verification

Course project case study for **Software Verification and Validation** based on the existing **MUNMarketplace** backend.

The project goal is to evolve the current marketplace backend into a **small distributed backend system** and use it to study:

- runtime verification of security and correctness properties,
- monitoring of service health, latency, and failures,
- testing of inter-service behavior,
- fault injection for concurrency and recovery experiments.

## Project Focus

This repository starts from the existing MUNMarketplace application and extends it into a verification-oriented backend with a realistic but controlled scope.

The target distributed system for the course project is:

- `auth-service` for login, session validation, and account flows,
- `listing-service` for listing reads and seller listing management,
- `notification-service` for asynchronous event handling,
- `mysql` for persistence,
- `rabbitmq` for event delivery,
- optional `prometheus` for runtime metrics collection.

The main objective is not to build a large marketplace, but to create a system where incorrect behavior can be observed, tested, and explained with evidence.

## Existing Codebase

The current codebase already contains:

- `backend/`: NestJS backend with modules for auth, listings, users, chat, ratings, and test support,
- `frontend/`: React frontend,
- `docs/`: architecture diagrams and supporting documentation,
- `tests/`: acceptance and automated test assets.

The distributed-system work in this repository is intentionally incremental. The current backend acts as the source system for extraction, refactoring, instrumentation, and experiments.

## Week 1 Deliverables

Week 1 is focused on architecture and project setup rather than feature implementation. The deliverables now tracked in this repository are:

- updated project framing in this `README`,
- distributed backend architecture and service boundary documentation,
- draft REST API contracts between services,
- draft event schema for asynchronous notification handling,
- `docker-compose.yml` foundation with `MySQL`, `phpMyAdmin`, and `RabbitMQ`.

See [docs/distributed-backend-week1.md](/Users/truclam/Documents/MUN/Spring%202026/Project/Distributed-Marketplace-Verification/docs/distributed-backend-week1.md) for the detailed week 1 design package.

## Planned Architecture

### Service split

- `auth-service`
  - user login and registration
  - password reset / OTP flows
  - session lookup / validation for other services
- `listing-service`
  - public listing queries
  - authenticated seller listing create/update/delete/sold operations
  - event publishing when important listing actions occur
- `notification-service`
  - consume `listing.created` events
  - deduplicate repeated events
  - record or emit notification outcomes for experiments

### Communication model

- frontend to backend services: REST APIs
- `listing-service` to `auth-service`: synchronous REST validation for protected actions
- `listing-service` to `notification-service`: asynchronous events over RabbitMQ
- metrics collection: Prometheus scraping service `/metrics` endpoints in later weeks

## Repository Structure

```text
backend/     NestJS application that serves as the current source system
frontend/    React application
docs/        Architecture diagrams and project design notes
tests/       Acceptance and experiment-related tests
```

## Local Infrastructure

Current Docker Compose infrastructure:

- `mysql` on port `3306`
- `phpmyadmin` on port `8081`
- `rabbitmq` on ports `5672` and `15672`

Start infrastructure with:

```bash
docker-compose up -d
```

## Near-Term Implementation Sequence

1. Finalize service boundaries and contracts.
2. Extract `auth-service` and `listing-service` responsibilities from the existing NestJS backend.
3. Add `notification-service` as the first event-driven distributed component.
4. Add runtime instrumentation, metrics, and failure experiments.
5. Build evidence for the course report from automated tests and fault-injection runs.

## Notes

- The current codebase still contains the original monolithic application layout.
- Week 1 changes are intentionally documentation- and infrastructure-heavy so the next implementation step can be reviewed before service extraction begins.

## Week 2 Status

Week 2 scaffolding has started. The backend now includes:

- a dedicated `auth-service` Nest entrypoint,
- a dedicated `listing-service` Nest entrypoint,
- reusable bootstrap and database configuration for service extraction,
- service-level health endpoints,
- a lighter `UsersCoreModule` to reduce auth-service coupling.

See [docs/distributed-backend-week2.md](/Users/truclam/Documents/MUN/Spring%202026/Project/Distributed-Marketplace-Verification/docs/distributed-backend-week2.md) for the implementation notes.

## Week 3 Status

Week 3 adds the first event-driven distributed path:

- `listing-service` publishes `listing.created`,
- `notification-service` consumes and records the event,
- duplicate deliveries are detected and counted,
- service-specific ports now prefer `AUTH_SERVICE_PORT`, `LISTING_SERVICE_PORT`, and `NOTIFICATION_SERVICE_PORT`.

See [docs/distributed-backend-week3.md](/Users/truclam/Documents/MUN/Spring%202026/Project/Distributed-Marketplace-Verification/docs/distributed-backend-week3.md) for the current implementation notes.

## Week 4 Status

Week 4 makes the auth dependency between services explicit:

- `listing-service` now validates protected listing requests through `auth-service`,
- standalone `listing-service` no longer relies on local session middleware,
- listing health output includes auth-service reachability,
- `docker-compose.yml` now includes the three backend services for end-to-end local runs,
- protected seller routes still preserve ownership checks after the split.

See [docs/distributed-backend-week4.md](/Users/truclam/Documents/MUN/Spring%202026/Project/Distributed-Marketplace-Verification/docs/distributed-backend-week4.md) for the current implementation notes.
