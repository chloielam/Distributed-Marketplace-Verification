import { Listing, ListingStatus } from '../../modules/listings/entities/listing.entity';
import { LISTING_CREATED_EVENT } from '../contracts';
import { buildListingCreatedEvent } from './listing-event.factory';

describe('buildListingCreatedEvent', () => {
  it('maps a listing into the distributed event contract', () => {
    const createdAt = new Date('2026-05-18T12:00:00.000Z');
    const listing = {
      id: 'listing-123',
      seller_id: 'seller-123',
      title: 'Desk lamp',
      price: '25.00',
      currency: 'CAD',
      status: ListingStatus.ACTIVE,
      category: 'Home',
      city: 'St. John\'s',
      campus: 'St. John\'s',
      createdAt,
    } as Listing;

    const event = buildListingCreatedEvent(listing, 'trace-123');

    expect(event).toMatchObject({
      eventType: LISTING_CREATED_EVENT,
      occurredAt: createdAt.toISOString(),
      traceId: 'trace-123',
      listingId: 'listing-123',
      sellerId: 'seller-123',
      title: 'Desk lamp',
      price: 25,
      currency: 'CAD',
    });
    expect(event.eventId).toBeDefined();
  });
});
