import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ListingModule } from './modules/listings/listing.module';
import { AppController } from './app.controller';
import { AuthModule } from './modules/auth/auth.module';
import { TestSupportModule } from './modules/test-support/test-support.module';
import { ALL_ENTITIES } from './config/entities';
import { createTypeOrmOptions } from './config/typeorm.factory';
import { InstrumentationModule } from './infrastructure/instrumentation/instrumentation.module';

const OPTIONAL_MODULES =
  process.env.NODE_ENV === 'production' ||
  process.env.ENABLE_TEST_SUPPORT === 'false'
    ? []
    : [TestSupportModule];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(ALL_ENTITIES),
    }),
    InstrumentationModule,
    ListingModule,
    AuthModule,
    ...OPTIONAL_MODULES,
  ],
  controllers: [AppController],
})
export class AppModule {}
