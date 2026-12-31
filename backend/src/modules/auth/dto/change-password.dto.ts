import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";
import {
  PASSWORD_MAX,
  PASSWORD_MAX_MESSAGE,
  PASSWORD_RULE,
  PASSWORD_RULE_MESSAGE,
} from "../../../common/utils/password-rule.util";

export class ChangePasswordDto {
  @ApiProperty({ description: "The password used to sign in today" })
  @IsString()
  @IsNotEmpty({ message: "Enter your current password" })
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ description: "At least 8 characters with a letter and a number" })
  @IsString()
  @MaxLength(PASSWORD_MAX, { message: PASSWORD_MAX_MESSAGE })
  @Matches(PASSWORD_RULE, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}
