import { Controller, Get } from '@nestjs/common';

@Controller()
export class AuthServiceController {
  @Get('health')
  health() {
    return {
      ok: true,
      service: 'auth-service',
    };
  }
}
