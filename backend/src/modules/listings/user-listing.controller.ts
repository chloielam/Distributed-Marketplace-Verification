import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CreateListingDto } from './dto/create-listing.dto';
import { QueryOwnListingsDto } from './dto/query-own-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ListingService } from './listing.service';
import { MarkListingSoldDto } from './dto/mark-listing-sold.dto';
import { ListingAuthGuard } from './listing-auth.guard';
import { AuthenticatedUserId } from './authenticated-user-id.decorator';

@Controller('me/listings')
@UseGuards(ListingAuthGuard)
export class UserListingController {
  constructor(private readonly listings: ListingService) {}

  @Get()
  findUserListings(
    @AuthenticatedUserId() userId: string,
    @Query() query: QueryOwnListingsDto,
  ) {
    return this.listings.findBySeller(userId, query);
  }

  @Post()
  createListing(
    @AuthenticatedUserId() userId: string,
    @Body() body: CreateListingDto,
  ) {
    return this.listings.createListing(userId, body);
  }

  @Get(':listingId')
  findOneListing(
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @AuthenticatedUserId() userId: string,
  ) {
    return this.listings.findOneForSeller(listingId, userId);
  }

  @Patch(':listingId')
  updateListing(
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @AuthenticatedUserId() userId: string,
    @Body() body: UpdateListingDto,
  ) {
    return this.listings.updateListing(listingId, userId, body);
  }

  @Patch(':listingId/sold')
  markListingSold(
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @AuthenticatedUserId() userId: string,
    @Body() body: MarkListingSoldDto,
  ) {
    return this.listings.markListingAsSold(listingId, userId, body.buyerId);
  }

  @Delete(':listingId')
  @HttpCode(204)
  removeListing(
    @Param('listingId', new ParseUUIDPipe()) listingId: string,
    @AuthenticatedUserId() userId: string,
  ) {
    return this.listings.removeListing(listingId, userId);
  }
}
