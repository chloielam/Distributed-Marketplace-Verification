import { OtpCode } from '../modules/auth/otp.entity';
import { Session } from '../modules/auth/entities/session.entity';
import { Listing } from '../modules/listings/entities/listing.entity';
import { NotificationDelivery } from '../modules/notifications/entities/notification-delivery.entity';
import { UserProfile } from '../modules/users/entities/user-profile.entity';
import { User } from '../modules/users/entities/user.entity';

export const ALL_ENTITIES = [
  Listing,
  User,
  UserProfile,
  OtpCode,
  Session,
  NotificationDelivery,
];

export const AUTH_SERVICE_ENTITIES = [User, UserProfile, OtpCode, Session];

export const LISTING_SERVICE_ENTITIES = [Listing, User, Session];

export const NOTIFICATION_SERVICE_ENTITIES = [NotificationDelivery];
