import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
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
import { WebhooksService } from './webhooks.service';
import { CreateWebhookDto, UpdateWebhookDto, WebhookResponse } from './dto';
import { CurrentUser } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';

@ApiTags('Webhooks')
@Controller('projects/:projectId/webhooks')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class WebhooksController {
    constructor(private readonly webhooksService: WebhooksService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new webhook subscription' })
    @ApiResponse({
        status: 201,
        description: 'Webhook created',
        type: WebhookResponse,
    })
    async create(
        @Param('projectId') projectId: string,
        @Body() dto: CreateWebhookDto,
    ): Promise<WebhookResponse> {
        return this.webhooksService.create(projectId, dto);
    }

    @Get()
    @ApiOperation({ summary: 'List all webhooks for a project' })
    @ApiResponse({
        status: 200,
        description: 'List of webhooks',
        type: [WebhookResponse],
    })
    async findAll(@Param('projectId') projectId: string): Promise<WebhookResponse[]> {
        return this.webhooksService.findAll(projectId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get webhook by ID' })
    @ApiResponse({
        status: 200,
        description: 'Webhook details',
        type: WebhookResponse,
    })
    async findOne(@Param('id') id: string): Promise<WebhookResponse> {
        return this.webhooksService.findOne(id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update webhook' })
    @ApiResponse({
        status: 200,
        description: 'Webhook updated',
        type: WebhookResponse,
    })
    async update(
        @Param('id') id: string,
        @Body() dto: UpdateWebhookDto,
    ): Promise<WebhookResponse> {
        return this.webhooksService.update(id, dto);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete webhook' })
    @ApiResponse({ status: 204, description: 'Webhook deleted' })
    async delete(@Param('id') id: string): Promise<void> {
        return this.webhooksService.delete(id);
    }
}
