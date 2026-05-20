import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LISTING_SERVICE_ENTITIES } from '../../config/entities';
import { createTypeOrmOptions } from '../../config/typeorm.factory';
import { ListingModule } from '../../modules/listings/listing.module';
import { ListingServiceController } from './listing-service.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => createTypeOrmOptions(LISTING_SERVICE_ENTITIES),
    }),
    ListingModule,
  ],
  controllers: [ListingServiceController],
})
export class ListingServiceAppModule {}
