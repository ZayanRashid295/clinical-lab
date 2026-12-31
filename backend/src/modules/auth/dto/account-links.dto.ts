import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";
import {
  PASSWORD_MAX,
  PASSWORD_MAX_MESSAGE,
  PASSWORD_RULE,
  PASSWORD_RULE_MESSAGE,
} from "../../../common/utils/password-rule.util";

export class ForgotPasswordDto {
  @ApiProperty({ example: "student@clinicallab.test" })
  @IsEmail({}, { message: "Enter a valid e-mail address" })
  @MaxLength(191)
  email: string;
}

export class LinkTokenDto {
  @ApiProperty({ description: "The token from the link in the e-mail" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  token: string;
}

export class ResetPasswordDto extends LinkTokenDto {
  @ApiProperty({ description: "At least 8 characters with a letter and a number" })
  @IsString()
  @MaxLength(PASSWORD_MAX, { message: PASSWORD_MAX_MESSAGE })
  @Matches(PASSWORD_RULE, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}
