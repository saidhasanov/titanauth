import {
    Injectable,
    CanActivate,
    ExecutionContext,
    UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
    constructor(private prisma: PrismaService) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<Request>();
        const apiKey = this.extractApiKey(request);

        if (!apiKey) {
            throw new UnauthorizedException('API key is required');
        }

        // Hash the API key for lookup
        const keyHash = this.hashApiKey(apiKey);

        // Find the API key in database
        const apiKeyRecord = await this.prisma.apiKey.findUnique({
            where: { keyHash },
            include: {
                project: true,
            },
        });

        if (!apiKeyRecord) {
            throw new UnauthorizedException('Invalid API key');
        }

        if (!apiKeyRecord.isActive) {
            throw new UnauthorizedException('API key is inactive');
        }

        if (apiKeyRecord.expiresAt && apiKeyRecord.expiresAt < new Date()) {
            throw new UnauthorizedException('API key has expired');
        }

        if (!apiKeyRecord.project.isActive) {
            throw new UnauthorizedException('Project is inactive');
        }

        // Update last used timestamp (async, don't wait)
        this.prisma.apiKey.update({
            where: { id: apiKeyRecord.id },
            data: { lastUsedAt: new Date() },
        }).catch(() => {
            // Ignore errors for last used update
        });

        // Attach project info to request
        request['apiKey'] = apiKeyRecord;
        request['project'] = apiKeyRecord.project;

        return true;
    }

    private extractApiKey(request: Request): string | null {
        // Check x-api-key header
        const headerKey = request.headers['x-api-key'] as string;
        if (headerKey) {
            return headerKey;
        }

        // Check Authorization header with Bearer scheme
        const authHeader = request.headers.authorization;
        if (authHeader?.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            // Check if it's an API key (starts with pk_ or sk_)
            if (token.startsWith('pk_') || token.startsWith('sk_')) {
                return token;
            }
        }

        // Check query parameter
        const queryKey = request.query['api_key'] as string;
        if (queryKey) {
            return queryKey;
        }

        return null;
    }

    private hashApiKey(key: string): string {
        return crypto.createHash('sha256').update(key).digest('hex');
    }
}
