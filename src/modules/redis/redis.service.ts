import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);
    private client: Redis | null = null;
    private connected = false;

    constructor(private configService: ConfigService) { }

    async onModuleInit() {
        const redisEnabled = this.configService.get<string>('REDIS_ENABLED') !== 'false';

        if (!redisEnabled) {
            this.logger.warn('Redis is disabled via REDIS_ENABLED=false, running without cache');
            return;
        }

        const host = this.configService.get<string>('REDIS_HOST') || 'localhost';
        const port = this.configService.get<number>('REDIS_PORT') || 6379;
        const password = this.configService.get<string>('REDIS_PASSWORD');
        const db = this.configService.get<number>('REDIS_DB') || 0;

        try {
            this.client = new Redis({
                host,
                port,
                password: password || undefined,
                db,
                maxRetriesPerRequest: 1,
                retryStrategy: (times) => {
                    if (times > 3) {
                        this.logger.warn('Redis connection failed after 3 retries, running without cache');
                        return null; // Stop retrying
                    }
                    return Math.min(times * 100, 1000);
                },
                enableOfflineQueue: false,
            });

            this.client.on('connect', () => {
                this.connected = true;
                this.logger.log(`Connected to Redis at ${host}:${port}`);
            });

            this.client.on('error', () => {
                this.connected = false;
            });

            this.client.on('close', () => {
                this.connected = false;
            });
        } catch (error) {
            this.logger.warn('Redis initialization failed, running without cache');
            this.client = null;
        }
    }

    async onModuleDestroy() {
        if (this.client) {
            await this.client.quit();
            this.logger.log('Redis connection closed');
        }
    }

    // Helper to check if Redis is available
    private isAvailable(): boolean {
        return this.client !== null && this.connected;
    }

    // ============================================
    // BASIC OPERATIONS
    // ============================================

    async get<T>(key: string): Promise<T | null> {
        if (!this.isAvailable()) return null;
        try {
            const value = await this.client!.get(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            return null;
        }
    }

    async set(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
        if (!this.isAvailable()) return false;
        try {
            const stringValue = JSON.stringify(value);
            if (ttlSeconds) {
                await this.client!.setex(key, ttlSeconds, stringValue);
            } else {
                await this.client!.set(key, stringValue);
            }
            return true;
        } catch (error) {
            return false;
        }
    }

    async del(key: string): Promise<boolean> {
        if (!this.isAvailable()) return false;
        try {
            await this.client!.del(key);
            return true;
        } catch (error) {
            return false;
        }
    }

    async exists(key: string): Promise<boolean> {
        if (!this.isAvailable()) return false;
        try {
            const result = await this.client!.exists(key);
            return result === 1;
        } catch (error) {
            return false;
        }
    }

    // ============================================
    // TOKEN BLACKLIST
    // ============================================

    async blacklistToken(jti: string, expiresAt: Date): Promise<void> {
        const ttl = Math.ceil((expiresAt.getTime() - Date.now()) / 1000);
        if (ttl > 0) {
            await this.set(`blacklist:token:${jti}`, true, ttl);
        }
    }

    async isTokenBlacklisted(jti: string): Promise<boolean> {
        return this.exists(`blacklist:token:${jti}`);
    }

    // ============================================
    // SESSION CACHE
    // ============================================

    async cacheSession(sessionId: string, data: any, ttlSeconds: number = 3600): Promise<void> {
        await this.set(`session:${sessionId}`, data, ttlSeconds);
    }

    async getCachedSession(sessionId: string): Promise<any | null> {
        return this.get(`session:${sessionId}`);
    }

    async invalidateSession(sessionId: string): Promise<void> {
        await this.del(`session:${sessionId}`);
    }

    async invalidateUserSessions(userId: string): Promise<void> {
        if (!this.isAvailable()) return;
        try {
            const pattern = `session:user:${userId}:*`;
            const keys = await this.client!.keys(pattern);
            if (keys.length > 0) {
                await this.client!.del(...keys);
            }
        } catch (error) {
            // Silently fail
        }
    }

    // ============================================
    // RATE LIMITING
    // ============================================

    async incrementRateLimit(key: string, windowSeconds: number): Promise<number> {
        if (!this.isAvailable()) return 0;
        try {
            const result = await this.client!.incr(`ratelimit:${key}`);
            if (result === 1) {
                await this.client!.expire(`ratelimit:${key}`, windowSeconds);
            }
            return result;
        } catch (error) {
            return 0;
        }
    }

    async getRateLimitCount(key: string): Promise<number> {
        if (!this.isAvailable()) return 0;
        try {
            const count = await this.client!.get(`ratelimit:${key}`);
            return count ? parseInt(count, 10) : 0;
        } catch (error) {
            return 0;
        }
    }

    async resetRateLimit(key: string): Promise<void> {
        await this.del(`ratelimit:${key}`);
    }

    // ============================================
    // MFA PENDING TOKENS
    // ============================================

    async storeMfaPendingToken(
        token: string,
        userId: string,
        ttlSeconds: number = 300, // 5 minutes
    ): Promise<void> {
        await this.set(`mfa:pending:${token}`, { userId, createdAt: Date.now() }, ttlSeconds);
    }

    async getMfaPendingToken(token: string): Promise<{ userId: string; createdAt: number } | null> {
        return this.get(`mfa:pending:${token}`);
    }

    async deleteMfaPendingToken(token: string): Promise<void> {
        await this.del(`mfa:pending:${token}`);
    }

    // ============================================
    // USER CACHE
    // ============================================

    async cacheUser(userId: string, userData: any, ttlSeconds: number = 300): Promise<void> {
        await this.set(`user:${userId}`, userData, ttlSeconds);
    }

    async getCachedUser(userId: string): Promise<any | null> {
        return this.get(`user:${userId}`);
    }

    async invalidateUserCache(userId: string): Promise<void> {
        await this.del(`user:${userId}`);
    }

    // ============================================
    // PASSWORD RESET TOKENS
    // ============================================

    async storePasswordResetToken(
        token: string,
        userId: string,
        ttlSeconds: number = 3600, // 1 hour
    ): Promise<void> {
        await this.set(`password_reset:${token}`, { userId, createdAt: Date.now() }, ttlSeconds);
    }

    async getPasswordResetToken(token: string): Promise<{ userId: string; createdAt: number } | null> {
        return this.get(`password_reset:${token}`);
    }

    async deletePasswordResetToken(token: string): Promise<void> {
        await this.del(`password_reset:${token}`);
    }

    // ============================================
    // EMAIL VERIFICATION TOKENS
    // ============================================

    async storeEmailVerificationToken(
        token: string,
        userId: string,
        ttlSeconds: number = 86400, // 24 hours
    ): Promise<void> {
        await this.set(`email_verify:${token}`, { userId, createdAt: Date.now() }, ttlSeconds);
    }

    async getEmailVerificationToken(token: string): Promise<{ userId: string; createdAt: number } | null> {
        return this.get(`email_verify:${token}`);
    }

    async deleteEmailVerificationToken(token: string): Promise<void> {
        await this.del(`email_verify:${token}`);
    }

    // ============================================
    // HEALTH CHECK
    // ============================================

    async ping(): Promise<boolean> {
        if (!this.isAvailable()) return false;
        try {
            const result = await this.client!.ping();
            return result === 'PONG';
        } catch (error) {
            return false;
        }
    }

    isRedisConnected(): boolean {
        return this.connected && this.client?.status === 'ready';
    }
}
