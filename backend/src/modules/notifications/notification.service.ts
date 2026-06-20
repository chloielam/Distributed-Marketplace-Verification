import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ListingCreatedEvent } from '../../distributed/contracts';
import {
  NotificationDelivery,
  NotificationDeliveryStatus,
} from './entities/notification-delivery.entity';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectRepository(NotificationDelivery)
    private readonly deliveryRepo: Repository<NotificationDelivery>,
  ) {}

  async processListingCreatedEvent(event: ListingCreatedEvent) {
    const existing = await this.deliveryRepo.findOne({
      where: { eventId: event.eventId },
    });

    if (existing) {
      existing.duplicateCount += 1;
      const updated = await this.deliveryRepo.save(existing);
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
    this.logger.log(
      `Processed ${event.eventType} for listing ${event.listingId} (${event.eventId})`,
    );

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

    return this.deliveryRepo.save(failure);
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
}
