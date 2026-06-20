import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Listing } from './entities/listing.entity';
import { ListingController } from './listing.controller';
import { ListingService } from './listing.service';
import { UserListingController } from './user-listing.controller';
import { User } from '../users/entities/user.entity';
import { ListingEventsPublisher } from './listing-events.publisher';
import { RabbitMqModule } from '../../infrastructure/rabbitmq/rabbitmq.module';
import { ListingAuthGuard } from './listing-auth.guard';
import { ListingAuthService } from './listing-auth.service';

@Module({
  imports: [
    RabbitMqModule,
    TypeOrmModule.forFeature([Listing, User]), // repositories for Listing & User entities
  ],
  controllers: [ListingController, UserListingController],
  providers: [
    ListingService,
    ListingEventsPublisher,
    ListingAuthService,
    ListingAuthGuard,
  ],
  exports: [ListingService], // allow other modules (e.g., Orders) to use ListingService
})
export class ListingModule {}
