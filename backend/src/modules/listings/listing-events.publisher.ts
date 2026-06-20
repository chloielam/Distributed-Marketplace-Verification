import { Injectable, Logger } from '@nestjs/common';
import { buildListingCreatedEvent } from '../../distributed/events/listing-event.factory';
import { Listing } from './entities/listing.entity';
import { RabbitMqManagementService } from '../../infrastructure/rabbitmq/rabbitmq-management.service';

@Injectable()
export class ListingEventsPublisher {
  private readonly logger = new Logger(ListingEventsPublisher.name);

  constructor(private readonly queue: RabbitMqManagementService) {}

  async publishListingCreated(listing: Listing) {
    const event = buildListingCreatedEvent(listing);

    try {
      await this.queue.publishToQueue(event);
      this.logger.log(
        `Published ${event.eventType} for listing ${event.listingId} (${event.eventId})`,
      );
      return event;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to publish ${event.eventType} for listing ${event.listingId}: ${message}`,
      );
      return null;
    }
  }
}
