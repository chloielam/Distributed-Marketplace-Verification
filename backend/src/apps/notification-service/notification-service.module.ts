import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NOTIFICATION_SERVICE_ENTITIES } from '../../config/entities';
import { createTypeOrmOptions } from '../../config/typeorm.factory';
import { InstrumentationModule } from '../../infrastructure/instrumentation/instrumentation.module';
import { RabbitMqModule } from '../../infrastructure/rabbitmq/rabbitmq.module';
import { NotificationModule } from '../../modules/notifications/notification.module';
import { NotificationServiceController } from './notification-service.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(NOTIFICATION_SERVICE_ENTITIES),
    }),
    InstrumentationModule,
    RabbitMqModule,
    NotificationModule,
  ],
  controllers: [NotificationServiceController],
})
export class NotificationServiceAppModule {}
