import { BadRequestException, Controller, Headers, HttpCode, Post, RawBodyRequest, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { BillingWebhooksService } from "./billing-webhooks.service";

@ApiTags("billing-webhooks")
@Controller("billing/webhooks")
export class BillingWebhooksController {
  constructor(private webhooksService: BillingWebhooksService) {}

  @Post("stripe")
  @HttpCode(200)
  async stripe(
    @Req() req: RawBodyRequest<Request>,
    @Headers("stripe-signature") signature: string
  ) {
    if (!req.rawBody || !signature) throw new BadRequestException("Invalid signature");
    return this.webhooksService.handleStripeWebhook(req.rawBody, signature);
  }
}
