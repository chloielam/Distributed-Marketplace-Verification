import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ListingAuthService } from './listing-auth.service';
import { ListingRequest } from './listing-auth.types';

@Injectable()
export class ListingAuthGuard implements CanActivate {
  constructor(private readonly auth: ListingAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<ListingRequest>();
    await this.auth.authenticateRequest(request);
    return true;
  }
}
