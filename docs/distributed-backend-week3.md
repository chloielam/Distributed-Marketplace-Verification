# Week 3 Progress: Notification Service and Listing Events

## Summary

Week 3 adds the first end-to-end event-driven path:

- `listing-service` publishes `listing.created`
- `notification-service` consumes and records the event
- duplicate delivery is detected and counted

## Implemented in Week 3

- introduced a RabbitMQ management API client for lightweight queue access,
- added `notification-service` as a separate Nest app,
- added `NotificationDelivery` persistence for processed events,
- added a polling queue consumer in `notification-service`,
- wired listing creation to publish `listing.created`,
- added duplicate-event tracking through `eventId` and `duplicateCount`,
- updated service-specific port handling so each service prefers its own env var.

## New Runtime Components

### Listing event publication

When a listing is created, `ListingEventsPublisher` builds a `listing.created` event and publishes it to the queue configured by `LISTING_EVENTS_QUEUE`.

### Notification processing

`notification-service` polls RabbitMQ through the management API and stores deliveries in `notification_deliveries`.

Duplicate behavior:

- first delivery creates a `PROCESSED` record,
- repeated delivery of the same `eventId` increments `duplicateCount`.

### Debug visibility

`notification-service` exposes:

- `GET /api/health`
- `GET /api/notifications/debug`
- `GET /api/notifications/debug/summary`
- `GET /api/notifications/debug/:eventId`

## Local Run Commands

From `backend/`:

```bash
npm run start:listing-service
npm run start:notification-service
```

Recommended local ports:

```env
LISTING_SERVICE_PORT=3002
NOTIFICATION_SERVICE_PORT=3003
```

## Current Limitation

The RabbitMQ integration uses the management HTTP API and polling to avoid adding another package during the current phase. This is sufficient for the course prototype and makes the event flow observable, but it is not the final production-grade transport layer.
