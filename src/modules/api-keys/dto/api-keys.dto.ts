import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsArray, IsInt, MaxLength, Min, Max } from 'class-validator';

export class CreateApiKeyDto {
    @ApiProperty({
        description: 'API key name',
        example: 'Production API Key',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiPropertyOptional({
        description: 'Permissions for this API key',
        example: ['read', 'write'],
    })
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    permissions?: string[];

    @ApiPropertyOptional({
        description: 'Rate limit (requests per minute)',
        example: 1000,
    })
    @IsInt()
    @Min(1)
    @Max(10000)
    @IsOptional()
    rateLimit?: number;

    @ApiPropertyOptional({
        description: 'Expiration in days (null for no expiration)',
        example: 365,
    })
    @IsInt()
    @Min(1)
    @IsOptional()
    expiresInDays?: number;
}

// Response DTOs

export class ApiKeyResponse {
    @ApiProperty()
    id: string;

    @ApiProperty()
    projectId: string;

    @ApiProperty()
    name: string;

    @ApiProperty({
        description: 'First 8 characters for identification',
        example: 'pk_live_',
    })
    keyPrefix: string;

    @ApiProperty()
    permissions: string[];

    @ApiProperty()
    rateLimit: number;

    @ApiProperty()
    isActive: boolean;

    @ApiProperty({ nullable: true })
    lastUsedAt: Date | null;

    @ApiProperty({ nullable: true })
    expiresAt: Date | null;

    @ApiProperty()
    createdAt: Date;
}

export class ApiKeyCreatedResponse extends ApiKeyResponse {
    @ApiProperty({
        description: 'The full API key (only shown once)',
        example: 'pk_live_abc123def456...',
    })
    key: string;
}
