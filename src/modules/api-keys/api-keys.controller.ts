import {
    Controller,
    Get,
    Post,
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
import { ApiKeysService } from './api-keys.service';
import { CreateApiKeyDto, ApiKeyResponse, ApiKeyCreatedResponse } from './dto';
import { CurrentUser, RequestInfo } from '../../common/decorators';
import type { RequestMetadata } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';
import { PaginationDto, PaginatedResult } from '../../common/dtos';

@ApiTags('API Keys')
@Controller('projects/:projectId/api-keys')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ApiKeysController {
    constructor(private readonly apiKeysService: ApiKeysService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new API key for a project' })
    @ApiResponse({
        status: 201,
        description: 'API key created (includes full key - save it now!)',
        type: ApiKeyCreatedResponse,
    })
    async create(
        @CurrentUser('sub') userId: string,
        @Param('projectId') projectId: string,
        @Body() dto: CreateApiKeyDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<ApiKeyCreatedResponse> {
        return this.apiKeysService.create(userId, projectId, dto, metadata);
    }

    @Get()
    @ApiOperation({ summary: 'List all API keys for a project' })
    @ApiResponse({
        status: 200,
        description: 'List of API keys (without full key)',
    })
    async findAll(
        @CurrentUser('sub') userId: string,
        @Param('projectId') projectId: string,
        @Query() pagination: PaginationDto,
    ): Promise<PaginatedResult<ApiKeyResponse>> {
        return this.apiKeysService.findAll(
            userId,
            projectId,
            pagination.page,
            pagination.limit,
        );
    }
}

@ApiTags('API Keys')
@Controller('api-keys')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ApiKeysSingleController {
    constructor(private readonly apiKeysService: ApiKeysService) { }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Revoke an API key' })
    @ApiResponse({ status: 204, description: 'API key revoked' })
    async revoke(
        @CurrentUser('sub') userId: string,
        @Param('id') id: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<void> {
        return this.apiKeysService.revoke(userId, id, metadata);
    }
}
