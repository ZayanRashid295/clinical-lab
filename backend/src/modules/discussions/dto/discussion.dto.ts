import { ApiProperty, PartialType, PickType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsIn,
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
const MAX_TITLE = 200;
const MAX_BODY = 10_000;

export enum DiscussionContext {
  GENERAL = "GENERAL",
  QUESTION = "QUESTION",
  TOPIC = "TOPIC",
  SYSTEM = "SYSTEM",
  PRODUCT = "PRODUCT",
}

export class CreateDiscussionDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_TITLE) title!: string;
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_BODY) body!: string;
  @ApiProperty({ enum: DiscussionContext, required: false })
  @IsOptional()
  @IsEnum(DiscussionContext)
  context?: DiscussionContext;
  @ApiProperty({ required: false }) @IsOptional() @IsString() questionId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() topicId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() systemId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() productId?: string;
}

/** Text and category can be changed by the author, `pinned` and `isClosed` by staff. */
export class UpdateDiscussionDto extends PartialType(
  PickType(CreateDiscussionDto, ["title", "body", "context"] as const)
) {
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() pinned?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isClosed?: boolean;
}

export class CreateReplyDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_BODY) body!: string;
  /** Accepted from older pages but ignored: an answer is marked on an existing reply. */
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isAnswer?: boolean;
}

export class UpdateReplyDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_BODY)
  body?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isAnswer?: boolean;
}

export class VoteDto {
  @ApiProperty({ description: "1 for upvote, -1 for downvote, 0 to take the vote back" })
  @IsIn([1, 0, -1])
  vote!: 1 | 0 | -1;
}

export class QueryDiscussionDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() search?: string;
  @ApiProperty({ enum: DiscussionContext, required: false })
  @IsOptional()
  @IsEnum(DiscussionContext)
  context?: DiscussionContext;
  @ApiProperty({ required: false }) @IsOptional() @IsString() questionId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() topicId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() systemId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() productId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() authorId?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip?: number;
  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;
}
