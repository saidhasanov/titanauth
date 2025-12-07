export default () => ({
    // Application
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    apiPrefix: process.env.API_PREFIX || 'api/v1',

    // Database
    database: {
        url: process.env.DATABASE_URL,
    },

    // JWT
    jwt: {
        accessSecret: process.env.JWT_ACCESS_SECRET,
        accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
        refreshSecret: process.env.JWT_REFRESH_SECRET,
        refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    },

    // Argon2 Password Hashing
    argon: {
        memoryCost: parseInt(process.env.ARGON_MEMORY_COST || '65536', 10),
        timeCost: parseInt(process.env.ARGON_TIME_COST || '3', 10),
        parallelism: parseInt(process.env.ARGON_PARALLELISM || '4', 10),
    },

    // Rate Limiting
    throttle: {
        ttl: parseInt(process.env.THROTTLE_TTL || '60000', 10),
        limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    },

    authThrottle: {
        ttl: parseInt(process.env.AUTH_THROTTLE_TTL || '60000', 10),
        limit: parseInt(process.env.AUTH_THROTTLE_LIMIT || '5', 10),
    },

    // CORS
    cors: {
        origins: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    },

    // Email
    email: {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: process.env.SMTP_FROM || 'noreply@example.com',
    },

    // MFA
    mfa: {
        appName: process.env.MFA_APP_NAME || 'Auth API Service',
        backupCodesCount: parseInt(process.env.MFA_BACKUP_CODES_COUNT || '10', 10),
    },
});
