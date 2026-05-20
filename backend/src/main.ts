import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as dotenv from 'dotenv';
import { configureApplication } from './config/app.bootstrap';
dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await configureApplication(app, { serviceName: 'monolith-backend' });
}
void bootstrap();
