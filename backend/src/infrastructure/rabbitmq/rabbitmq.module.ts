import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMqManagementService } from './rabbitmq-management.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [RabbitMqManagementService],
  exports: [RabbitMqManagementService],
})
export class RabbitMqModule {}
