import {
    Controller,
    Get,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
    ApiQuery,
} from '@nestjs/swagger';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../../common/guards';
import { PaginationDto, PaginatedResult } from '../../common/dtos';
import { AuditAction, AuditSeverity } from '@prisma/client';

@ApiTags('Audit Logs')
@Controller('audit-logs')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AuditLogsController {
    constructor(private readonly auditLogsService: AuditLogsService) { }

    @Get()
    @ApiOperation({ summary: 'Query audit logs (admin only)' })
    @ApiQuery({ name: 'userId', required: false })
    @ApiQuery({ name: 'projectId', required: false })
    @ApiQuery({ name: 'organizationId', required: false })
    @ApiQuery({ name: 'action', required: false, enum: AuditAction })
    @ApiQuery({ name: 'severity', required: false, enum: AuditSeverity })
    @ApiQuery({ name: 'startDate', required: false })
    @ApiQuery({ name: 'endDate', required: false })
    @ApiResponse({
        status: 200,
        description: 'Paginated list of audit logs',
    })
    async findAll(
        @Query() pagination: PaginationDto,
        @Query('userId') userId?: string,
        @Query('projectId') projectId?: string,
        @Query('organizationId') organizationId?: string,
        @Query('action') action?: AuditAction,
        @Query('severity') severity?: AuditSeverity,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ): Promise<PaginatedResult<any>> {
        return this.auditLogsService.findAll(
            {
                userId,
                projectId,
                organizationId,
                action,
                severity,
                startDate: startDate ? new Date(startDate) : undefined,
                endDate: endDate ? new Date(endDate) : undefined,
            },
            pagination.page,
            pagination.limit,
        );
    }
}
