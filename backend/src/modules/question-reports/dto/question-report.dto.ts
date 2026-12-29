import { ApiProperty } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";

const Trim = () =>
  Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
const MAX_TEXT = 2_000;

export enum QuestionReportReason {
  INCORRECT_ANSWER = "INCORRECT_ANSWER",
  TYPO = "TYPO",
  UNCLEAR = "UNCLEAR",
  OUTDATED = "OUTDATED",
  DUPLICATE = "DUPLICATE",
  OFFENSIVE = "OFFENSIVE",
  OTHER = "OTHER",
}

export enum QuestionReportStatus {
  OPEN = "OPEN",
  TRIAGED = "TRIAGED",
  ACCEPTED = "ACCEPTED",
  REJECTED = "REJECTED",
  RESOLVED = "RESOLVED",
}

export class CreateQuestionReportDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(191) questionId!: string;
  @ApiProperty({ enum: QuestionReportReason })
  @IsEnum(QuestionReportReason)
  reason!: QuestionReportReason;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(MAX_TEXT) details?: string;
}

/** What support can change; the report itself stays as the student wrote it. */
export class UpdateQuestionReportDto {
  @ApiProperty({ enum: QuestionReportStatus, required: false })
  @IsOptional()
  @IsEnum(QuestionReportStatus)
  status?: QuestionReportStatus;
  /** An empty text removes the note. */
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(MAX_TEXT) resolution?: string;
}

export class QueryQuestionReportsDto {
  @ApiProperty({ enum: QuestionReportStatus, required: false })
  @IsOptional()
  @IsEnum(QuestionReportStatus)
  status?: QuestionReportStatus;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(100) search?: string;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
}
