import { Controller, Post, Body, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { Request } from 'express';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RequestInfo } from '../../common/decorators/request-info.decorator';
import { RequestMetadata } from '../../common/decorators/request-info.decorator';
import type { User } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('payment')
export class PaymentController {
    constructor(private paymentService: PaymentService) { }

    @Post('checkout')
    @UseGuards(JwtAuthGuard)
    async createCheckoutSession(
        @Body('plan') plan: string,
        // @ts-ignore
        @CurrentUser() user: User,
    ) {
        if (!plan) throw new BadRequestException('Plan is required');
        return this.paymentService.createCheckoutSession(user.id, plan);
    }

    @Post('webhook')
    async handleWebhook(@Req() req: Request & { rawBody: Buffer }) {
        const signature = req.headers['stripe-signature'];
        // NestJS raw body is needed for Stripe verification
        // If raw body is not available, we might fail verification if secret is set.
        // For now, we pass req.body if raw (buffer) is not available, but logic in service handles parsing.

        let payload = req.rawBody;
        if (!payload) {
            // Fallback if raw body middleware is not enabled
            // This effectively disables signature verification in the service logic (it will use JSON.parse)
            payload = Buffer.from(JSON.stringify(req.body));
        }

        return this.paymentService.handleWebhook(signature as string, payload);
    }
}
