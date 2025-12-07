@echo off
echo ==========================================
echo TitanAuth Setup & Start Script
echo ==========================================

:: 1. Check/Create .env
if not exist .env (
    echo [.env] File not found. Creating from .env.example...
    copy .env.example .env
    echo [NOTE] Created .env file.
    echo [ACTION REQUIRED] Please ensure DATABASE_URL in .env matches: "postgresql://postgres:password@localhost:5432/titanauth?schema=public"
) else (
    echo [.env] File exists. Using existing configuration.
)

:: 2. Start Services (Docker or Manual)
echo.
echo [Database] Checking for Docker...
docker --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARN] Docker is not installed or not in PATH.
    echo [INFO] Skipping Docker container startup.
    echo.
    echo [ACTION REQUIRED] You must have PostgreSQL and Redis installed manually!
    echo 1. PostgreSQL: https://www.enterprisedb.com/downloads/postgres-postgresql-downloads
    echo 2. Redis (Memurai): https://www.memurai.com/get-memurai
    echo.
    echo Ensure they are running on localhost:5432 and localhost:6379 with:
    echo User: postgres, Pass: password (or update .env)
    echo.
    pause
) else (
    echo [Docker] Found Docker. Starting containers...
    docker run -d --name postgres -p 5432:5432 -e POSTGRES_PASSWORD=password postgres
    docker run -d --name redis -p 6379:6379 redis
    
    echo Waiting 10 seconds for Database to initialize...
    timeout /t 10 /nobreak >nul
)

:: 3. Install Dependencies
echo.
echo [NPM] Installing dependencies...
call npm install

:: 4. Prisma Setup
echo.
echo [Prisma] Generating client and running migrations...
call npx prisma generate
:: Try migration, if fails (e.g. DB not ready), it will show error
call npx prisma migrate dev --name init

:: 5. Start Application
echo.
echo [App] Starting TitanAuth API...
echo ==========================================
echo Landing Page: http://localhost:3000
echo Swagger Docs: http://localhost:3000/api/docs
echo ==========================================
call npm run start:dev
