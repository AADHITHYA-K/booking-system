# ROOMFLOW

ROOMFLOW is a room and event-space booking application for the Sri Sairam Techno Incubator Foundation. It provides live availability and booking management for Newton Hall, Meeting Hall, and Common Forum.

## Features

- View room details and upcoming availability.
- Create, update, cancel, and track room bookings.
- Manage rooms and user accounts according to application roles.
- Review booking activity, notifications, and audit history.
- Prevent overlapping bookings at the database level.

## Technology

- Next.js 16 and React 19
- TypeScript and Tailwind CSS 4
- PostgreSQL 17
- Prisma ORM 7

## Requirements

- Node.js and npm
- Docker Desktop (or another PostgreSQL 17 database)

## Local setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create a `.env` file in the project root. For the included Docker Compose database, use local-only credentials like these:

   ```dotenv
   POSTGRES_USER=booking_user
   POSTGRES_PASSWORD=change-me-local
   POSTGRES_DB=booking_system
   DATABASE_URL=postgresql://booking_user:change-me-local@localhost:5432/booking_system?schema=public
   JWT_SECRET=replace-this-with-a-random-secret-of-at-least-32-bytes
   ```

   Generate a suitable JWT secret with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Replace the `JWT_SECRET` value with the generated output. Keep `.env` private; it is excluded from Git.

3. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

4. Apply migrations and generate the Prisma Client:

   ```bash
   npx prisma migrate deploy --config prisma7.config.ts
   npx prisma generate --config prisma7.config.ts
   ```

5. Optionally add the development seed data:

   ```bash
   npx prisma db seed --config prisma7.config.ts
   ```

   The seed creates sample rooms and demo accounts. The passwords are hard-coded in `prisma/seed/seed.ts`; use this seed only in local development and change or remove those accounts before any shared or production deployment.

6. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Database migrations

The current migration history is consolidated into `prisma/migrations/0_init/migration.sql`. It creates the schema represented by `prisma/schema.prisma` and also installs the PostgreSQL `btree_gist` extension and booking-overlap constraint.

### Fresh database

For a new database, apply the baseline with:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

### Existing database

Do not run the baseline SQL against a database whose tables already exist. Before using this consolidated history with an existing database:

1. Take a database backup.
2. Confirm all previous migrations were successfully applied and the database schema matches the baseline, including the booking-overlap constraint.
3. Mark the baseline as applied without executing its SQL:

   ```bash
   npx prisma migrate resolve --applied 0_init --config prisma7.config.ts
   ```

Do not mark it as applied if the database is only partially migrated or does not match the baseline. The database retains its existing migration records; new databases start from `0_init`.

For future schema changes, update `prisma/schema.prisma` and create a migration in development:

```bash
npx prisma migrate dev --name describe_the_change --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

Review the generated SQL before applying it to a shared database.

## Useful commands

```bash
npm run lint
npm run build
npm run start
```

`npm run start` serves the production build; run `npm run build` first.

The database health endpoint is available at `/api/health/db`.

## Deployment notes

- Configure `DATABASE_URL` and a cryptographically random `JWT_SECRET` of at least 32 bytes in the deployment environment.
- Apply pending migrations with `npx prisma migrate deploy --config prisma7.config.ts` before serving traffic.
- Generate the Prisma Client and build the application as part of deployment.
- Do not deploy the local demo seed accounts or local `.env` values to production.
