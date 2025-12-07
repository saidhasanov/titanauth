import {
    Injectable,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditSeverity } from '@prisma/client';
import { createPaginatedResult, PaginatedResult } from '../../common/dtos';

interface AuditLogFilter {
    userId?: string;
    projectId?: string;
    organizationId?: string;
    action?: AuditAction;
    severity?: AuditSeverity;
    startDate?: Date;
    endDate?: Date;
}

interface AuditLogResponse {
    id: string;
    userId: string | null;
    projectId: string | null;
    organizationId: string | null;
    action: AuditAction;
    severity: AuditSeverity;
    ipAddress: string | null;
    userAgent: string | null;
    metadata: any;
    createdAt: Date;
}

@Injectable()
export class AuditLogsService {
    private readonly logger = new Logger(AuditLogsService.name);

    constructor(private prisma: PrismaService) { }

    async findAll(
        filter: AuditLogFilter,
        page: number = 1,
        limit: number = 50,
    ): Promise<PaginatedResult<AuditLogResponse>> {
        const skip = (page - 1) * limit;

        const whereClause: any = {};

        if (filter.userId) {
            whereClause.userId = filter.userId;
        }
        if (filter.projectId) {
            whereClause.projectId = filter.projectId;
        }
        if (filter.organizationId) {
            whereClause.organizationId = filter.organizationId;
        }
        if (filter.action) {
            whereClause.action = filter.action;
        }
        if (filter.severity) {
            whereClause.severity = filter.severity;
        }
        if (filter.startDate || filter.endDate) {
            whereClause.createdAt = {};
            if (filter.startDate) {
                whereClause.createdAt.gte = filter.startDate;
            }
            if (filter.endDate) {
                whereClause.createdAt.lte = filter.endDate;
            }
        }

        const [logs, total] = await Promise.all([
            this.prisma.auditLog.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.auditLog.count({ where: whereClause }),
        ]);

        const data = logs.map((log) => this.formatAuditLog(log));
        return createPaginatedResult(data, total, page, limit);
    }

    private formatAuditLog(log: any): AuditLogResponse {
        return {
            id: log.id,
            userId: log.userId,
            projectId: log.projectId,
            organizationId: log.organizationId,
            action: log.action,
            severity: log.severity,
            ipAddress: log.ipAddress,
            userAgent: log.userAgent,
            metadata: log.metadata,
            createdAt: log.createdAt,
        };
    }
}
