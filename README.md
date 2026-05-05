# Mail Manager

A production AI-assisted email operations system for managing job-application email traffic across Gmail and Outlook.

## Architecture

- **Gmail API + Microsoft Graph** for email providers (OAuth2)
- **PostgreSQL** for persistence
- **Temporal** for durable workflow orchestration
- **LangGraph** for internal decision graphs
- **FastAPI** backend
- **Next.js** dashboard

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Setup

```bash
# Install dependencies
pnpm install

# Copy environment file
cp .env.example .env
# Edit .env with your credentials

# Start infrastructure
docker compose up -d

# Run database migrations
pnpm db:migrate

# Start development servers
pnpm dev
```

### Services

- API: http://localhost:3000
- Web Dashboard: http://localhost:3001
- Prisma Studio (DB): http://localhost:5555

## Repository Structure

```
apps/
  api/          FastAPI backend
  web/          Next.js dashboard
  worker/       Background ingest workers
packages/
  db/           Prisma schema & migrations
  schemas/      Zod schemas
  shared/       Shared utilities
  email/        Gmail + Outlook adapters
  calendar/     Google + Microsoft Calendar adapters
  prompts/      Versioned prompt packages
  agent/        LangGraph agent logic
  workflows/    Temporal workflow definitions
  ui/           Shared React components
infra/
  docker/       Docker Compose
tests/
  unit/
  integration/
  e2e/
```

## Development

```bash
# Run all tests
pnpm test

# Lint all packages
pnpm lint

# Type check all packages
pnpm build
```