import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

export interface RequestMetadata {
    ipAddress: string;
    userAgent: string;
    requestId?: string;
}

export const RequestInfo = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext): RequestMetadata => {
        const request = ctx.switchToHttp().getRequest<Request>();

        // Get IP address (handle proxies)
        const ipAddress =
            (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
            request.ip ||
            request.socket?.remoteAddress ||
            'unknown';

        const userAgent = request.headers['user-agent'] || 'unknown';
        const requestId = request.headers['x-request-id'] as string;

        return {
            ipAddress,
            userAgent,
            requestId,
        };
    },
);
