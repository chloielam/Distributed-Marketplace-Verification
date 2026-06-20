import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RabbitMqModule } from '../../infrastructure/rabbitmq/rabbitmq.module';
import { NotificationDebugController } from './notification-debug.controller';
import { NotificationConsumerService } from './notification-consumer.service';
import { NotificationDelivery } from './entities/notification-delivery.entity';
import { NotificationService } from './notification.service';

@Module({
  imports: [TypeOrmModule.forFeature([NotificationDelivery]), RabbitMqModule],
  controllers: [NotificationDebugController],
  providers: [NotificationService, NotificationConsumerService],
  exports: [NotificationService],
})
export class NotificationModule {}
