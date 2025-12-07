import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { OrganizationRole, AuditAction, AuditSeverity } from '@prisma/client';
import { CreateApiKeyDto, ApiKeyResponse, ApiKeyCreatedResponse } from './dto';
import { createPaginatedResult, PaginatedResult } from '../../common/dtos';

interface RequestMetadata {
    ipAddress?: string;
    userAgent?: string;
}

@Injectable()
export class ApiKeysService {
    private readonly logger = new Logger(ApiKeysService.name);

    constructor(private prisma: PrismaService) { }

    async create(
        userId: string,
        projectId: string,
        dto: CreateApiKeyDto,
        metadata: RequestMetadata,
    ): Promise<ApiKeyCreatedResponse> {
        // Verify user has access to project
        const project = await this.findProjectWithAccess(userId, projectId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        // Generate API key
        const rawKey = this.generateApiKey();
        const keyHash = this.hashKey(rawKey);
        const keyPrefix = rawKey.substring(0, 12); // e.g., "pk_live_xxxx"

        // Calculate expiration
        const expiresAt = dto.expiresInDays
            ? new Date(Date.now() + dto.expiresInDays * 24 * 60 * 60 * 1000)
            : null;

        const apiKey = await this.prisma.apiKey.create({
            data: {
                projectId,
                name: dto.name,
                keyHash,
                keyPrefix,
                permissions: dto.permissions || ['read', 'write'],
                rateLimit: dto.rateLimit || 1000,
                expiresAt,
            },
        });

        await this.createAuditLog({
            userId,
            projectId,
            organizationId: project.organizationId,
            action: AuditAction.API_KEY_CREATED,
            metadata: { apiKeyId: apiKey.id, name: apiKey.name },
            ...metadata,
        });

        return {
            ...this.formatApiKeyResponse(apiKey),
            key: rawKey, // Only returned once!
        };
    }

    async findAll(
        userId: string,
        projectId: string,
        page: number = 1,
        limit: number = 20,
    ): Promise<PaginatedResult<ApiKeyResponse>> {
        await this.findProjectWithAccess(userId, projectId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
            OrganizationRole.MEMBER,
        ]);

        const skip = (page - 1) * limit;

        const [apiKeys, total] = await Promise.all([
            this.prisma.apiKey.findMany({
                where: { projectId },
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.apiKey.count({ where: { projectId } }),
        ]);

        const data = apiKeys.map((k) => this.formatApiKeyResponse(k));
        return createPaginatedResult(data, total, page, limit);
    }

    async revoke(
        userId: string,
        apiKeyId: string,
        metadata: RequestMetadata,
    ): Promise<void> {
        const apiKey = await this.prisma.apiKey.findUnique({
            where: { id: apiKeyId },
            include: {
                project: {
                    include: {
                        organization: {
                            include: {
                                members: { where: { userId } },
                            },
                        },
                    },
                },
            },
        });

        if (!apiKey) {
            throw new NotFoundException('API key not found');
        }

        const member = apiKey.project.organization.members[0];
        const allowedRoles: OrganizationRole[] = [OrganizationRole.OWNER, OrganizationRole.ADMIN];
        if (!member || !allowedRoles.includes(member.role)) {
            throw new ForbiddenException('Insufficient permissions');
        }

        await this.prisma.apiKey.update({
            where: { id: apiKeyId },
            data: { isActive: false },
        });

        await this.createAuditLog({
            userId,
            projectId: apiKey.projectId,
            organizationId: apiKey.project.organizationId,
            action: AuditAction.API_KEY_REVOKED,
            metadata: { apiKeyId, name: apiKey.name },
            ...metadata,
        });
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private generateApiKey(): string {
        const prefix = 'pk_live_';
        const randomPart = crypto.randomBytes(24).toString('base64url');
        return `${prefix}${randomPart}`;
    }

    private hashKey(key: string): string {
        return crypto.createHash('sha256').update(key).digest('hex');
    }

    private async findProjectWithAccess(
        userId: string,
        projectId: string,
        allowedRoles: OrganizationRole[],
    ) {
        const project = await this.prisma.project.findUnique({
            where: { id: projectId },
            include: {
                organization: {
                    include: {
                        members: { where: { userId } },
                    },
                },
            },
        });

        if (!project) {
            throw new NotFoundException('Project not found');
        }

        const member = project.organization.members[0];
        if (!member || !allowedRoles.includes(member.role)) {
            throw new ForbiddenException('Insufficient permissions');
        }

        return project;
    }

    private formatApiKeyResponse(apiKey: any): ApiKeyResponse {
        return {
            id: apiKey.id,
            projectId: apiKey.projectId,
            name: apiKey.name,
            keyPrefix: apiKey.keyPrefix,
            permissions: apiKey.permissions,
            rateLimit: apiKey.rateLimit,
            isActive: apiKey.isActive,
            lastUsedAt: apiKey.lastUsedAt,
            expiresAt: apiKey.expiresAt,
            createdAt: apiKey.createdAt,
        };
    }

    private async createAuditLog(data: {
        userId?: string;
        projectId?: string;
        organizationId?: string;
        action: AuditAction;
        metadata?: any;
        ipAddress?: string;
        userAgent?: string;
    }): Promise<void> {
        try {
            await this.prisma.auditLog.create({
                data: {
                    userId: data.userId,
                    projectId: data.projectId,
                    organizationId: data.organizationId,
                    action: data.action,
                    severity: AuditSeverity.INFO,
                    metadata: data.metadata,
                    ipAddress: data.ipAddress,
                    userAgent: data.userAgent,
                },
            });
        } catch (error) {
            this.logger.error('Failed to create audit log', error);
        }
    }
}
