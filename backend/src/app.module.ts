import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './modules/users/users.module';
import { ListingModule } from './modules/listings/listing.module';
import { AppController } from './app.controller';
import { AuthModule } from './modules/auth/auth.module';
import { ChatModule } from './modules/chat/chat.module';
import { TestSupportModule } from './modules/test-support/test-support.module';
import { SellerRatingsModule } from './modules/ratings/seller-ratings.module';
import { ALL_ENTITIES } from './config/entities';
import { createTypeOrmOptions } from './config/typeorm.factory';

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
    UsersModule,
    ListingModule,
    ChatModule,
    AuthModule,
    SellerRatingsModule,
    ...OPTIONAL_MODULES,
  ],
  controllers: [AppController],
})
export class AppModule {}
