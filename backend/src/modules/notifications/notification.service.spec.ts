import { NotificationService } from './notification.service';
import { LISTING_CREATED_EVENT } from '../../distributed/contracts';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';

describe('NotificationService', () => {
  const createRepo = () => ({
    findOne: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    find: jest.fn(),
  });
  const createExperiments = () =>
    ({
      readState: jest.fn(() => ({
        forceNotificationProcessingFailure: false,
      })),
      recordTrigger: jest.fn(),
    }) as unknown as ExperimentControlService;
  const createMetrics = () =>
    ({
      recordNotificationOutcome: jest.fn(),
    }) as unknown as MetricsService;
  const createLogger = () =>
    ({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }) as unknown as StructuredLoggerService;
  const createTrace = () =>
    ({
      setEventId: jest.fn(),
      setUserId: jest.fn(),
    }) as unknown as TraceContextService;

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('stores a new listing-created event as a processed delivery', async () => {
    const repo = createRepo();
    const metrics = createMetrics();
    const service = new NotificationService(
      repo as any,
      createExperiments(),
      metrics,
      createLogger(),
      createTrace(),
    );
    const event = {
      eventId: 'event-1',
      eventType: LISTING_CREATED_EVENT,
      occurredAt: '2026-05-20T12:00:00.000Z',
      traceId: 'trace-1',
      listingId: 'listing-1',
      sellerId: 'seller-1',
      title: 'Desk lamp',
      price: 25,
      currency: 'CAD',
    };

    repo.findOne.mockResolvedValue(null);

    const result = await service.processListingCreatedEvent(event);

    expect(result.duplicate).toBe(false);
    expect(repo.create).toHaveBeenCalled();
    expect(repo.save).toHaveBeenCalled();
    expect((metrics.recordNotificationOutcome as jest.Mock)).toHaveBeenCalledWith(
      'processed',
      expect.any(Number),
    );
  });

  it('increments duplicate count when the same event is processed again', async () => {
    const repo = createRepo();
    const metrics = createMetrics();
    const service = new NotificationService(
      repo as any,
      createExperiments(),
      metrics,
      createLogger(),
      createTrace(),
    );
    const existing = {
      eventId: 'event-1',
      duplicateCount: 0,
      price: '25.00',
    };
    const event = {
      eventId: 'event-1',
      eventType: LISTING_CREATED_EVENT,
      occurredAt: '2026-05-20T12:00:00.000Z',
      traceId: 'trace-1',
      listingId: 'listing-1',
      sellerId: 'seller-1',
      title: 'Desk lamp',
      price: 25,
      currency: 'CAD',
    };

    repo.findOne.mockResolvedValue(existing);

    const result = await service.processListingCreatedEvent(event);

    expect(result.duplicate).toBe(true);
    expect(existing.duplicateCount).toBe(1);
    expect(repo.save).toHaveBeenCalledWith(existing);
    expect((metrics.recordNotificationOutcome as jest.Mock)).toHaveBeenCalledWith(
      'duplicate',
      expect.any(Number),
    );
  });
});
