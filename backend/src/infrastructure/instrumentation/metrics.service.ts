import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry = new Registry();
  private serviceName = 'backend';

  private readonly httpRequestsTotal = new Counter({
    name: 'marketplace_http_requests_total',
    help: 'Total HTTP requests processed by the service',
    labelNames: ['service', 'method', 'route', 'status_code'],
    registers: [this.registry],
  });

  private readonly httpRequestDurationSeconds = new Histogram({
    name: 'marketplace_http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['service', 'method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
    registers: [this.registry],
  });

  private readonly authValidationFailuresTotal = new Counter({
    name: 'marketplace_auth_validation_failures_total',
    help: 'Auth validation failures by reason',
    labelNames: ['service', 'reason'],
    registers: [this.registry],
  });

  private readonly listingEventPublishesTotal = new Counter({
    name: 'marketplace_listing_event_publishes_total',
    help: 'Listing event publish attempts by outcome',
    labelNames: ['service', 'outcome'],
    registers: [this.registry],
  });

  private readonly notificationEventsTotal = new Counter({
    name: 'marketplace_notification_events_total',
    help: 'Notification event handling totals by outcome',
    labelNames: ['service', 'outcome'],
    registers: [this.registry],
  });

  private readonly notificationProcessingLatencySeconds = new Histogram({
    name: 'marketplace_notification_processing_latency_seconds',
    help: 'Latency between event occurrence and notification processing',
    labelNames: ['service', 'outcome'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30],
    registers: [this.registry],
  });

  private readonly serviceUp = new Gauge({
    name: 'marketplace_service_up',
    help: 'Whether the service process is up',
    labelNames: ['service'],
    registers: [this.registry],
  });

  private readonly faultInjectionsTotal = new Counter({
    name: 'marketplace_fault_injections_total',
    help: 'Fault injection events by fault name and action',
    labelNames: ['service', 'fault', 'action'],
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry, prefix: 'marketplace_' });
  }

  setServiceName(serviceName: string) {
    this.serviceName = serviceName;
    this.serviceUp.set({ service: this.serviceName }, 1);
  }

  getContentType() {
    return this.registry.contentType;
  }

  async renderMetrics() {
    return this.registry.metrics();
  }

  recordHttpRequest(
    method: string,
    route: string,
    statusCode: number,
    durationMs: number,
  ) {
    const labels = {
      service: this.serviceName,
      method,
      route,
      status_code: String(statusCode),
    };

    this.httpRequestsTotal.inc(labels);
    this.httpRequestDurationSeconds.observe(labels, durationMs / 1000);
  }

  incrementAuthValidationFailure(reason: string) {
    this.authValidationFailuresTotal.inc({
      service: this.serviceName,
      reason,
    });
  }

  recordListingEventPublish(outcome: 'success' | 'failure') {
    this.listingEventPublishesTotal.inc({
      service: this.serviceName,
      outcome,
    });
  }

  recordNotificationOutcome(
    outcome: 'processed' | 'duplicate' | 'failed',
    durationMs?: number,
  ) {
    this.notificationEventsTotal.inc({
      service: this.serviceName,
      outcome,
    });

    if (durationMs != null) {
      this.notificationProcessingLatencySeconds.observe(
        {
          service: this.serviceName,
          outcome,
        },
        durationMs / 1000,
      );
    }
  }

  recordFaultInjection(
    fault: string,
    action: 'configured' | 'triggered' | 'reset',
  ) {
    this.faultInjectionsTotal.inc({
      service: this.serviceName,
      fault,
      action,
    });
  }
}
