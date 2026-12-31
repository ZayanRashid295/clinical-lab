import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, IsOptional, Matches, MaxLength } from 'class-validator';
import {
  PASSWORD_MAX,
  PASSWORD_MAX_MESSAGE,
  PASSWORD_RULE,
  PASSWORD_RULE_MESSAGE,
} from "../../../common/utils/password-rule.util";

export class RegisterDto {
  @ApiProperty({ example: 'student@clinicallab.test' })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'Password1',
    description: 'At least 8 characters with at least one letter and one number',
  })
  @IsString()
  @MaxLength(PASSWORD_MAX, { message: PASSWORD_MAX_MESSAGE })
  @Matches(PASSWORD_RULE, { message: PASSWORD_RULE_MESSAGE })
  password: string;

  @ApiProperty({ example: 'Alex' })
  @IsString()
  firstName: string;

  @ApiProperty({ example: 'Student' })
  @IsString()
  lastName: string;

  @ApiProperty({ example: '+10000000004', required: false })
  @IsOptional()
  @IsString()
  phone?: string;
}
