import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { ListingRequest } from './listing-auth.types';

export const AuthenticatedUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<ListingRequest>();
    const userId = request.authenticatedUser?.userId;

    if (!userId) {
      throw new UnauthorizedException('Not authenticated');
    }

    return userId;
  },
);
