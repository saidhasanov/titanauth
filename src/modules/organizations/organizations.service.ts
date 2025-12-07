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
    CreateOrganizationDto,
    UpdateOrganizationDto,
    InviteMemberDto,
    UpdateMemberRoleDto,
    OrganizationResponse,
    OrganizationMemberResponse,
} from './dto';
import { createPaginatedResult, PaginatedResult } from '../../common/dtos';

interface RequestMetadata {
    ipAddress?: string;
    userAgent?: string;
}

@Injectable()
export class OrganizationsService {
    private readonly logger = new Logger(OrganizationsService.name);

    constructor(private prisma: PrismaService) { }

    async create(
        userId: string,
        dto: CreateOrganizationDto,
        metadata: RequestMetadata,
    ): Promise<OrganizationResponse> {
        // Generate slug if not provided
        const slug = dto.slug || this.generateSlug(dto.name);

        // Check if slug is taken
        const existing = await this.prisma.organization.findUnique({
            where: { slug },
        });

        if (existing) {
            throw new ConflictException('Organization slug already exists');
        }

        const organization = await this.prisma.$transaction(async (tx) => {
            // Create organization
            const org = await tx.organization.create({
                data: {
                    name: dto.name,
                    slug,
                    ownerId: userId,
                },
            });

            // Add owner as member
            await tx.organizationMember.create({
                data: {
                    userId,
                    organizationId: org.id,
                    role: OrganizationRole.OWNER,
                },
            });

            return org;
        });

        await this.createAuditLog({
            userId,
            organizationId: organization.id,
            action: AuditAction.ORGANIZATION_CREATED,
            metadata: { name: organization.name },
            ...metadata,
        });

        return this.formatOrganizationResponse(organization);
    }

    async findAll(
        userId: string,
        page: number = 1,
        limit: number = 20,
    ): Promise<PaginatedResult<OrganizationResponse>> {
        const skip = (page - 1) * limit;

        const [organizations, total] = await Promise.all([
            this.prisma.organization.findMany({
                where: {
                    members: {
                        some: { userId },
                    },
                },
                include: {
                    _count: { select: { members: true } },
                },
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.organization.count({
                where: {
                    members: { some: { userId } },
                },
            }),
        ]);

        const data = organizations.map((org) => ({
            ...this.formatOrganizationResponse(org),
            memberCount: org._count.members,
        }));

        return createPaginatedResult(data, total, page, limit);
    }

    async findOne(userId: string, organizationId: string): Promise<OrganizationResponse> {
        const organization = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            include: {
                _count: { select: { members: true } },
                members: { where: { userId } },
            },
        });

        if (!organization || organization.members.length === 0) {
            throw new NotFoundException('Organization not found');
        }

        return {
            ...this.formatOrganizationResponse(organization),
            memberCount: organization._count.members,
        };
    }

    async update(
        userId: string,
        organizationId: string,
        dto: UpdateOrganizationDto,
        metadata: RequestMetadata,
    ): Promise<OrganizationResponse> {
        await this.checkMemberRole(userId, organizationId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        const organization = await this.prisma.organization.update({
            where: { id: organizationId },
            data: dto,
        });

        await this.createAuditLog({
            userId,
            organizationId,
            action: AuditAction.ORGANIZATION_UPDATED,
            metadata: { changes: dto },
            ...metadata,
        });

        return this.formatOrganizationResponse(organization);
    }

    async delete(
        userId: string,
        organizationId: string,
        metadata: RequestMetadata,
    ): Promise<void> {
        await this.checkMemberRole(userId, organizationId, [OrganizationRole.OWNER]);

        await this.prisma.organization.delete({
            where: { id: organizationId },
        });

        await this.createAuditLog({
            userId,
            organizationId,
            action: AuditAction.ORGANIZATION_DELETED,
            ...metadata,
        });
    }

    // ============================================
    // MEMBER MANAGEMENT
    // ============================================

    async getMembers(
        userId: string,
        organizationId: string,
        page: number = 1,
        limit: number = 20,
    ): Promise<PaginatedResult<OrganizationMemberResponse>> {
        await this.checkMemberRole(userId, organizationId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
            OrganizationRole.MEMBER,
        ]);

        const skip = (page - 1) * limit;

        const [members, total] = await Promise.all([
            this.prisma.organizationMember.findMany({
                where: { organizationId },
                include: { user: true },
                skip,
                take: limit,
                orderBy: { createdAt: 'asc' },
            }),
            this.prisma.organizationMember.count({
                where: { organizationId },
            }),
        ]);

        const data = members.map((member) => ({
            id: member.id,
            userId: member.userId,
            email: member.user.email,
            name: member.user.name,
            role: member.role,
            createdAt: member.createdAt,
        }));

        return createPaginatedResult(data, total, page, limit);
    }

    async inviteMember(
        userId: string,
        organizationId: string,
        dto: InviteMemberDto,
        metadata: RequestMetadata,
    ): Promise<OrganizationMemberResponse> {
        await this.checkMemberRole(userId, organizationId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        // Find user by email
        const invitedUser = await this.prisma.user.findUnique({
            where: { email: dto.email.toLowerCase() },
        });

        if (!invitedUser) {
            throw new NotFoundException('User not found');
        }

        // Check if already a member
        const existingMember = await this.prisma.organizationMember.findUnique({
            where: {
                userId_organizationId: {
                    userId: invitedUser.id,
                    organizationId,
                },
            },
        });

        if (existingMember) {
            throw new ConflictException('User is already a member');
        }

        const member = await this.prisma.organizationMember.create({
            data: {
                userId: invitedUser.id,
                organizationId,
                role: dto.role || OrganizationRole.MEMBER,
            },
            include: { user: true },
        });

        await this.createAuditLog({
            userId,
            organizationId,
            action: AuditAction.MEMBER_INVITED,
            metadata: { invitedUserId: invitedUser.id, role: dto.role },
            ...metadata,
        });

        return {
            id: member.id,
            userId: member.userId,
            email: member.user.email,
            name: member.user.name,
            role: member.role,
            createdAt: member.createdAt,
        };
    }

    async updateMemberRole(
        userId: string,
        organizationId: string,
        memberId: string,
        dto: UpdateMemberRoleDto,
        metadata: RequestMetadata,
    ): Promise<OrganizationMemberResponse> {
        await this.checkMemberRole(userId, organizationId, [OrganizationRole.OWNER]);

        const member = await this.prisma.organizationMember.findUnique({
            where: { id: memberId },
            include: { user: true },
        });

        if (!member || member.organizationId !== organizationId) {
            throw new NotFoundException('Member not found');
        }

        // Cannot change owner's role
        if (member.role === OrganizationRole.OWNER) {
            throw new ForbiddenException('Cannot change owner role');
        }

        const updatedMember = await this.prisma.organizationMember.update({
            where: { id: memberId },
            data: { role: dto.role },
            include: { user: true },
        });

        await this.createAuditLog({
            userId,
            organizationId,
            action: AuditAction.MEMBER_ROLE_CHANGED,
            metadata: { memberId, oldRole: member.role, newRole: dto.role },
            ...metadata,
        });

        return {
            id: updatedMember.id,
            userId: updatedMember.userId,
            email: updatedMember.user.email,
            name: updatedMember.user.name,
            role: updatedMember.role,
            createdAt: updatedMember.createdAt,
        };
    }

    async removeMember(
        userId: string,
        organizationId: string,
        memberId: string,
        metadata: RequestMetadata,
    ): Promise<void> {
        await this.checkMemberRole(userId, organizationId, [
            OrganizationRole.OWNER,
            OrganizationRole.ADMIN,
        ]);

        const member = await this.prisma.organizationMember.findUnique({
            where: { id: memberId },
        });

        if (!member || member.organizationId !== organizationId) {
            throw new NotFoundException('Member not found');
        }

        if (member.role === OrganizationRole.OWNER) {
            throw new ForbiddenException('Cannot remove organization owner');
        }

        await this.prisma.organizationMember.delete({
            where: { id: memberId },
        });

        await this.createAuditLog({
            userId,
            organizationId,
            action: AuditAction.MEMBER_REMOVED,
            metadata: { removedUserId: member.userId },
            ...metadata,
        });
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private async checkMemberRole(
        userId: string,
        organizationId: string,
        allowedRoles: OrganizationRole[],
    ): Promise<void> {
        const member = await this.prisma.organizationMember.findUnique({
            where: {
                userId_organizationId: { userId, organizationId },
            },
        });

        if (!member) {
            throw new NotFoundException('Organization not found');
        }

        if (!allowedRoles.includes(member.role)) {
            throw new ForbiddenException('Insufficient permissions');
        }
    }

    private generateSlug(name: string): string {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    }

    private formatOrganizationResponse(org: any): OrganizationResponse {
        return {
            id: org.id,
            name: org.name,
            slug: org.slug,
            ownerId: org.ownerId,
            createdAt: org.createdAt,
        };
    }

    private async createAuditLog(data: {
        userId?: string;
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
