import { Injectable } from '@nestjs/common';
import { buildListingCreatedEvent } from '../../distributed/events/listing-event.factory';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { Listing } from './entities/listing.entity';
import { RabbitMqManagementService } from '../../infrastructure/rabbitmq/rabbitmq-management.service';

@Injectable()
export class ListingEventsPublisher {
  constructor(
    private readonly queue: RabbitMqManagementService,
    private readonly experiments: ExperimentControlService,
    private readonly metrics: MetricsService,
    private readonly logger: StructuredLoggerService,
    private readonly trace: TraceContextService,
  ) {}

  async publishListingCreated(listing: Listing) {
    const traceId: string | undefined = this.trace.getTraceId();
    const event = buildListingCreatedEvent(listing, traceId);
    this.trace.setEventId(event.eventId);
    const duplicatePublishes =
      this.experiments.readState().listingCreatedDuplicatePublishes;

    try {
      await this.queue.publishToQueue(event);
      this.metrics.recordListingEventPublish('success');
      this.logger.info('listing_event_published', {
        eventId: event.eventId,
        traceId: event.traceId,
        userId: event.sellerId,
        listingId: event.listingId,
        outcome: 'success',
        duplicatePublishes,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.metrics.recordListingEventPublish('failure');
      this.logger.error('listing_event_publish_failed', {
        eventId: event.eventId,
        traceId: event.traceId,
        userId: event.sellerId,
        listingId: event.listingId,
        outcome: 'failure',
        error: message,
      });
      return null;
    }

    for (let index = 0; index < duplicatePublishes; index += 1) {
      try {
        await this.queue.publishToQueue(event);
        this.metrics.recordListingEventPublish('success');
        this.experiments.recordTrigger('listingCreatedDuplicatePublishes');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.metrics.recordListingEventPublish('failure');
        this.logger.error('listing_event_duplicate_publish_failed', {
          eventId: event.eventId,
          traceId: event.traceId,
          userId: event.sellerId,
          listingId: event.listingId,
          outcome: 'failure',
          duplicateIndex: index,
          error: message,
        });
        break;
      }
    }

    return event;
  }
}
