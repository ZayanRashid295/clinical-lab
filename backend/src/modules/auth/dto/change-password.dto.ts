import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";

export class ChangePasswordDto {
  @ApiProperty({ description: "The password used to sign in today" })
  @IsString()
  @IsNotEmpty({ message: "Enter your current password" })
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ description: "At least 8 characters with a letter and a number" })
  @IsString()
  // bcrypt only looks at the first 72 bytes.
  @MaxLength(72, { message: "Use at most 72 characters for the new password" })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, {
    message: "The new password needs at least 8 characters, with a letter and a number",
  })
  newPassword: string;
}
