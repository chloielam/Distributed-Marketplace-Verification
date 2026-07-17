import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../../modules/auth/auth.module';
import { AUTH_SERVICE_ENTITIES } from '../../config/entities';
import { createTypeOrmOptions } from '../../config/typeorm.factory';
import { AuthServiceController } from './auth-service.controller';
import { InstrumentationModule } from '../../infrastructure/instrumentation/instrumentation.module';
import { TestSupportModule } from '../../modules/test-support/test-support.module';

const OPTIONAL_MODULES =
  process.env.NODE_ENV === 'production' ||
  process.env.ENABLE_TEST_SUPPORT === 'false'
    ? []
    : [TestSupportModule];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(AUTH_SERVICE_ENTITIES),
    }),
    InstrumentationModule,
    AuthModule,
    ...OPTIONAL_MODULES,
  ],
  controllers: [AuthServiceController],
})
export class AuthServiceAppModule {}
