import { randomUUID } from 'crypto';
import { Listing } from '../../modules/listings/entities/listing.entity';
import {
  LISTING_CREATED_EVENT,
  ListingCreatedEvent,
} from '../contracts/listing-events.contract';

export function buildListingCreatedEvent(
  listing: Listing,
  traceId: string | undefined,
): ListingCreatedEvent {
  return {
    eventId: randomUUID(),
    eventType: LISTING_CREATED_EVENT,
    occurredAt: (listing.createdAt ?? new Date()).toISOString(),
    traceId: traceId ?? randomUUID(),
    listingId: listing.id,
    sellerId: listing.seller_id,
    title: listing.title,
    price: Number(listing.price),
    currency: listing.currency,
  };
}
