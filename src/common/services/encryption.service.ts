import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * Encryption service using AES-256-GCM
 * Used for encrypting sensitive data like MFA secrets
 */
@Injectable()
export class EncryptionService {
    private readonly algorithm = 'aes-256-gcm';
    private readonly keyLength = 32; // 256 bits
    private readonly ivLength = 16;  // 128 bits for GCM
    private readonly authTagLength = 16; // 128 bits
    private encryptionKey: Buffer;

    constructor(private configService: ConfigService) {
        this.initializeKey();
    }

    private initializeKey(): void {
        const keyBase64 = this.configService.get<string>('ENCRYPTION_KEY');

        if (keyBase64) {
            // Use provided key
            this.encryptionKey = Buffer.from(keyBase64, 'base64');
            if (this.encryptionKey.length !== this.keyLength) {
                throw new Error('ENCRYPTION_KEY must be 32 bytes (256 bits) base64 encoded');
            }
        } else {
            // Derive key from JWT secret (fallback - not recommended for production)
            const secret = this.configService.get<string>('jwt.accessSecret') || 'default-secret';
            this.encryptionKey = crypto.scryptSync(secret, 'auth-api-salt', this.keyLength);
        }
    }

    /**
     * Generate a secure encryption key (run once, store in env)
     */
    static generateKey(): string {
        return crypto.randomBytes(32).toString('base64');
    }

    /**
     * Encrypt data using AES-256-GCM
     * Returns: base64(iv + authTag + ciphertext)
     */
    encrypt(plaintext: string): string {
        // Generate random IV
        const iv = crypto.randomBytes(this.ivLength);

        // Create cipher
        const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv, {
            authTagLength: this.authTagLength,
        });

        // Encrypt
        const encrypted = Buffer.concat([
            cipher.update(plaintext, 'utf8'),
            cipher.final(),
        ]);

        // Get auth tag
        const authTag = cipher.getAuthTag();

        // Combine: IV (16) + AuthTag (16) + Ciphertext
        const combined = Buffer.concat([iv, authTag, encrypted]);

        return combined.toString('base64');
    }

    /**
     * Decrypt data encrypted with AES-256-GCM
     */
    decrypt(encryptedBase64: string): string {
        const combined = Buffer.from(encryptedBase64, 'base64');

        // Extract parts
        const iv = combined.subarray(0, this.ivLength);
        const authTag = combined.subarray(this.ivLength, this.ivLength + this.authTagLength);
        const ciphertext = combined.subarray(this.ivLength + this.authTagLength);

        // Create decipher
        const decipher = crypto.createDecipheriv(this.algorithm, this.encryptionKey, iv, {
            authTagLength: this.authTagLength,
        });

        // Set auth tag
        decipher.setAuthTag(authTag);

        // Decrypt
        const decrypted = Buffer.concat([
            decipher.update(ciphertext),
            decipher.final(),
        ]);

        return decrypted.toString('utf8');
    }

    /**
     * Hash a value (one-way, for backup codes etc.)
     */
    hash(value: string): string {
        return crypto.createHash('sha256').update(value).digest('hex');
    }

    /**
     * Generate secure random bytes
     */
    generateRandomBytes(length: number = 32): string {
        return crypto.randomBytes(length).toString('base64url');
    }

    /**
     * Generate a secure random token
     */
    generateToken(length: number = 32): string {
        return crypto.randomBytes(length).toString('hex');
    }

    /**
     * Generate a short numeric OTP
     */
    generateOTP(length: number = 6): string {
        const digits = '0123456789';
        let otp = '';
        const randomBytes = crypto.randomBytes(length);
        for (let i = 0; i < length; i++) {
            otp += digits[randomBytes[i] % 10];
        }
        return otp;
    }
}
