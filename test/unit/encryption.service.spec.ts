import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EncryptionService } from '../../../src/common/services/encryption.service';

describe('EncryptionService', () => {
    let service: EncryptionService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                EncryptionService,
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((key) => {
                            if (key === 'ENCRYPTION_KEY') return null;
                            if (key === 'jwt.accessSecret') return 'test-secret-key-for-testing';
                            return null;
                        }),
                    },
                },
            ],
        }).compile();

        service = module.get<EncryptionService>(EncryptionService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('encrypt/decrypt', () => {
        it('should encrypt and decrypt a string correctly', () => {
            const plaintext = 'my-secret-mfa-key';

            const encrypted = service.encrypt(plaintext);
            expect(encrypted).not.toBe(plaintext);
            expect(encrypted).toBeTruthy();

            const decrypted = service.decrypt(encrypted);
            expect(decrypted).toBe(plaintext);
        });

        it('should produce different ciphertext for same plaintext (IV randomness)', () => {
            const plaintext = 'same-text';

            const encrypted1 = service.encrypt(plaintext);
            const encrypted2 = service.encrypt(plaintext);

            expect(encrypted1).not.toBe(encrypted2);

            // But both should decrypt to same value
            expect(service.decrypt(encrypted1)).toBe(plaintext);
            expect(service.decrypt(encrypted2)).toBe(plaintext);
        });

        it('should handle special characters and unicode', () => {
            const testCases = [
                'simple-text',
                'with spaces and numbers 123',
                '特殊文字',
                'émojis 🔐🔑',
                '{"json": "value"}',
                '<script>alert("xss")</script>',
            ];

            for (const plaintext of testCases) {
                const encrypted = service.encrypt(plaintext);
                const decrypted = service.decrypt(encrypted);
                expect(decrypted).toBe(plaintext);
            }
        });

        it('should fail decryption with tampered ciphertext', () => {
            const plaintext = 'secure-data';
            const encrypted = service.encrypt(plaintext);

            // Tamper with the ciphertext
            const buffer = Buffer.from(encrypted, 'base64');
            buffer[buffer.length - 1] ^= 0xff; // Flip last byte
            const tampered = buffer.toString('base64');

            expect(() => service.decrypt(tampered)).toThrow();
        });
    });

    describe('hash', () => {
        it('should produce consistent hash for same input', () => {
            const value = 'backup-code-123';

            const hash1 = service.hash(value);
            const hash2 = service.hash(value);

            expect(hash1).toBe(hash2);
            expect(hash1).toHaveLength(64); // SHA-256 hex = 64 chars
        });

        it('should produce different hashes for different inputs', () => {
            const hash1 = service.hash('value1');
            const hash2 = service.hash('value2');

            expect(hash1).not.toBe(hash2);
        });
    });

    describe('generateRandomBytes', () => {
        it('should generate random bytes of specified length', () => {
            const bytes16 = service.generateRandomBytes(16);
            const bytes32 = service.generateRandomBytes(32);

            expect(bytes16).toBeTruthy();
            expect(bytes32).toBeTruthy();
            expect(bytes16.length).toBeGreaterThan(0);
            expect(bytes32.length).toBeGreaterThan(bytes16.length);
        });

        it('should generate unique values', () => {
            const bytes1 = service.generateRandomBytes(32);
            const bytes2 = service.generateRandomBytes(32);

            expect(bytes1).not.toBe(bytes2);
        });
    });

    describe('generateToken', () => {
        it('should generate hex token of correct length', () => {
            const token = service.generateToken(16);

            expect(token).toHaveLength(32); // 16 bytes = 32 hex chars
            expect(/^[a-f0-9]+$/.test(token)).toBe(true);
        });
    });

    describe('generateOTP', () => {
        it('should generate numeric OTP of specified length', () => {
            const otp = service.generateOTP(6);

            expect(otp).toHaveLength(6);
            expect(/^\d+$/.test(otp)).toBe(true);
        });

        it('should generate different OTPs', () => {
            const otps = new Set();
            for (let i = 0; i < 100; i++) {
                otps.add(service.generateOTP(6));
            }

            // Should have high uniqueness (at least 90% unique)
            expect(otps.size).toBeGreaterThan(90);
        });
    });

    describe('static generateKey', () => {
        it('should generate a valid base64 encryption key', () => {
            const key = EncryptionService.generateKey();

            expect(key).toBeTruthy();
            const buffer = Buffer.from(key, 'base64');
            expect(buffer).toHaveLength(32); // 256 bits
        });
    });
});
