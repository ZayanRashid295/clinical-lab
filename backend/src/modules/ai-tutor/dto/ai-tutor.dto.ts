import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsEnum, IsOptional, IsString, Matches, MaxLength, ValidateIf } from "class-validator";

/** May be left out, but null is refused: these columns always have a value. */
const MayBeMissing = () => ValidateIf((_, value) => value !== undefined);
const Trimmed = () => Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
/** Half an emoji, as left by cutting a text, can't be saved. */
const WellFormed = () =>
  Transform(({ value }) =>
    typeof value === "string"
      ? value.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
      : value
  );
/** What the database has room for. */
const SHORT_TEXT = 191;

export enum AiTutorContext {
  GENERAL = "GENERAL",
  QUESTION = "QUESTION",
  TOPIC = "TOPIC",
  SYSTEM = "SYSTEM",
  PRODUCT = "PRODUCT",
  STUDY_PLAN = "STUDY_PLAN",
}

export class CreateConversationDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @WellFormed()
  @Trimmed()
  @IsString()
  @MaxLength(SHORT_TEXT)
  title?: string;

  @ApiProperty({ enum: AiTutorContext, required: false })
  @MayBeMissing()
  @IsEnum(AiTutorContext)
  context?: AiTutorContext;

  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(SHORT_TEXT) contextId?: string;
}

export class UpdateConversationDto {
  @ApiProperty({ required: false })
  @MayBeMissing()
  @WellFormed()
  @Trimmed()
  @IsString()
  @MaxLength(SHORT_TEXT)
  @Matches(/\S/, { message: "title should not be empty" })
  title?: string;

  @ApiProperty({ enum: AiTutorContext, required: false })
  @MayBeMissing()
  @IsEnum(AiTutorContext)
  context?: AiTutorContext;

  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(SHORT_TEXT) contextId?: string;
  @ApiProperty({ required: false }) @MayBeMissing() @IsBoolean() pinned?: boolean;
  /** False brings an archived chat back. */
  @ApiProperty({ required: false }) @MayBeMissing() @IsBoolean() archive?: boolean;
}

export class SendMessageDto {
  @ApiProperty()
  @WellFormed()
  @IsString()
  @Matches(/\S/, { message: "content should not be empty" })
  @MaxLength(4000)
  content!: string;
}
