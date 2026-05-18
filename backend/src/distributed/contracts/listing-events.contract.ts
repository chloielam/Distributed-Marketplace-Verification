export const LISTING_CREATED_EVENT = 'listing.created';

export interface ListingCreatedEvent {
  eventId: string;
  eventType: typeof LISTING_CREATED_EVENT;
  occurredAt: string;
  traceId: string;
  listingId: string;
  sellerId: string;
  title: string;
  price: number;
  currency: string;
}
