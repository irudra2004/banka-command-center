# Banka Command Center — Phase 1 Backend API

Node.js + Express + TypeScript + Prisma REST API replacing the static `mockData.ts` layer with persistent database storage.

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   cd server
   npm install
   ```
2. Push the database schema and seed initial Banka records:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
3. Start the API server (runs on `http://localhost:4000`):
   ```bash
   npm run dev
   ```
4. Start the frontend in the parent folder (runs on `http://localhost:5173`):
   ```bash
   cd ..
   npm run dev
   ```
   Or double-click `start-command-center.bat` in the project root to launch both servers together.

## Switching to PostgreSQL / Supabase / NIC MeghRaj

A dedicated PostgreSQL schema (`prisma/schema.postgresql.prisma`) is already created and matches the live Supabase PostgreSQL database (`coirmiaqizpxbngjqbqd`, region `ap-south-1`):

1. Copy your Supabase PostgreSQL connection string (from Supabase Dashboard → **Connect** → URI / Session Pooler) into `server/.env`:
   ```env
   DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[YOUR-DB-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
   ```
2. Generate the Prisma client against the PostgreSQL schema and start the server:
   ```bash
   npx prisma generate --schema=prisma/schema.postgresql.prisma
   npm run dev
   ```
3. Deploy the `server/` folder to Railway, Render, DigitalOcean, or NIC Cloud, and set `VITE_API_URL=https://your-backend-domain/api` in the frontend build environment.

## Key API Endpoints

- `GET /api/health` — Database & API health check
- `GET /api/bootstrap` — Initial full dataset load for dashboard boot
- `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/switch-role`
- `GET /api/personnel`, `PUT /api/personnel/:id/location`, `PUT /api/personnel/:id/status`
- `GET /api/geofences`, `POST /api/geofences`, `PUT /api/geofences/:id`, `DELETE /api/geofences/:id`
- `GET /api/duties`, `POST /api/duties`, `PUT /api/duties/:id`
- `GET /api/events`, `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`
- `GET /api/incidents`, `POST /api/incidents`, `PUT /api/incidents/:id/dispatch`, `PUT /api/incidents/:id/resolve`
- `GET /api/alerts`, `PUT /api/alerts/:id/acknowledge`, `PUT /api/alerts/:id/escalate`
- `GET /api/video-feeds`, `PUT /api/video-feeds/:id`
- `GET /api/messages`, `POST /api/messages`
- `GET /api/audit-logs`, `POST /api/audit-logs`
- `POST /api/demo/simulate-breach`, `POST /api/demo/simulate-incident`, `POST /api/demo/reset`
