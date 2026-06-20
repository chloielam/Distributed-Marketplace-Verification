import { Controller, Get, Param } from '@nestjs/common';
import { NotificationService } from './notification.service';

@Controller('notifications/debug')
export class NotificationDebugController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  getAll() {
    return this.notifications.getDeliveries();
  }

  @Get('summary')
  getSummary() {
    return this.notifications.getSummary();
  }

  @Get(':eventId')
  getOne(@Param('eventId') eventId: string) {
    return this.notifications.getDeliveryByEventId(eventId);
  }
}
