import { Router } from 'express';
import { prisma } from '../config/database';
import {
  mapUser,
  mapPersonnel,
  mapGeofence,
  mapDuty,
  mapIncident,
  mapAlert,
  mapVideoFeed,
  mapEvent,
  mapAuditLog,
  mapMessage,
} from '../utils/mappers';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const [
      users,
      personnel,
      geofences,
      dutyAssignments,
      incidents,
      emergencyAlerts,
      videoFeeds,
      events,
      auditLogs,
      messages,
    ] = await Promise.all([
      prisma.user.findMany({ orderBy: { id: 'asc' } }),
      prisma.personnel.findMany({ orderBy: { id: 'asc' } }),
      prisma.geofenceZone.findMany({ orderBy: { id: 'asc' } }),
      prisma.dutyAssignment.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.incident.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.emergencyAlert.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.videoFeed.findMany({ orderBy: { id: 'asc' } }),
      prisma.systemEvent.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
      prisma.chatMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    ]);

    res.json({
      users: users.map(mapUser),
      personnel: personnel.map(mapPersonnel),
      geofences: geofences.map(mapGeofence),
      dutyAssignments: dutyAssignments.map(mapDuty),
      incidents: incidents.map(mapIncident),
      emergencyAlerts: emergencyAlerts.map(mapAlert),
      videoFeeds: videoFeeds.map(mapVideoFeed),
      events: events.map(mapEvent),
      auditLogs: auditLogs.map(mapAuditLog),
      messages: messages.map(mapMessage),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
