import { Controller, Get } from '@nestjs/common';
import { RabbitMqManagementService } from '../../infrastructure/rabbitmq/rabbitmq-management.service';

@Controller()
export class NotificationServiceController {
  constructor(private readonly queue: RabbitMqManagementService) {}

  @Get('health')
  async health() {
    const queueReachable = await this.queue.isQueueReachable();
    return {
      ok: queueReachable,
      service: 'notification-service',
      queueReachable,
    };
  }
}
