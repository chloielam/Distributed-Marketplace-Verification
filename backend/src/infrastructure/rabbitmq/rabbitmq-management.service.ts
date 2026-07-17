import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface QueueMessage<TPayload> {
  payload: TPayload;
}

@Injectable()
export class RabbitMqManagementService {
  private readonly logger = new Logger(RabbitMqManagementService.name);
  private readonly apiBaseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly queueName: string;
  private readonly virtualHost: string;

  constructor(private readonly config: ConfigService) {
    this.apiBaseUrl = (
      this.config.get<string>('RABBITMQ_API_URL') ||
      'http://localhost:15672/api'
    ).replace(/\/$/, '');
    this.username = this.config.get<string>('RABBITMQ_USERNAME') || 'guest';
    this.password = this.config.get<string>('RABBITMQ_PASSWORD') || 'guest';
    this.queueName =
      this.config.get<string>('LISTING_EVENTS_QUEUE') || 'listing-events';
    this.virtualHost = this.config.get<string>('RABBITMQ_VHOST') || '/';
  }

  async ensureQueue(queueName = this.queueName) {
    const path = this.buildQueuePath(queueName);
    await this.request(path, {
      method: 'PUT',
      body: JSON.stringify({
        durable: true,
        auto_delete: false,
        arguments: {},
      }),
    });
  }

  async publishToQueue<TPayload>(
    payload: TPayload,
    queueName = this.queueName,
  ) {
    await this.ensureQueue(queueName);
    await this.request(`/exchanges/${this.encodedVhost()}/amq.default/publish`, {
      method: 'POST',
      body: JSON.stringify({
        properties: {},
        routing_key: queueName,
        payload: JSON.stringify(payload),
        payload_encoding: 'string',
      }),
    });
  }

  async getNextMessage<TPayload>(
    queueName = this.queueName,
  ): Promise<QueueMessage<TPayload> | null> {
    await this.ensureQueue(queueName);
    const messages = await this.request<QueueMessage<TPayload>[]>(
      `${this.buildQueuePath(queueName)}/get`,
      {
        method: 'POST',
        body: JSON.stringify({
          count: 1,
          ackmode: 'ack_requeue_false',
          encoding: 'auto',
          truncate: 50000,
        }),
      },
    );

    if (!messages.length) return null;
    return messages[0];
  }

  async isQueueReachable(queueName = this.queueName) {
    try {
      await this.request(this.buildQueuePath(queueName), {
        method: 'GET',
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Queue health check failed: ${message}`);
      return false;
    }
  }

  private buildQueuePath(queueName: string) {
    return `/queues/${this.encodedVhost()}/${encodeURIComponent(queueName)}`;
  }

  private encodedVhost() {
    return encodeURIComponent(this.virtualHost);
  }

  private async request<TResponse = unknown>(
    path: string,
    init: RequestInit,
  ): Promise<TResponse> {
    const response = await fetch(`${this.apiBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: this.authHeader(),
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `RabbitMQ API request failed: ${response.status} ${response.statusText} ${body}`,
      );
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    const body = await response.text();
    if (!body.trim().length) {
      return undefined as TResponse;
    }

    try {
      return JSON.parse(body) as TResponse;
    } catch {
      return body as TResponse;
    }
  }

  private authHeader() {
    const token = Buffer.from(`${this.username}:${this.password}`).toString(
      'base64',
    );
    return `Basic ${token}`;
  }
}
