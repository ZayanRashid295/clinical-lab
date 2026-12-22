import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export const UPLOAD_STATUSES = [
  "FAILED",
  "PENDING",
  "SAVED",
  "SAVE_FAILED",
  "REPLACED",
] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export class QueryQuestionUploadsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;

  @IsOptional()
  @IsIn(UPLOAD_STATUSES)
  status?: UploadStatus;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}

/** Files that never reached conversion (too large, connection lost, ...). */
export class ReportFailedUploadsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  sourceNames: string[];

  @IsString()
  @MaxLength(2000)
  error: string;
}

/** SAVED is deliberately absent: only the server records a save. */
export class UpdateQuestionUploadDto {
  @IsOptional()
  @IsIn(["FAILED", "SAVE_FAILED"])
  status?: "FAILED" | "SAVE_FAILED";

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  error?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  warnings?: string[];
}
