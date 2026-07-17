import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class UpdateExperimentFaultsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30000)
  authValidationDelayMs?: number;

  @IsOptional()
  @IsBoolean()
  forceAuthValidationFailure?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  listingCreatedDuplicatePublishes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30000)
  notificationProcessingDelayMs?: number;

  @IsOptional()
  @IsBoolean()
  forceNotificationProcessingFailure?: boolean;

  @IsOptional()
  @IsBoolean()
  pauseNotificationConsumer?: boolean;
}
