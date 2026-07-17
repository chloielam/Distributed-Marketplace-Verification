# Week 1 Foundation: Distributed Backend Verification Design

## Summary

Week 1 establishes the project scope, service boundaries, communication model, and local infrastructure required to turn MUNMarketplace into a small distributed backend suitable for runtime verification experiments.

This phase does **not** extract services yet. It defines the contracts and operating assumptions needed before implementation starts.

## Scope Freeze

The distributed case study will focus on three deployable services:

- `auth-service`
- `listing-service`
- `notification-service`

Modules currently present in the monolith but out of the critical path for the course experiments:

- `chat`
- `ratings`
- non-essential marketplace features

These modules are excluded from the distributed verification target and can be removed from the working repository.

## Service Boundaries

### Auth Service

Responsibilities:

- login, logout, register,
- OTP / password reset flows,
- session creation and lookup,
- validation of authenticated user identity for downstream services.

Owns:

- users,
- user profiles if they stay coupled to identity,
- sessions,
- OTP records.

External interface:

- public auth endpoints for the client,
- internal validation endpoint for other services.

### Listing Service

Responsibilities:

- public listing read APIs,
- seller-owned listing create/update/delete/sold operations,
- authorization enforcement through auth validation,
- event publication for listing lifecycle actions.

Owns:

- listings,
- listing-specific business rules.

External interface:

- public listing APIs,
- event publication to RabbitMQ.

### Notification Service

Responsibilities:

- consume listing domain events,
- create notification records or durable processing logs,
- reject or ignore duplicate events,
- expose health state for experiments.

Owns:

- notification records or processing ledger,
- duplicate-detection state for processed events.

External interface:

- queue consumer,
- health/debug endpoints.

## Communication Model

### Synchronous communication

`listing-service` calls `auth-service` before protected listing mutations.

Initial validation flow:

1. client sends request to `listing-service`,
2. `listing-service` extracts session cookie or auth context,
3. `listing-service` calls `auth-service`,
4. `auth-service` returns authenticated user identity or failure,
5. `listing-service` proceeds or rejects the request.

### Asynchronous communication

`listing-service` publishes `listing.created` events to RabbitMQ.

`notification-service` subscribes and processes them independently.

This gives the project a realistic distributed behavior to verify:

- eventual processing,
- duplicate delivery handling,
- failure/recovery of a consumer,
- observable processing lag.

## Initial REST Contracts

These are week 1 draft contracts to review before implementation.

### Auth Service

`POST /auth/login`

- input: email, password
- output: session established, user summary

`POST /auth/register`

- input: email, full name, password
- output: created user summary

`GET /auth/session`

- input: session cookie
- output: authenticated user summary or unauthorized

`GET /internal/auth/validate`

- input: session cookie forwarded from caller
- output:
  - `200` with `{ userId, email }`
  - `401` when session is invalid

### Listing Service

`GET /listings`

- public listing query endpoint

`GET /listings/:id`

- public single listing endpoint

`POST /me/listings`

- requires auth validation
- creates listing
- emits `listing.created`

`PATCH /me/listings/:listingId`

- requires auth validation
- seller-only update

`DELETE /me/listings/:listingId`

- requires auth validation
- seller-only delete

`PATCH /me/listings/:listingId/sold`

- requires auth validation
- seller-only sold transition

### Notification Service

`GET /health`

- liveness and readiness response

`GET /notifications/debug`

- optional debug endpoint for experiments
- returns processed notification or event records

## Initial Event Contract

Primary event for the first distributed feature:

`listing.created`

Suggested payload:

```json
{
  "eventId": "uuid",
  "eventType": "listing.created",
  "occurredAt": "2026-05-18T12:00:00.000Z",
  "traceId": "uuid",
  "listingId": "uuid",
  "sellerId": "uuid",
  "title": "Desk lamp",
  "price": 25,
  "currency": "CAD"
}
```

Required properties for verification:

- `eventId` for deduplication,
- `occurredAt` for measuring processing lag,
- `traceId` for cross-service tracing in logs,
- `listingId` and `sellerId` for domain correlation.

## Runtime Properties Defined in Week 1

The first implementation phase should preserve or make observable these properties:

- unauthorized users cannot modify listings,
- successful listing creation produces a `listing.created` event,
- duplicate event delivery does not create duplicate notifications,
- notification service downtime is externally visible,
- queued events are eventually processed after recovery,
- request failures and slow responses are measurable.

## Infrastructure Baseline

Week 1 infrastructure target in Docker Compose:

- `mysql`
- `phpmyadmin`
- `rabbitmq` with management UI

Application services may continue running locally from the repo during the next iteration. Full service containerization can follow after boundaries are reviewed.

## Review Checklist Before Week 2

- service split still matches course scope,
- auth validation contract is acceptable,
- `listing.created` payload has enough fields,
- RabbitMQ is the right queue choice,
- no extra module has been pulled into scope unnecessarily.
