import type { Request } from 'express';
import { AuthenticatedUserSummary } from '../../distributed/contracts';

export interface ListingRequest extends Request {
  authenticatedUser?: AuthenticatedUserSummary;
}
