import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ListingCreatedEvent } from '../../distributed/contracts';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { MetricsService } from '../../infrastructure/instrumentation/metrics.service';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import {
  NotificationDelivery,
  NotificationDeliveryStatus,
} from './entities/notification-delivery.entity';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(NotificationDelivery)
    private readonly deliveryRepo: Repository<NotificationDelivery>,
    private readonly experiments: ExperimentControlService,
    private readonly metrics: MetricsService,
    private readonly logger: StructuredLoggerService,
    private readonly trace: TraceContextService,
  ) {}

  async processListingCreatedEvent(event: ListingCreatedEvent) {
    this.trace.setEventId(event.eventId);
    this.trace.setUserId(event.sellerId);
    const faults = this.experiments.readState();

    if (faults.forceNotificationProcessingFailure) {
      this.experiments.recordTrigger('forceNotificationProcessingFailure');
      await this.recordFailedEvent(
        event,
        'Forced notification processing failure',
        event as unknown as Record<string, unknown>,
      );
      return {
        duplicate: false,
        delivery: null,
      };
    }

    const existing = await this.deliveryRepo.findOne({
      where: { eventId: event.eventId },
    });

    if (existing) {
      existing.duplicateCount += 1;
      const updated = await this.deliveryRepo.save(existing);
      this.metrics.recordNotificationOutcome('duplicate', this.computeLatencyMs(event));
      this.logger.warn('notification_duplicate_detected', {
        eventId: event.eventId,
        userId: event.sellerId,
        listingId: event.listingId,
        outcome: 'duplicate',
      });
      return {
        duplicate: true,
        delivery: this.mapDelivery(updated),
      };
    }

    const delivery = this.deliveryRepo.create({
      eventId: event.eventId,
      eventType: event.eventType,
      traceId: event.traceId,
      listingId: event.listingId,
      sellerId: event.sellerId,
      title: event.title,
      price: event.price.toFixed(2),
      currency: event.currency,
      payload: event as unknown as Record<string, unknown>,
      processedAt: new Date(),
      status: NotificationDeliveryStatus.PROCESSED,
    });

    const saved = await this.deliveryRepo.save(delivery);
    this.metrics.recordNotificationOutcome('processed', this.computeLatencyMs(event));
    this.logger.info('notification_event_processed', {
      eventId: event.eventId,
      userId: event.sellerId,
      listingId: event.listingId,
      outcome: 'processed',
      latencyMs: this.computeLatencyMs(event),
    });

    return {
      duplicate: false,
      delivery: this.mapDelivery(saved),
    };
  }

  async recordFailedEvent(
    event: ListingCreatedEvent | null,
    reason: string,
    rawPayload?: Record<string, unknown> | null,
  ) {
    const eventId = event?.eventId || `failed-${Date.now()}`;

    const existing = await this.deliveryRepo.findOne({ where: { eventId } });
    if (existing) return existing;

    const failure = this.deliveryRepo.create({
      eventId,
      eventType: event?.eventType || 'listing.created',
      traceId: event?.traceId,
      listingId: event?.listingId || 'unknown',
      sellerId: event?.sellerId || 'unknown',
      title: event?.title || 'unknown',
      price: event ? event.price.toFixed(2) : '0.00',
      currency: event?.currency || 'CAD',
      payload: rawPayload,
      status: NotificationDeliveryStatus.FAILED,
      failureReason: reason,
    });

    const saved = await this.deliveryRepo.save(failure);
    this.metrics.recordNotificationOutcome(
      'failed',
      event ? this.computeLatencyMs(event) : undefined,
    );
    this.logger.error('notification_event_failed', {
      eventId: saved.eventId,
      traceId: event?.traceId,
      userId: event?.sellerId,
      listingId: event?.listingId,
      outcome: 'failed',
      reason,
    });
    return saved;
  }

  async getDeliveries() {
    const deliveries = await this.deliveryRepo.find({
      order: { createdAt: 'DESC' },
    });
    return deliveries.map((delivery) => this.mapDelivery(delivery));
  }

  async getDeliveryByEventId(eventId: string) {
    const delivery = await this.deliveryRepo.findOne({ where: { eventId } });
    if (!delivery) {
      throw new NotFoundException('Notification delivery not found');
    }
    return this.mapDelivery(delivery);
  }

  async getSummary() {
    const deliveries = await this.deliveryRepo.find();
    const processed = deliveries.filter(
      (delivery) => delivery.status === NotificationDeliveryStatus.PROCESSED,
    ).length;
    const failed = deliveries.filter(
      (delivery) => delivery.status === NotificationDeliveryStatus.FAILED,
    ).length;

    return {
      total: deliveries.length,
      processed,
      failed,
      duplicatesIgnored: deliveries.reduce(
        (sum, delivery) => sum + delivery.duplicateCount,
        0,
      ),
    };
  }

  private mapDelivery(delivery: NotificationDelivery) {
    return {
      ...delivery,
      price: Number(delivery.price),
    };
  }

  private computeLatencyMs(event: ListingCreatedEvent) {
    return Math.max(0, Date.now() - new Date(event.occurredAt).getTime());
  }
}
