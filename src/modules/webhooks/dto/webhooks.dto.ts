import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsUrl,
    IsArray,
    IsBoolean,
    MaxLength,
} from 'class-validator';

export enum WebhookEvent {
    // Auth events
    USER_REGISTERED = 'user.registered',
    USER_LOGIN = 'user.login',
    USER_LOGOUT = 'user.logout',
    USER_EMAIL_VERIFIED = 'user.email_verified',

    // Password events
    PASSWORD_CHANGED = 'password.changed',
    PASSWORD_RESET = 'password.reset',

    // MFA events
    MFA_ENABLED = 'mfa.enabled',
    MFA_DISABLED = 'mfa.disabled',

    // Security events
    SUSPICIOUS_LOGIN = 'security.suspicious_login',
    ACCOUNT_LOCKED = 'security.account_locked',
    TOKEN_REUSE_DETECTED = 'security.token_reuse',

    // Organization events
    ORGANIZATION_CREATED = 'organization.created',
    MEMBER_ADDED = 'organization.member_added',
    MEMBER_REMOVED = 'organization.member_removed',

    // Project events
    PROJECT_CREATED = 'project.created',
    API_KEY_CREATED = 'project.api_key_created',
}

export class CreateWebhookDto {
    @ApiProperty({
        description: 'Webhook name',
        example: 'My Webhook',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiProperty({
        description: 'Webhook URL to receive POST requests',
        example: 'https://myapp.com/webhooks/auth',
    })
    @IsUrl()
    @IsNotEmpty()
    url: string;

    @ApiProperty({
        description: 'Events to subscribe to',
        example: ['user.login', 'user.registered'],
        type: [String],
    })
    @IsArray()
    @IsString({ each: true })
    @IsNotEmpty()
    events: string[];

    @ApiPropertyOptional({
        description: 'Secret for webhook signature verification',
        example: 'whsec_abc123',
    })
    @IsString()
    @IsOptional()
    @MaxLength(255)
    secret?: string;

    @ApiPropertyOptional({
        description: 'Whether the webhook is active',
        default: true,
    })
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class UpdateWebhookDto {
    @ApiPropertyOptional()
    @IsString()
    @IsOptional()
    @MaxLength(100)
    name?: string;

    @ApiPropertyOptional()
    @IsUrl()
    @IsOptional()
    url?: string;

    @ApiPropertyOptional()
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    events?: string[];

    @ApiPropertyOptional()
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class WebhookResponse {
    @ApiProperty()
    id: string;

    @ApiProperty()
    projectId: string;

    @ApiProperty()
    name: string;

    @ApiProperty()
    url: string;

    @ApiProperty()
    events: string[];

    @ApiProperty()
    isActive: boolean;

    @ApiProperty()
    createdAt: Date;

    @ApiProperty({ nullable: true })
    lastTriggeredAt: Date | null;

    @ApiProperty()
    successCount: number;

    @ApiProperty()
    failureCount: number;
}

export interface WebhookPayload {
    id: string;
    event: string;
    timestamp: string;
    data: Record<string, any>;
    projectId?: string;
    userId?: string;
}
