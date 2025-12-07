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
    ApiQuery,
} from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, UpdateProjectDto, ProjectResponse } from './dto';
import { CurrentUser, RequestInfo } from '../../common/decorators';
import type { RequestMetadata } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';
import { PaginationDto, PaginatedResult } from '../../common/dtos';

@ApiTags('Projects')
@Controller('projects')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProjectsController {
    constructor(private readonly projectsService: ProjectsService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new project (tenant)' })
    @ApiResponse({
        status: 201,
        description: 'Project created',
        type: ProjectResponse,
    })
    async create(
        @CurrentUser('sub') userId: string,
        @Body() dto: CreateProjectDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<ProjectResponse> {
        return this.projectsService.create(userId, dto, metadata);
    }

    @Get()
    @ApiOperation({ summary: 'List all projects' })
    @ApiQuery({ name: 'organizationId', required: false })
    @ApiResponse({
        status: 200,
        description: 'List of projects',
    })
    async findAll(
        @CurrentUser('sub') userId: string,
        @Query() pagination: PaginationDto,
        @Query('organizationId') organizationId?: string,
    ): Promise<PaginatedResult<ProjectResponse>> {
        return this.projectsService.findAll(
            userId,
            organizationId,
            pagination.page,
            pagination.limit,
        );
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get project by ID' })
    @ApiResponse({
        status: 200,
        description: 'Project details',
        type: ProjectResponse,
    })
    async findOne(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
    ): Promise<ProjectResponse> {
        return this.projectsService.findOne(userId, id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update project' })
    @ApiResponse({
        status: 200,
        description: 'Project updated',
        type: ProjectResponse,
    })
    async update(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
        @Body() dto: UpdateProjectDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<ProjectResponse> {
        return this.projectsService.update(userId, id, dto, metadata);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete project' })
    @ApiResponse({ status: 204, description: 'Project deleted' })
    async delete(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<void> {
        return this.projectsService.delete(userId, id, metadata);
    }
}
