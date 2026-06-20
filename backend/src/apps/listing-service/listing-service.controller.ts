import { Controller, Get } from '@nestjs/common';
import { ListingAuthService } from '../../modules/listings/listing-auth.service';

@Controller()
export class ListingServiceController {
  constructor(private readonly auth: ListingAuthService) {}

  @Get('health')
  async health() {
    const authStatus = await this.auth.isAuthServiceReachable();
    return {
      ok: authStatus.reachable,
      service: 'listing-service',
      auth: authStatus,
    };
  }
}
