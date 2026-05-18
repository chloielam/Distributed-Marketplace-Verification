export interface AuthenticatedUserSummary {
  id: string;
  userId: string;
  email: string;
  firstName?: string;
  lastName?: string;
  profilePictureUrl?: string;
}

export interface AuthValidationSuccess {
  authenticated: true;
  user: AuthenticatedUserSummary;
}

export interface AuthValidationFailure {
  authenticated: false;
}

export type AuthValidationResponse =
  | AuthValidationSuccess
  | AuthValidationFailure;
