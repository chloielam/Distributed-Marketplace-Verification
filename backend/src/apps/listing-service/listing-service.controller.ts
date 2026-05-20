import { Controller, Get } from '@nestjs/common';

@Controller()
export class ListingServiceController {
  @Get('health')
  health() {
    return {
      ok: true,
      service: 'listing-service',
    };
  }
}
