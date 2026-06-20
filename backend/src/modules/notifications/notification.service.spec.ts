import { NotificationService } from './notification.service';
import { LISTING_CREATED_EVENT } from '../../distributed/contracts';

describe('NotificationService', () => {
  const createRepo = () => ({
    findOne: jest.fn(),
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    find: jest.fn(),
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('stores a new listing-created event as a processed delivery', async () => {
    const repo = createRepo();
    const service = new NotificationService(repo as any);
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
  });

  it('increments duplicate count when the same event is processed again', async () => {
    const repo = createRepo();
    const service = new NotificationService(repo as any);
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
  });
});
