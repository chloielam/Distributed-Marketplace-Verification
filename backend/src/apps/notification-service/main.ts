import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import { configureApplication } from '../../config/app.bootstrap';
import { NotificationServiceAppModule } from './notification-service.module';

dotenv.config();

async function bootstrap() {
  if (process.env.NOTIFICATION_SERVICE_PORT) {
    process.env.PORT = process.env.NOTIFICATION_SERVICE_PORT;
  }

  const app = await NestFactory.create(NotificationServiceAppModule);
  await configureApplication(app, {
    serviceName: 'notification-service',
    withSessions: false,
  });
}

void bootstrap();
