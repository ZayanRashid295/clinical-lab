import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";

/** Fields any authenticated user may update on their own account. */
export class UpdateOwnProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "First name can have at most 100 characters" })
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "Last name can have at most 100 characters" })
  lastName?: string;

  @ApiPropertyOptional({ description: "A new address needs `currentPassword` too" })
  @IsOptional()
  @IsEmail({}, { message: "Enter a valid e-mail address" })
  @MaxLength(191, { message: "This e-mail address is too long" })
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentPassword?: string;

  /** Pass null or "" to clear the phone number. */
  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(40, { message: "Enter a valid phone number, with 10 to 15 digits" })
  phone?: string | null;
}
