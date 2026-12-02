import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { verifyUserToken, AuthTokenPayload } from '../middleware/auth.middleware';
import { prisma } from '../config/database';
import { evaluateGeofence } from '../utils/geofence';
import { mapAlert, mapGeofence, mapPersonnel } from '../utils/mappers';

let io: SocketIOServer | null = null;
let simulationTimer: NodeJS.Timeout | null = null;
let simulationActive = false;

export function initSocketServer(httpServer: HttpServer, allowedOrigins: string[]) {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, true);
        }
      },
      credentials: true,
    },
  });

  // Enforce JWT authentication on WebSocket handshake
  io.use((socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined;
    const headerAuth = socket.handshake.headers.authorization;
    const bearerToken =
      headerAuth && headerAuth.startsWith('Bearer ')
        ? headerAuth.slice(7).trim()
        : undefined;

    const token = authToken || bearerToken;
    if (!token) {
      return next(new Error('Unauthorized: JWT token required for WebSocket connection'));
    }

    try {
      const user = verifyUserToken(token);
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Unauthorized: Invalid or expired JWT token'));
    }
  });

  io.on('connection', socket => {
    const user = socket.data.user as AuthTokenPayload | undefined;
    console.log(
      `[WS] Connected: ${user?.name || 'unknown'} (${user?.role || 'unknown'}) — socket ${socket.id}`
    );

    const count = io?.engine.clientsCount ?? 1;
    io?.emit('clients_count', { count });
    socket.emit('simulation_state', { active: simulationActive });

    socket.on('disconnect', () => {
      const nextCount = io?.engine.clientsCount ?? 0;
      io?.emit('clients_count', { count: nextCount });
    });
  });

  return io;
}

export function emitRealtimeEvent(event: string, payload: unknown) {
  if (io) {
    io.emit(event, payload);
  }
}

export function getConnectedClientCount(): number {
  return io?.engine.clientsCount ?? 0;
}

export function isSimulationActive(): boolean {
  return simulationActive;
}

export function setServerSimulationActive(active: boolean) {
  simulationActive = active;
  if (simulationTimer) {
    clearInterval(simulationTimer);
    simulationTimer = null;
  }

  if (active) {
    simulationTimer = setInterval(() => {
      void runTelemetryTick();
    }, 3000);
  }

  emitRealtimeEvent('simulation_state', { active: simulationActive });
  return simulationActive;
}

async function runTelemetryTick() {
  try {
    const activePersonnel = await prisma.personnel.findMany({
      where: { NOT: { dutyStatus: 'Offline' } },
    });
    const zones = await prisma.geofenceZone.findMany();
    const zoneMap = new Map(zones.map(z => [z.id, z]));

    for (const p of activePersonnel) {
      const dLat = (Math.random() - 0.48) * 0.0005;
      const dLng = (Math.random() - 0.48) * 0.0005;
      const newLat = +(p.lat + dLat).toFixed(6);
      const newLng = +(p.lng + dLng).toFixed(6);
      const batteryDrain =
        Math.random() > 0.85 ? Math.max(5, p.batteryLevel - 1) : p.batteryLevel;
      const newSpeed =
        p.dutyStatus === 'Moving'
          ? +(Math.random() * 8 + 3).toFixed(1)
          : +(Math.random() * 2).toFixed(1);

      const zone = zoneMap.get(p.assignedZoneId);
      let dutyStatus = p.dutyStatus;
      let locationStatus = p.locationStatus;
      let distanceFromAssignedZone = p.distanceFromAssignedZone;

      if (zone && p.dutyStatus !== 'Emergency') {
        const coords: [number, number][] = JSON.parse(zone.coordinatesJson || '[]');
        const evalResult = evaluateGeofence({
          lat: newLat,
          lng: newLng,
          zoneType: zone.type,
          coordinates: coords,
          centerLat: zone.centerLat,
          centerLng: zone.centerLng,
          radiusMeters: zone.radiusMeters,
          toleranceBufferMeters: zone.toleranceBufferMeters,
        });
        distanceFromAssignedZone = evalResult.distanceMeters;

        if (evalResult.breached) {
          const wasBreached = p.dutyStatus === 'Outside Duty Zone';
          dutyStatus = 'Outside Duty Zone';
          locationStatus = 'Violated (+350m)';

          if (!wasBreached) {
            const updatedZone = await prisma.geofenceZone.update({
              where: { id: zone.id },
              data: { status: 'Violated' },
            });
            emitRealtimeEvent('geofence_updated', mapGeofence(updatedZone));

            const alert = await prisma.emergencyAlert.create({
              data: {
                id: `ALERT-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
                title: `CRITICAL ALERT: Geofence Violation — ${p.name}`,
                type: 'Geofence Breach',
                severity: 'Critical',
                location: p.address,
                lat: newLat,
                lng: newLng,
                time: 'Just now',
                reportingOfficer: 'Automated Geofence Radar',
                personnelId: p.id,
                status: 'Unacknowledged',
                details: `${p.name} moved ${evalResult.distanceMeters}m outside ${zone.name} (tolerance: ${zone.toleranceBufferMeters}m).`,
              },
            });
            emitRealtimeEvent('alert_created', mapAlert(alert));
          }
        } else if (evalResult.insideZone) {
          if (p.dutyStatus === 'Outside Duty Zone') {
            dutyStatus = 'On Duty';
          }
          locationStatus = 'Inside Zone';
          distanceFromAssignedZone = 0;
        }
      }

      const updated = await prisma.personnel.update({
        where: { id: p.id },
        data: {
          lat: newLat,
          lng: newLng,
          batteryLevel: batteryDrain,
          speedKmH: newSpeed,
          dutyStatus,
          locationStatus,
          distanceFromAssignedZone,
          lastUpdate: 'Just now',
        },
      });

      emitRealtimeEvent('location_update', mapPersonnel(updated));
    }
  } catch (err) {
    console.error('[WS Telemetry Tick Error]', err);
  }
}
