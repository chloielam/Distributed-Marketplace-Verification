import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../modules/auth/auth.module';
import { AUTH_SERVICE_ENTITIES } from '../../config/entities';
import { createTypeOrmOptions } from '../../config/typeorm.factory';
import { AuthServiceController } from './auth-service.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(AUTH_SERVICE_ENTITIES),
    }),
    AuthModule,
  ],
  controllers: [AuthServiceController],
})
export class AuthServiceAppModule {}
