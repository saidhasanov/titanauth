import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    HttpCode,
    HttpStatus,
    UseGuards,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import {
    CreateOrganizationDto,
    UpdateOrganizationDto,
    InviteMemberDto,
    UpdateMemberRoleDto,
    OrganizationResponse,
    OrganizationMemberResponse,
} from './dto';
import { CurrentUser, RequestInfo } from '../../common/decorators';
import type { RequestMetadata } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';
import { PaginationDto, PaginatedResult } from '../../common/dtos';

@ApiTags('Organizations')
@Controller('organizations')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrganizationsController {
    constructor(private readonly organizationsService: OrganizationsService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new organization' })
    @ApiResponse({
        status: 201,
        description: 'Organization created',
        type: OrganizationResponse,
    })
    async create(
        @CurrentUser('sub') userId: string,
        @Body() dto: CreateOrganizationDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<OrganizationResponse> {
        return this.organizationsService.create(userId, dto, metadata);
    }

    @Get()
    @ApiOperation({ summary: 'List all organizations for current user' })
    @ApiResponse({
        status: 200,
        description: 'List of organizations',
    })
    async findAll(
        @CurrentUser('sub') userId: string,
        @Query() pagination: PaginationDto,
    ): Promise<PaginatedResult<OrganizationResponse>> {
        return this.organizationsService.findAll(userId, pagination.page, pagination.limit);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get organization by ID' })
    @ApiResponse({
        status: 200,
        description: 'Organization details',
        type: OrganizationResponse,
    })
    async findOne(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
    ): Promise<OrganizationResponse> {
        return this.organizationsService.findOne(userId, id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update organization' })
    @ApiResponse({
        status: 200,
        description: 'Organization updated',
        type: OrganizationResponse,
    })
    async update(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
        @Body() dto: UpdateOrganizationDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<OrganizationResponse> {
        return this.organizationsService.update(userId, id, dto, metadata);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete organization' })
    @ApiResponse({ status: 204, description: 'Organization deleted' })
    async delete(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<void> {
        return this.organizationsService.delete(userId, id, metadata);
    }

    // ============================================
    // MEMBER ENDPOINTS
    // ============================================

    @Get(':id/members')
    @ApiOperation({ summary: 'List organization members' })
    @ApiResponse({
        status: 200,
        description: 'List of members',
    })
    async getMembers(
        @CurrentUser('sub') userId: string,
        @Param('id') organizationId: string,
        @Query() pagination: PaginationDto,
    ): Promise<PaginatedResult<OrganizationMemberResponse>> {
        return this.organizationsService.getMembers(
            userId,
            organizationId,
            pagination.page,
            pagination.limit,
        );
    }

    @Post(':id/members')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Invite a member to organization' })
    @ApiResponse({
        status: 201,
        description: 'Member invited',
        type: OrganizationMemberResponse,
    })
    async inviteMember(
        @CurrentUser('sub') userId: string,
        @Param('id') organizationId: string,
        @Body() dto: InviteMemberDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<OrganizationMemberResponse> {
        return this.organizationsService.inviteMember(userId, organizationId, dto, metadata);
    }

    @Patch(':id/members/:memberId')
    @ApiOperation({ summary: 'Update member role' })
    @ApiResponse({
        status: 200,
        description: 'Member role updated',
        type: OrganizationMemberResponse,
    })
    async updateMemberRole(
        @CurrentUser('sub') userId: string,
        @Param('id') organizationId: string,
        @Param('memberId') memberId: string,
        @Body() dto: UpdateMemberRoleDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<OrganizationMemberResponse> {
        return this.organizationsService.updateMemberRole(
            userId,
            organizationId,
            memberId,
            dto,
            metadata,
        );
    }

    @Delete(':id/members/:memberId')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Remove member from organization' })
    @ApiResponse({ status: 204, description: 'Member removed' })
    async removeMember(
        @CurrentUser('sub') userId: string,
        @Param('id') organizationId: string,
        @Param('memberId') memberId: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<void> {
        return this.organizationsService.removeMember(
            userId,
            organizationId,
            memberId,
            metadata,
        );
    }
}
