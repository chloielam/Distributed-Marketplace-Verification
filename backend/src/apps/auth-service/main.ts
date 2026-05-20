import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import { configureApplication } from '../../config/app.bootstrap';
import { AuthServiceAppModule } from './auth-service.module';

dotenv.config();

async function bootstrap() {
  if (!process.env.PORT && process.env.AUTH_SERVICE_PORT) {
    process.env.PORT = process.env.AUTH_SERVICE_PORT;
  }

  const app = await NestFactory.create(AuthServiceAppModule);
  await configureApplication(app, { serviceName: 'auth-service' });
}

void bootstrap();
