import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ListingCreatedEvent } from '../../distributed/contracts';
import { RabbitMqManagementService } from '../../infrastructure/rabbitmq/rabbitmq-management.service';
import { NotificationService } from './notification.service';

@Injectable()
export class NotificationConsumerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationConsumerService.name);
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly config: ConfigService,
    private readonly queue: RabbitMqManagementService,
    private readonly notifications: NotificationService,
  ) {}

  async onModuleInit() {
    const enabled =
      this.config.get<string>('NOTIFICATION_CONSUMER_ENABLED') !== 'false';
    if (!enabled) {
      this.logger.warn('Notification consumer is disabled by configuration');
      return;
    }

    await this.queue.ensureQueue();
    const intervalMs = Number(
      this.config.get<string>('NOTIFICATION_POLL_INTERVAL_MS') || 2000,
    );
    this.timer = setInterval(() => void this.pollOnce(), intervalMs);
    void this.pollOnce();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async pollOnce() {
    if (this.isPolling) return;
    this.isPolling = true;

    try {
      const message =
        await this.queue.getNextMessage<ListingCreatedEvent>();
      if (!message?.payload) return;

      const parsed = this.parsePayload(message.payload);
      if (!parsed) {
        await this.notifications.recordFailedEvent(
          null,
          'Invalid message payload received from queue',
          { payload: message.payload as unknown as Record<string, unknown> },
        );
        return;
      }

      await this.notifications.processListingCreatedEvent(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Notification polling failed: ${message}`);
    } finally {
      this.isPolling = false;
    }
  }

  private parsePayload(payload: ListingCreatedEvent | string) {
    try {
      if (typeof payload === 'string') {
        return JSON.parse(payload) as ListingCreatedEvent;
      }
      return payload;
    } catch {
      return null;
    }
  }
}
