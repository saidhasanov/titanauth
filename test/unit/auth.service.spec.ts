import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from '../../src/modules/auth/auth.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';

// Mock PrismaService
const mockPrismaService = {
    user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
    },
    token: {
        create: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
    },
    session: {
        create: jest.fn(),
        findMany: jest.fn(),
        updateMany: jest.fn(),
    },
    auditLog: {
        create: jest.fn(),
    },
    $transaction: jest.fn((fn) => fn(mockPrismaService)),
};

// Mock ConfigService
const mockConfigService = {
    get: jest.fn((key: string) => {
        const config: Record<string, any> = {
            'jwt.accessSecret': 'test-access-secret-key-32-chars-min',
            'jwt.refreshSecret': 'test-refresh-secret-key-32-chars-min',
            'jwt.accessExpiresIn': '15m',
            'jwt.refreshExpiresIn': '7d',
            'argon2.memoryCost': 65536,
            'argon2.timeCost': 3,
            'argon2.parallelism': 4,
        };
        return config[key];
    }),
};

// Mock JwtService
const mockJwtService = {
    signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    verifyAsync: jest.fn(),
};

describe('AuthService', () => {
    let service: AuthService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: PrismaService, useValue: mockPrismaService },
                { provide: ConfigService, useValue: mockConfigService },
                { provide: JwtService, useValue: mockJwtService },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);

        // Reset mocks
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('register', () => {
        it('should create a new user with hashed password', async () => {
            const dto = {
                email: 'test@example.com',
                password: 'SecurePass123!',
                name: 'Test User',
            };

            mockPrismaService.user.findUnique.mockResolvedValue(null);
            mockPrismaService.user.create.mockResolvedValue({
                id: 'user-123',
                email: dto.email,
                name: dto.name,
                isEmailVerified: false,
                createdAt: new Date(),
            });

            const result = await service.register(dto);

            expect(result.user.email).toBe(dto.email);
            expect(mockPrismaService.user.create).toHaveBeenCalled();

            // Verify password was hashed (not stored as plain text)
            const createCall = mockPrismaService.user.create.mock.calls[0][0];
            expect(createCall.data.passwordHash).not.toBe(dto.password);
        });

        it('should throw error if email already exists', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'existing-user',
                email: 'test@example.com',
            });

            await expect(
                service.register({
                    email: 'test@example.com',
                    password: 'SecurePass123!',
                }),
            ).rejects.toThrow();
        });
    });

    describe('validateUser', () => {
        it('should return user if credentials are valid', async () => {
            const passwordHash = await argon2.hash('CorrectPassword123!');

            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'user-123',
                email: 'test@example.com',
                passwordHash,
                failedLoginAttempts: 0,
                lockedUntil: null,
            });

            const result = await service.validateUser('test@example.com', 'CorrectPassword123!');

            expect(result).toBeTruthy();
            expect(result.id).toBe('user-123');
        });

        it('should return null if password is incorrect', async () => {
            const passwordHash = await argon2.hash('CorrectPassword123!');

            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'user-123',
                email: 'test@example.com',
                passwordHash,
                failedLoginAttempts: 0,
                lockedUntil: null,
            });
            mockPrismaService.user.update.mockResolvedValue({});

            await expect(
                service.validateUser('test@example.com', 'WrongPassword123!'),
            ).rejects.toThrow();
        });

        it('should reject locked account', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: 'user-123',
                email: 'test@example.com',
                passwordHash: 'hash',
                failedLoginAttempts: 5,
                lockedUntil: new Date(Date.now() + 3600000), // 1 hour from now
            });

            await expect(
                service.validateUser('test@example.com', 'AnyPassword123!'),
            ).rejects.toThrow(/locked/i);
        });
    });

    describe('generateTokens', () => {
        it('should generate access and refresh tokens', async () => {
            mockPrismaService.token.create.mockResolvedValue({
                id: 'token-123',
                jti: 'jwt-id',
            });

            const result = await service.generateTokens(
                { id: 'user-123', email: 'test@example.com' } as any,
                'project-123',
                'session-123',
            );

            expect(result.accessToken).toBeDefined();
            expect(result.refreshToken).toBeDefined();
            expect(result.expiresIn).toBeDefined();
            expect(mockJwtService.signAsync).toHaveBeenCalledTimes(2);
        });
    });
});
