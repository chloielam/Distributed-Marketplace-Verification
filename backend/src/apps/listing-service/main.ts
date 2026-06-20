import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import { configureApplication } from '../../config/app.bootstrap';
import { ListingServiceAppModule } from './listing-service.module';

dotenv.config();

async function bootstrap() {
  if (process.env.LISTING_SERVICE_PORT) {
    process.env.PORT = process.env.LISTING_SERVICE_PORT;
  }

  const app = await NestFactory.create(ListingServiceAppModule);
  await configureApplication(app, {
    serviceName: 'listing-service',
    withSessions: false,
  });
}

void bootstrap();
