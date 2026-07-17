import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StructuredLoggerService } from '../../infrastructure/instrumentation/structured-logger.service';
import { TraceContextService } from '../../infrastructure/instrumentation/trace-context.service';
import { ListingCreatedEvent } from '../../distributed/contracts';
import { ExperimentControlService } from '../../infrastructure/instrumentation/experiment-control.service';
import { RabbitMqManagementService } from '../../infrastructure/rabbitmq/rabbitmq-management.service';
import { NotificationService } from './notification.service';

@Injectable()
export class NotificationConsumerService
  implements OnModuleInit, OnModuleDestroy
{
  private timer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly config: ConfigService,
    private readonly queue: RabbitMqManagementService,
    private readonly notifications: NotificationService,
    private readonly experiments: ExperimentControlService,
    private readonly logger: StructuredLoggerService,
    private readonly trace: TraceContextService,
  ) {}

  async onModuleInit() {
    const enabled =
      this.config.get<string>('NOTIFICATION_CONSUMER_ENABLED') !== 'false';
    if (!enabled) {
      this.logger.warn('notification_consumer_disabled');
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
    const faults = this.experiments.readState();
    if (faults.pauseNotificationConsumer) {
      this.experiments.recordTrigger('pauseNotificationConsumer');
      return;
    }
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

      await this.trace.run(
        {
          traceId: parsed.traceId,
          eventId: parsed.eventId,
          userId: parsed.sellerId,
          route: 'queue:listing-events',
        },
        async () => {
          try {
            await this.experiments.maybeDelay(
              'notificationProcessingDelayMs',
              faults.notificationProcessingDelayMs,
            );
            this.logger.info('notification_event_received', {
              eventId: parsed.eventId,
              userId: parsed.sellerId,
              listingId: parsed.listingId,
              outcome: 'received',
            });
            await this.notifications.processListingCreatedEvent(parsed);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            await this.notifications.recordFailedEvent(
              parsed,
              `Unhandled notification processing error: ${message}`,
              parsed as unknown as Record<string, unknown>,
            );
            throw error;
          }
        },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('notification_polling_failed', {
        outcome: 'failed',
        error: message,
      });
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
