import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import Stripe from 'stripe';

@Injectable()
export class PaymentService {
    private stripe: Stripe;
    private readonly logger = new Logger(PaymentService.name);

    constructor(
        private configService: ConfigService,
        private prisma: PrismaService,
    ) {
        const apiKey = this.configService.get<string>('STRIPE_SECRET_KEY') || 'sk_test_placeholder';
        this.stripe = new Stripe(apiKey, {
            apiVersion: '2023-10-16' as any, // Cast to any to avoid strict version check
            typescript: true,
        });
    }

    async createCheckoutSession(userId: string, plan: string) {
        try {
            this.logger.log(`Creating checkout session for user: ${userId}, plan: ${plan}`);

            // 1. Get user and their organization
            const user = await this.prisma.user.findUnique({
                where: { id: userId },
                include: { ownedOrganizations: true },
            });

            if (!user) throw new BadRequestException('User not found');

            let organizationId: string;

            // 2. Lazy create organization if none exists
            if (user.ownedOrganizations.length === 0) {
                this.logger.log(`User ${user.email} has no organization. Creating one...`);
                const orgName = `${user.name || user.email}'s Org`;
                const slug = orgName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.random().toString(36).substring(7);

                const newOrg = await this.prisma.organization.create({
                    data: {
                        name: orgName,
                        slug: slug,
                        ownerId: userId,
                    }
                });

                // Add user as member too
                await this.prisma.organizationMember.create({
                    data: {
                        userId,
                        organizationId: newOrg.id,
                        role: 'OWNER'
                    }
                });
                organizationId = newOrg.id;
            } else {
                organizationId = user.ownedOrganizations[0].id;
            }

            // 3. Define Plan Details
            let priceData;
            let subscriptionData: any = {};

            if (plan === 'medium') {
                priceData = {
                    currency: 'azn',
                    product_data: {
                        name: 'TitanAuth Orta Plan',
                        description: '10,000 Users, 10 Projects, MFA'
                    },
                    unit_amount: 500, // 5.00 AZN
                    recurring: { interval: 'month' },
                };
                subscriptionData = {
                    trial_period_days: 30, // 1 month trial
                };
            } else if (plan === 'ultra') {
                priceData = {
                    currency: 'azn',
                    product_data: {
                        name: 'TitanAuth Ultra Plan',
                        description: 'Unlimited Users & Projects, Custom Domain'
                    },
                    unit_amount: 1500, // 15.00 AZN
                    recurring: { interval: 'month' },
                };
            } else {
                throw new BadRequestException('Invalid plan selected');
            }

            // 4. Create Stripe Session
            const corsOrigins = this.configService.get('CORS_ORIGINS');
            const origin = corsOrigins ? corsOrigins.split(',')[0] : 'http://localhost:3000';

            this.logger.log(`Using origin for success/cancel URLs: ${origin}`);

            const session = await this.stripe.checkout.sessions.create({
                mode: 'subscription',
                payment_method_types: ['card'],
                line_items: [{
                    price_data: priceData,
                    quantity: 1,
                }],
                subscription_data: Object.keys(subscriptionData).length > 0 ? subscriptionData : undefined,
                client_reference_id: organizationId,
                customer_email: user.email,
                success_url: `${origin}/?payment=success`,
                cancel_url: `${origin}/?payment=cancelled`,
            });

            return { url: session.url };
        } catch (error) {
            this.logger.error(`Error creating checkout session: ${error.message}`, error.stack);
            throw error;
        }
    }

    async handleWebhook(signature: string, payload: Buffer) {
        const secret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
        if (!secret) {
            this.logger.warn('STRIPE_WEBHOOK_SECRET is not set, skipping signature verification');
        }

        let event: Stripe.Event;

        try {
            if (secret) {
                event = this.stripe.webhooks.constructEvent(payload, signature, secret);
            } else {
                event = JSON.parse(payload.toString()) as Stripe.Event;
            }
        } catch (err) {
            this.logger.error(`Webhook Error: ${err.message}`);
            throw new BadRequestException(`Webhook Error: ${err.message}`);
        }

        if (event.type === 'checkout.session.completed') {
            const session = event.data.object as Stripe.Checkout.Session;
            await this.handleCheckoutDefined(session);
        } else if (event.type === 'invoice.payment_succeeded') {
            // Handle recurring payments if needed
        }

        return { received: true };
    }

    private async handleCheckoutDefined(session: Stripe.Checkout.Session) {
        const organizationId = session.client_reference_id;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;

        if (!organizationId || !subscriptionId) return;

        // Retrieve subscription details
        const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as any;

        // Find plan from amount (approximate logic for demo)
        // In real app, check price ID or metadata.
        const amount = session.amount_total; // This might be 0 for trials!
        // Better: store plan in metadata during checkout creation
        let plan = 'basic';
        // We can infer from amount or subscription items.
        // For this demo, let's assume if trial_end is set, it's medium, else check amount.
        if (subscription.trial_end) {
            plan = 'medium';
        } else if (subscription.items.data[0].price.unit_amount === 1500) {
            plan = 'ultra';
        } else if (subscription.items.data[0].price.unit_amount === 500) {
            plan = 'medium';
        }

        // Upsert Subscription
        // @ts-ignore
        await this.prisma.subscription.upsert({
            where: { organizationId },
            create: {
                organizationId,
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId,
                plan,
                status: subscription.status,
                trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
                currentPeriodEnd: new Date(subscription.current_period_end * 1000),
            },
            update: {
                stripeCustomerId: customerId,
                stripeSubscriptionId: subscriptionId,
                plan,
                status: subscription.status,
                trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
                currentPeriodEnd: new Date(subscription.current_period_end * 1000),
            }
        });

        // Record Payment (only if amount > 0)
        if (session.amount_total && session.amount_total > 0) {
            // @ts-ignore
            await this.prisma.payment.create({
                data: {
                    organizationId,
                    stripePaymentId: (typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id) || session.id,
                    amount: session.amount_total / 100, // Convert cents to AZN
                    currency: session.currency || 'azn',
                    status: 'succeeded',
                }
            });
        }

        this.logger.log(`Subscription activated for Org: ${organizationId}, Plan: ${plan}`);
    }
}
