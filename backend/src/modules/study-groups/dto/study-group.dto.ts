import { ApiProperty, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

const Trim = () =>
  Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
const MAX_MESSAGE = 5_000;

export class CreateStudyGroupDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(1000) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(50) category?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(16) icon?: string;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[a-z0-9-]{1,30}$/) color?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() isPrivate?: boolean;
}

export class UpdateStudyGroupDto extends PartialType(CreateStudyGroupDto) {}

export class QueryStudyGroupsDto {
  /** "true" lists the groups the user is in. */
  @ApiProperty({ required: false }) @IsOptional() @IsString() mine?: string;
  @ApiProperty({ required: false }) @IsOptional() @Trim() @IsString() @MaxLength(100) search?: string;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
}

export class JoinByCodeDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(20) inviteCode!: string;
}

export class TransferOwnershipDto {
  @ApiProperty({ description: "User ID of an existing group member who will become owner" })
  @IsString()
  newOwnerUserId!: string;
}

export class CreateGroupPostDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(MAX_MESSAGE) body!: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsUrl({ protocols: ["http", "https"], require_protocol: true })
  @MaxLength(190)
  attachmentUrl?: string;
  /** Only counts for the owner of the group. */
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() pinned?: boolean;
}

export class UpdateGroupPostDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE)
  body?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() pinned?: boolean;
}

export class QueryGroupPostsDto {
  /** Messages up to and including this moment, newest first. */
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() before?: string;
}
