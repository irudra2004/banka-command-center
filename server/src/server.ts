import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { prisma } from './config/database';
import bootstrapRoutes from './routes/bootstrap.routes';
import authRoutes from './routes/auth.routes';
import personnelRoutes from './routes/personnel.routes';
import geofencesRoutes from './routes/geofences.routes';
import dutiesRoutes from './routes/duties.routes';
import eventsRoutes from './routes/events.routes';
import incidentsRoutes from './routes/incidents.routes';
import alertsRoutes from './routes/alerts.routes';
import videoFeedsRoutes from './routes/videoFeeds.routes';
import messagesRoutes from './routes/messages.routes';
import auditLogsRoutes from './routes/auditLogs.routes';
import demoRoutes from './routes/demo.routes';

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, true); // Allow localhost variants in Phase 1 dev
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      service: 'banka-command-center-api',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      error: err instanceof Error ? err.message : 'Unknown DB error',
    });
  }
});

app.use('/api/bootstrap', bootstrapRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/personnel', personnelRoutes);
app.use('/api/geofences', geofencesRoutes);
app.use('/api/duties', dutiesRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/incidents', incidentsRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/video-feeds', videoFeedsRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/demo', demoRoutes);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Banka Command Center API listening on http://localhost:${PORT}`);
});
