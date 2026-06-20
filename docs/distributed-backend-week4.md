# Week 4 Progress: Auth-Service Validation for Listing Mutations

## Summary

Week 4 converts protected listing routes from local session trust to explicit distributed auth validation.

The key change is:

- `listing-service` forwards the incoming session cookie to `auth-service`
- `auth-service` validates the session through `GET /api/internal/auth/validate`
- `listing-service` uses the returned identity for protected listing operations

## Implemented in Week 4

- added `ListingAuthService` for remote auth validation,
- added `ListingAuthGuard` to protect seller listing routes,
- replaced direct `SessionUserId` usage in `UserListingController`,
- disabled local session middleware for standalone `listing-service`,
- updated `listing-service` health output to show auth-service reachability,
- added tests for local-session fallback and remote-auth failure behavior.

## Current Protected Flow

For `listing-service` protected endpoints under `/api/me/listings`:

1. incoming request reaches `listing-service`
2. `ListingAuthGuard` checks whether `AUTH_SERVICE_URL` is configured
3. if configured, it forwards the original `cookie` header to `auth-service`
4. `auth-service` returns the authenticated user identity or `401`
5. `listing-service` executes the mutation as that authenticated seller

Fallback mode:

- when `AUTH_SERVICE_URL` is absent, the module falls back to local session lookup
- this keeps the monolith and local non-split runs working

## Health Visibility

`GET /api/health` on `listing-service` now reports whether auth is being checked locally or via the remote auth service, and whether the remote auth service is reachable.

## Local Run Order

From `backend/`:

```bash
npm run start:auth-service
npm run start:listing-service
npm run start:notification-service
```

Expected local ports:

```env
AUTH_SERVICE_PORT=3001
LISTING_SERVICE_PORT=3002
NOTIFICATION_SERVICE_PORT=3003
AUTH_SERVICE_URL=http://localhost:3001/api
```

## Docker Compose Flow

The root `docker-compose.yml` now includes:

- `auth-service`
- `listing-service`
- `notification-service`
- `mysql`
- `rabbitmq`
- `phpmyadmin`

Start the distributed backend with:

```bash
docker-compose up -d --build
```

Expected exposed service ports:

- `auth-service`: `3001`
- `listing-service`: `3002`
- `notification-service`: `3003`
- `phpmyadmin`: `8081`
- `rabbitmq` management UI: `15672`

## Current Limitation

The request is validated through `auth-service`, but `listing-service` still uses the existing controller/service layer rather than a fully independent auth token model. That is acceptable for the course prototype because the inter-service validation dependency is now explicit, testable, and fault-injectable.
