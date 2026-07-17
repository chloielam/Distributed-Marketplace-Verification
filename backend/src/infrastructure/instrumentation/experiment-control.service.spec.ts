import { ExperimentControlService } from './experiment-control.service';
import { MetricsService } from './metrics.service';
import { StructuredLoggerService } from './structured-logger.service';
import { TraceContextService } from './trace-context.service';

describe('ExperimentControlService', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalTestSupport = process.env.ENABLE_TEST_SUPPORT;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.ENABLE_TEST_SUPPORT = originalTestSupport;
  });

  it('updates and resets fault state', () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_TEST_SUPPORT = 'true';

    const service = new ExperimentControlService(
      new MetricsService(),
      new StructuredLoggerService(new TraceContextService()),
    );

    const updated = service.updateState({
      authValidationDelayMs: 1500,
      pauseNotificationConsumer: true,
    });

    expect(updated.authValidationDelayMs).toBe(1500);
    expect(updated.pauseNotificationConsumer).toBe(true);

    const reset = service.resetState();

    expect(reset.authValidationDelayMs).toBe(0);
    expect(reset.pauseNotificationConsumer).toBe(false);
  });
});
