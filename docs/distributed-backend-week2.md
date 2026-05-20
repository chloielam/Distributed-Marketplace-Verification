# Week 2 Progress: Auth and Listing Service Scaffolding

## Summary

Week 2 introduces the first deployable service entrypoints while keeping the original monolith intact for comparison and fallback.

The repository now supports three backend runtime shapes:

- monolith backend,
- `auth-service`,
- `listing-service`.

## Implemented in Week 2

- extracted shared TypeORM configuration into reusable helpers,
- extracted shared Nest bootstrap logic for session middleware, CORS, validation, and API prefix,
- introduced a `UsersCoreModule` so auth no longer depends on unrelated user/rating controller wiring,
- added `auth-service` app entrypoint and health endpoint,
- added `listing-service` app entrypoint and health endpoint,
- added backend scripts for starting each service independently.

## Current Boundary Notes

### Auth Service

Currently owns:

- auth controllers,
- internal auth validation controller,
- users service dependency through `UsersCoreModule`,
- session-backed authentication logic.

Health endpoint:

- `GET /api/health`

Suggested local port:

- `3001`

### Listing Service

Currently owns:

- public listing query routes,
- seller listing management routes,
- listing business logic.

Health endpoint:

- `GET /api/health`

Suggested local port:

- `3002`

## Current Limitation

The listing service still uses the shared session store directly through the existing session middleware. That is acceptable for week 2 scaffolding, but in a later iteration the protected listing flow should call the internal auth validation contract explicitly so inter-service authorization becomes observable and measurable.

## Local Run Commands

From `backend/`:

```bash
npm run start:auth-service
npm run start:listing-service
```

Example with explicit ports in `.env`:

```env
AUTH_SERVICE_PORT=3001
LISTING_SERVICE_PORT=3002
```
