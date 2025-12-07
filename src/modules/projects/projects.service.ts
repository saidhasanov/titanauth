import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    ConflictException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OrganizationRole, AuditAction, AuditSeverity } from '@prisma/client';
import {
    CreateProjectDto,
    UpdateProjectDto,
    ProjectResponse,
} from './dto';
import { createPaginatedResult, PaginatedResult } from '../../common/dtos';

interface RequestMetadata {
    ipAddress?: string;
    userAgent?: string;
}

@Injectable()
export class ProjectsService {
    private readonly logger = new Logger(ProjectsService.name);

    constructor(private prisma: PrismaService) { }

    async create(
        userId: string,
        dto: CreateProjectDto,
        metadata: RequestMetadata,
    ): Promise<ProjectResponse> {
        // Check user has access to organization
        await this.checkOrganizationAccess(userId, dto.organizationId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        // Generate slug if not provided
        const slug = dto.slug || this.generateSlug(dto.name);

        // Check if slug is taken within organization
        const existing = await this.prisma.project.findUnique({
            where: {
                organizationId_slug: {
                    organizationId: dto.organizationId,
                    slug,
                },
            },
        });

        if (existing) {
            throw new ConflictException('Project slug already exists in this organization');
        }

        const project = await this.prisma.project.create({
            data: {
                organizationId: dto.organizationId,
                name: dto.name,
                slug,
                description: dto.description,
                allowedOrigins: dto.allowedOrigins || [],
            },
        });

        await this.createAuditLog({
            userId,
            projectId: project.id,
            organizationId: dto.organizationId,
            action: AuditAction.PROJECT_CREATED,
            metadata: { name: project.name },
            ...metadata,
        });

        return this.formatProjectResponse(project);
    }

    async findAll(
        userId: string,
        organizationId?: string,
        page: number = 1,
        limit: number = 20,
    ): Promise<PaginatedResult<ProjectResponse>> {
        const skip = (page - 1) * limit;

        // Get user's organizations
        const memberships = await this.prisma.organizationMember.findMany({
            where: { userId },
            select: { organizationId: true },
        });

        const allowedOrgIds = memberships.map((m) => m.organizationId);

        const whereClause = organizationId
            ? { organizationId, organization: { id: { in: allowedOrgIds } } }
            : { organizationId: { in: allowedOrgIds } };

        const [projects, total] = await Promise.all([
            this.prisma.project.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.project.count({ where: whereClause }),
        ]);

        const data = projects.map((p) => this.formatProjectResponse(p));
        return createPaginatedResult(data, total, page, limit);
    }

    async findOne(userId: string, projectId: string): Promise<ProjectResponse> {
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

        if (!project || project.organization.members.length === 0) {
            throw new NotFoundException('Project not found');
        }

        return this.formatProjectResponse(project);
    }

    async update(
        userId: string,
        projectId: string,
        dto: UpdateProjectDto,
        metadata: RequestMetadata,
    ): Promise<ProjectResponse> {
        const project = await this.findProjectWithAccess(userId, projectId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        const updatedProject = await this.prisma.project.update({
            where: { id: projectId },
            data: dto,
        });

        await this.createAuditLog({
            userId,
            projectId,
            organizationId: project.organizationId,
            action: AuditAction.PROJECT_UPDATED,
            metadata: { changes: dto },
            ...metadata,
        });

        return this.formatProjectResponse(updatedProject);
    }

    async delete(
        userId: string,
        projectId: string,
        metadata: RequestMetadata,
    ): Promise<void> {
        const project = await this.findProjectWithAccess(userId, projectId, [
            OrganizationRole.OWNER,
        ]);

        await this.prisma.project.delete({
            where: { id: projectId },
        });

        await this.createAuditLog({
            userId,
            projectId,
            organizationId: project.organizationId,
            action: AuditAction.PROJECT_DELETED,
            ...metadata,
        });
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private async checkOrganizationAccess(
        userId: string,
        organizationId: string,
        allowedRoles: OrganizationRole[],
    ): Promise<void> {
        const member = await this.prisma.organizationMember.findUnique({
            where: {
                userId_organizationId: { userId, organizationId },
            },
        });

        if (!member || !allowedRoles.includes(member.role)) {
            throw new ForbiddenException('Insufficient permissions');
        }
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

    private generateSlug(name: string): string {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    }

    private formatProjectResponse(project: any): ProjectResponse {
        return {
            id: project.id,
            organizationId: project.organizationId,
            name: project.name,
            slug: project.slug,
            description: project.description,
            allowedOrigins: project.allowedOrigins,
            passwordPolicy: project.passwordPolicy as Record<string, any>,
            sessionConfig: project.sessionConfig as Record<string, any>,
            mfaRequired: project.mfaRequired,
            isActive: project.isActive,
            createdAt: project.createdAt,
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
