# Simple single-stage Dockerfile
FROM node:20-alpine

WORKDIR /app

# Install build tools for native modules
RUN apk add --no-cache python3 make g++

# Copy all files
COPY package*.json ./
COPY prisma ./prisma/
COPY prisma.config.ts ./
COPY tsconfig*.json ./
COPY nest-cli.json ./
COPY src ./src/
COPY public ./public/

# Install dependencies
RUN npm ci

# Set dummy DATABASE_URL for Prisma generate
ENV DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"

# Generate Prisma client
RUN npx prisma generate

# Build the application
RUN npm run build

# List dist contents for debugging
RUN ls -la dist/ || echo "dist folder not created"

# Expose port
EXPOSE 3000

# Start the application
CMD ["node", "dist/src/main.js"]
