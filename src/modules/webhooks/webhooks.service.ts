import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
    CreateWebhookDto,
    UpdateWebhookDto,
    WebhookResponse,
    WebhookPayload,
    WebhookEvent,
} from './dto';
import { AuditAction, AuditSeverity } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class WebhooksService {
    private readonly logger = new Logger(WebhooksService.name);
    private readonly maxRetries = 3;
    private readonly retryDelays = [1000, 5000, 30000]; // 1s, 5s, 30s

    constructor(
        private prisma: PrismaService,
        private redisService: RedisService,
        private configService: ConfigService,
    ) { }

    // ============================================
    // CRUD OPERATIONS
    // ============================================

    async create(projectId: string, dto: CreateWebhookDto): Promise<WebhookResponse> {
        // Generate secret if not provided
        const secret = dto.secret || `whsec_${crypto.randomBytes(24).toString('base64url')}`;

        const webhook = await this.prisma.webhook.create({
            data: {
                projectId,
                name: dto.name,
                url: dto.url,
                events: dto.events,
                secret,
                isActive: dto.isActive ?? true,
            },
        });

        return this.formatWebhookResponse(webhook);
    }

    async findAll(projectId: string): Promise<WebhookResponse[]> {
        const webhooks = await this.prisma.webhook.findMany({
            where: { projectId },
            orderBy: { createdAt: 'desc' },
        });

        return webhooks.map((w) => this.formatWebhookResponse(w));
    }

    async findOne(id: string): Promise<WebhookResponse> {
        const webhook = await this.prisma.webhook.findUnique({
            where: { id },
        });

        if (!webhook) {
            throw new NotFoundException('Webhook not found');
        }

        return this.formatWebhookResponse(webhook);
    }

    async update(id: string, dto: UpdateWebhookDto): Promise<WebhookResponse> {
        const webhook = await this.prisma.webhook.update({
            where: { id },
            data: dto,
        });

        return this.formatWebhookResponse(webhook);
    }

    async delete(id: string): Promise<void> {
        await this.prisma.webhook.delete({
            where: { id },
        });
    }

    // ============================================
    // TRIGGER WEBHOOKS
    // ============================================

    async triggerEvent(
        event: WebhookEvent | string,
        data: Record<string, any>,
        options?: {
            projectId?: string;
            userId?: string;
            organizationId?: string;
        },
    ): Promise<void> {
        // Find all webhooks subscribed to this event
        const whereClause: any = {
            isActive: true,
            events: { has: event },
        };

        if (options?.projectId) {
            whereClause.projectId = options.projectId;
        }

        const webhooks = await this.prisma.webhook.findMany({
            where: whereClause,
        });

        if (webhooks.length === 0) {
            return;
        }

        // Create payload
        const payload: WebhookPayload = {
            id: uuidv4(),
            event,
            timestamp: new Date().toISOString(),
            data,
            projectId: options?.projectId,
            userId: options?.userId,
        };

        // Trigger each webhook asynchronously
        for (const webhook of webhooks) {
            this.deliverWebhook(webhook, payload).catch((error) => {
                this.logger.error(`Webhook delivery failed for ${webhook.id}`, error);
            });
        }
    }

    private async deliverWebhook(
        webhook: any,
        payload: WebhookPayload,
        attempt: number = 0,
    ): Promise<void> {
        try {
            // Create signature
            const signature = this.createSignature(payload, webhook.secret);

            // Send webhook
            const response = await fetch(webhook.url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Webhook-ID': payload.id,
                    'X-Webhook-Event': payload.event,
                    'X-Webhook-Timestamp': payload.timestamp,
                    'X-Webhook-Signature': signature,
                },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(10000), // 10 second timeout
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            // Update success count
            await this.prisma.webhook.update({
                where: { id: webhook.id },
                data: {
                    lastTriggeredAt: new Date(),
                    successCount: { increment: 1 },
                },
            });

            this.logger.debug(`Webhook delivered: ${webhook.url} - ${payload.event}`);
        } catch (error) {
            this.logger.warn(`Webhook delivery attempt ${attempt + 1} failed for ${webhook.id}`);

            // Retry with exponential backoff
            if (attempt < this.maxRetries) {
                await this.sleep(this.retryDelays[attempt]);
                return this.deliverWebhook(webhook, payload, attempt + 1);
            }

            // Max retries reached - log failure
            await this.prisma.webhook.update({
                where: { id: webhook.id },
                data: {
                    failureCount: { increment: 1 },
                },
            });

            // Store failed webhook for manual retry
            await this.storeFailedWebhook(webhook, payload, error);
        }
    }

    private createSignature(payload: WebhookPayload, secret: string): string {
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(JSON.stringify(payload));
        return `sha256=${hmac.digest('hex')}`;
    }

    private async storeFailedWebhook(
        webhook: any,
        payload: WebhookPayload,
        error: any,
    ): Promise<void> {
        // Store in Redis for later retry or manual investigation
        const failedKey = `webhook:failed:${webhook.id}:${payload.id}`;
        await this.redisService.set(
            failedKey,
            {
                webhookId: webhook.id,
                payload,
                error: error.message,
                failedAt: new Date().toISOString(),
            },
            86400 * 7, // Keep for 7 days
        );
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    /**
     * Verify incoming webhook signature (for receiving webhooks)
     */
    verifySignature(payload: string, signature: string, secret: string): boolean {
        const expectedSignature = `sha256=${crypto
            .createHmac('sha256', secret)
            .update(payload)
            .digest('hex')}`;

        return crypto.timingSafeEqual(
            Buffer.from(signature),
            Buffer.from(expectedSignature),
        );
    }

    private formatWebhookResponse(webhook: any): WebhookResponse {
        return {
            id: webhook.id,
            projectId: webhook.projectId,
            name: webhook.name,
            url: webhook.url,
            events: webhook.events,
            isActive: webhook.isActive,
            createdAt: webhook.createdAt,
            lastTriggeredAt: webhook.lastTriggeredAt,
            successCount: webhook.successCount || 0,
            failureCount: webhook.failureCount || 0,
        };
    }
}
