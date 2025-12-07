# TitanAuth API 🔐

A production-ready, enterprise-grade authentication and authorization API built with NestJS, featuring multi-tenant support, secure token management, MFA, OAuth integration, and Stripe payment processing.

![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-008CDD?style=for-the-badge&logo=stripe&logoColor=white)

## 🌟 Features

### 🔑 Authentication
- **Email/Password** registration and login with Argon2id hashing
- **JWT Tokens** with secure refresh token rotation
- **OAuth 2.0** integration (Google, GitHub, Microsoft)
- **Email Verification** with secure tokens
- **Password Reset** flow with expiring tokens

### 🛡️ Security
- **Multi-Factor Authentication (MFA)** - TOTP (Google Authenticator compatible)
- **Refresh Token Rotation** with reuse detection
- **Account Lockout** after failed attempts
- **Rate Limiting** to prevent brute force attacks
- **Session Management** with device tracking
- **Audit Logging** for all security events

### 🏢 Multi-Tenant Architecture
- **Organizations** with owner/admin/member roles
- **Projects** for client application management
- **API Keys** with scoped permissions
- **Webhooks** for event notifications

### 💳 Payments (Stripe Integration)
- Subscription management (Basic, Medium, Ultra plans)
- Trial periods support
- Webhook handling for payment events
- Payment history tracking

### 📊 API Features
- OpenAPI/Swagger documentation
- Versioned API endpoints (v1)
- Comprehensive error handling
- Request validation with class-validator

## 🏗️ Tech Stack

| Technology | Purpose |
|------------|---------|
| **NestJS** | Backend framework |
| **TypeScript** | Type safety |
| **Prisma 7** | ORM with PostgreSQL driver adapter |
| **PostgreSQL** | Primary database |
| **Redis** | Session cache & rate limiting |
| **Argon2id** | Password hashing |
| **JWT** | Token-based authentication |
| **Stripe** | Payment processing |
| **Docker** | Containerization |
| **Helmet** | Security headers |

## 📁 Project Structure

```
api/
├── src/
│   ├── common/           # Shared utilities, decorators, guards, filters
│   ├── config/           # Configuration module
│   ├── modules/
│   │   ├── auth/         # Authentication (login, register, OAuth, tokens)
│   │   ├── mfa/          # Multi-factor authentication
│   │   ├── organizations/# Organization management
│   │   ├── projects/     # Project (client app) management
│   │   ├── api-keys/     # API key management
│   │   ├── audit-logs/   # Security audit logging
│   │   ├── webhooks/     # Webhook management
│   │   ├── payment/      # Stripe payment integration
│   │   ├── email/        # Email service
│   │   └── redis/        # Redis caching
│   ├── prisma/           # Prisma service
│   ├── app.module.ts     # Root module
│   └── main.ts           # Application entry point
├── prisma/
│   └── schema.prisma     # Database schema
├── public/               # Static files (landing page)
├── test/                 # Unit and E2E tests
├── docker-compose.yml    # Docker services
└── Dockerfile            # API container
```

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- Git

### Option 1: Docker (Recommended)

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/titanauth-api.git
cd titanauth-api

# 2. Create environment file
cp .env.example .env
# Edit .env with your configuration

# 3. Start all services
docker-compose up -d

# 4. Access the application
# Landing Page: http://localhost:3000
# Swagger API Docs: http://localhost:3000/api/docs
```

### Option 2: Local Development

```bash
# 1. Install dependencies
npm install

# 2. Setup environment
cp .env.example .env
# Edit .env with your database URL

# 3. Generate Prisma client
npx prisma generate

# 4. Run database migrations
npx prisma db push

# 5. Start development server
npm run start:dev
```

## ⚙️ Environment Variables

Create a `.env` file based on `.env.example`:

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/titanauth?schema=public"

# JWT Secrets (CHANGE IN PRODUCTION!)
JWT_ACCESS_SECRET="your-super-secret-access-key-min-32-chars"
JWT_REFRESH_SECRET="your-super-secret-refresh-key-min-32-chars"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"

# Stripe (for payments)
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# Application
PORT=3000
NODE_ENV="development"
CORS_ORIGINS="http://localhost:3000"

# Redis (optional)
REDIS_HOST="localhost"
REDIS_PORT=6379

# OAuth (optional)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
```

## 📚 API Documentation

### Endpoints Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/v1/auth/register` | Register new user |
| `POST` | `/api/v1/auth/login` | Login with credentials |
| `POST` | `/api/v1/auth/refresh` | Refresh access token |
| `POST` | `/api/v1/auth/logout` | Logout (revoke tokens) |
| `POST` | `/api/v1/auth/forgot-password` | Request password reset |
| `POST` | `/api/v1/auth/reset-password` | Reset password |
| `GET`  | `/api/v1/auth/google` | Google OAuth login |
| `GET`  | `/api/v1/auth/github` | GitHub OAuth login |
| `POST` | `/api/v1/mfa/setup` | Setup MFA |
| `POST` | `/api/v1/mfa/verify` | Verify MFA code |
| `GET`  | `/api/v1/organizations` | List organizations |
| `POST` | `/api/v1/organizations` | Create organization |
| `GET`  | `/api/v1/projects` | List projects |
| `POST` | `/api/v1/api-keys` | Create API key |
| `POST` | `/api/v1/payment/checkout` | Create Stripe checkout |
| `POST` | `/api/v1/payment/webhook` | Stripe webhook handler |

### Interactive Documentation
Access the full Swagger documentation at: `http://localhost:3000/api/docs`

## 🐳 Docker Services

The `docker-compose.yml` includes:

| Service | Port | Description |
|---------|------|-------------|
| `api` | 3000 | NestJS API |
| `postgres` | 5432 | PostgreSQL 16 database |
| `redis` | 6379 | Redis 7 cache |

```bash
# Start all services
docker-compose up -d

# View logs
docker logs titanauth-api

# Stop services
docker-compose down

# Rebuild after code changes
docker-compose up -d --build
```

## 🧪 Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## 🔒 Security Best Practices

1. **Never commit `.env` files** - Use `.env.example` as template
2. **Rotate JWT secrets** in production
3. **Use strong passwords** for database
4. **Enable MFA** for admin accounts
5. **Monitor audit logs** for suspicious activity
6. **Keep dependencies updated**

## 📝 Database Schema

Key models in `prisma/schema.prisma`:

- **User** - User accounts with auth fields
- **Organization** - Multi-tenant organizations
- **Project** - Client application configuration
- **Session** - Active user sessions
- **Token** - JWT tokens with rotation tracking
- **MfaSetting** - MFA configuration per user
- **AuditLog** - Security event logging
- **Subscription** - Stripe subscription data
- **Payment** - Payment history

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing`)
5. Open a Pull Request

## 📄 License

**⚠️ PROPRIETARY SOFTWARE - ALL RIGHTS RESERVED**

This software is proprietary and confidential. Unauthorized copying, modification, distribution, or use of this software is strictly prohibited without explicit written permission from the copyright holder.

See the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [NestJS](https://nestjs.com/) - The framework
- [Prisma](https://prisma.io/) - Database toolkit
- [Stripe](https://stripe.com/) - Payment processing
- [Argon2](https://github.com/ranisalt/node-argon2) - Password hashing

---

**Built with ❤️ using NestJS**
