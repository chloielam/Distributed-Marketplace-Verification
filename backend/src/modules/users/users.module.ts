import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { SellerRatingsModule } from '../ratings/seller-ratings.module';
import { UsersCoreModule } from './users-core.module';

@Module({
  imports: [UsersCoreModule, SellerRatingsModule],
  controllers: [UsersController],
})
export class UsersModule {}
