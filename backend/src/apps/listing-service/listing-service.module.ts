import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LISTING_SERVICE_ENTITIES } from '../../config/entities';
import { createTypeOrmOptions } from '../../config/typeorm.factory';
import { ListingModule } from '../../modules/listings/listing.module';
import { ListingServiceController } from './listing-service.controller';
import { InstrumentationModule } from '../../infrastructure/instrumentation/instrumentation.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(LISTING_SERVICE_ENTITIES),
    }),
    InstrumentationModule,
    ListingModule,
  ],
  controllers: [ListingServiceController],
})
export class ListingServiceAppModule {}
