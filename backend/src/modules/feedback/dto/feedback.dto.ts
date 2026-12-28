import { ApiProperty, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

const Trim = () =>
  Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
const MAX_SUBJECT = 190; // what the database column holds
const MAX_BODY = 10_000;

export enum FeedbackCategory {
  GENERAL = "GENERAL",
  BUG = "BUG",
  FEATURE_REQUEST = "FEATURE_REQUEST",
  CONTENT = "CONTENT",
  BILLING = "BILLING",
  ACCOUNT = "ACCOUNT",
}

export enum FeedbackPriority {
  LOW = "LOW",
  NORMAL = "NORMAL",
  HIGH = "HIGH",
  URGENT = "URGENT",
}

export enum FeedbackStatus {
  OPEN = "OPEN",
  IN_PROGRESS = "IN_PROGRESS",
  WAITING_USER = "WAITING_USER",
  RESOLVED = "RESOLVED",
  CLOSED = "CLOSED",
}

export class CreateFeedbackDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_SUBJECT) subject!: string;
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_BODY) body!: string;
  @ApiProperty({ enum: FeedbackCategory, required: false })
  @IsOptional()
  @IsEnum(FeedbackCategory)
  category?: FeedbackCategory;
  @ApiProperty({ enum: FeedbackPriority, required: false })
  @IsOptional()
  @IsEnum(FeedbackPriority)
  priority?: FeedbackPriority;
}

export class UpdateFeedbackDto extends PartialType(CreateFeedbackDto) {
  @ApiProperty({ enum: FeedbackStatus, required: false })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;
}

export class CreateFeedbackReplyDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_BODY) body!: string;
}

export class QueryFeedbackDto {
  @ApiProperty({ enum: FeedbackStatus, required: false })
  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(100) search?: string;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
}
