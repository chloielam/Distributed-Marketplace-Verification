import { OtpCode } from '../modules/auth/otp.entity';
import { Session } from '../modules/auth/entities/session.entity';
import { Conversation } from '../modules/chat/entities/conversation.entity';
import { Message } from '../modules/chat/entities/message.entity';
import { Listing } from '../modules/listings/entities/listing.entity';
import { NotificationDelivery } from '../modules/notifications/entities/notification-delivery.entity';
import { SellerRating } from '../modules/ratings/entities/seller-rating.entity';
import { UserProfile } from '../modules/users/entities/user-profile.entity';
import { User } from '../modules/users/entities/user.entity';

export const ALL_ENTITIES = [
  Listing,
  User,
  UserProfile,
  OtpCode,
  Session,
  Conversation,
  Message,
  SellerRating,
  NotificationDelivery,
];

export const AUTH_SERVICE_ENTITIES = [User, UserProfile, OtpCode, Session];

export const LISTING_SERVICE_ENTITIES = [Listing, User, Session];

export const NOTIFICATION_SERVICE_ENTITIES = [NotificationDelivery];
