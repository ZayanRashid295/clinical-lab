import { IsEnum, IsNumber, IsOptional, IsString, ValidateIf } from "class-validator";
import { BillingInterval } from "@prisma/client";

export class SubscribeDto {
  @IsString()
  planId: string;

  @ValidateIf((o) => o.paymentMethodId !== undefined && o.paymentMethodId !== null)
  @IsString()
  paymentMethodId?: string;

  @IsOptional()
  @IsEnum(BillingInterval)
  billingInterval?: BillingInterval;

  @IsOptional()
  @IsString()
  promotionCode?: string;

  /** The price the user saw. When it is another one by now, nothing is charged. */
  @IsOptional()
  @IsNumber()
  expectedAmount?: number;

  /** @deprecated use promotionCode */
  @IsOptional()
  @IsString()
  couponCode?: string;
}
