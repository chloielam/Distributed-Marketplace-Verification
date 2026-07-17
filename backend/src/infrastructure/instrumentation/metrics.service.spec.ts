import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('renders Prometheus-compatible metrics after recording values', async () => {
    const service = new MetricsService();
    service.setServiceName('listing-service');
    service.recordHttpRequest('GET', '/api/health', 200, 15);
    service.incrementAuthValidationFailure('missing_session');
    service.recordNotificationOutcome('duplicate', 120);
    service.recordFaultInjection('pauseNotificationConsumer', 'triggered');

    const metrics = await service.renderMetrics();

    expect(metrics).toContain('marketplace_http_requests_total');
    expect(metrics).toContain('marketplace_auth_validation_failures_total');
    expect(metrics).toContain('marketplace_notification_events_total');
    expect(metrics).toContain('marketplace_fault_injections_total');
  });
});
