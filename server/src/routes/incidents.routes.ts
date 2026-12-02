import { Router } from 'express';
import { prisma } from '../config/database';
import { mapIncident, mapAlert, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('incidents:view'), async (_req, res, next) => {
  try {
    const incidents = await prisma.incident.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(incidents.map(mapIncident));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('incidents:create'), async (req, res, next) => {
  try {
    const body = req.body;
    const id = `INC-2026-${Math.floor(100 + Math.random() * 900)}`;
    const actor = req.user!.name;

    const timeline = [
      {
        id: 'TL-1',
        time: 'Just now',
        action: 'Incident registered in Command Control System',
        actor,
      },
    ];

    const lat = body.location?.lat ?? 24.886;
    const lng = body.location?.lng ?? 86.924;
    const address = body.location?.address ?? 'Banka District';

    const created = await prisma.incident.create({
      data: {
        id,
        title: body.title,
        category: body.category,
        severity: body.severity,
        status: body.status || 'Reported',
        lat,
        lng,
        address,
        zoneId: body.zoneId || null,
        zoneName: body.zoneName || null,
        reportedBy: body.reportedBy || `${actor} (${req.user!.employeeId})`,
        reportedTime: body.reportedTime || 'Just now',
        assignedOfficerId: body.assignedOfficerId || null,
        assignedOfficerName: body.assignedOfficerName || null,
        responseTeamJson: JSON.stringify(Array.isArray(body.responseTeam) ? body.responseTeam : []),
        description: body.description || '',
        timelineJson: JSON.stringify(timeline),
      },
    });

    const mappedIncident = mapIncident(created);
    emitRealtimeEvent('incident_created', mappedIncident);

    let mappedAlert = null;
    if (body.severity === 'High' || body.severity === 'Critical') {
      const alertId = `ALERT-${Date.now().toString().slice(-4)}`;
      const createdAlert = await prisma.emergencyAlert.create({
        data: {
          id: alertId,
          title: `${String(body.severity).toUpperCase()} ALERT: ${body.title}`,
          type: 'Critical Incident',
          severity: body.severity === 'Critical' ? 'Critical' : 'Warning',
          location: address,
          lat,
          lng,
          time: 'Just now',
          reportingOfficer: body.reportedBy || actor,
          incidentId: id,
          status: 'Unacknowledged',
          details: body.description || '',
        },
      });
      mappedAlert = mapAlert(createdAlert);
      emitRealtimeEvent('alert_created', mappedAlert);
    }

    const log = await recordAuditLog({
      user: actor,
      role: req.user!.role,
      action: `Incident logged: [${body.category}] ${body.title}`,
      module: 'Incident Response',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.status(201).json({
      incident: mappedIncident,
      alert: mappedAlert,
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/dispatch', requirePermission('incidents:manage'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { teamMembers } = req.body as { teamMembers: string[] };

    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const currentTeam: string[] = JSON.parse(existing.responseTeamJson || '[]');
    const mergedTeam = [...new Set([...currentTeam, ...(teamMembers || [])])];

    const timeline = JSON.parse(existing.timelineJson || '[]');
    timeline.push({
      id: `TL-${Date.now()}`,
      time: 'Just now',
      action: `Response team deployed: ${(teamMembers || []).join(', ')}`,
      actor: req.user!.name,
    });

    const updated = await prisma.incident.update({
      where: { id },
      data: {
        status: 'Team Dispatched',
        responseTeamJson: JSON.stringify(mergedTeam),
        timelineJson: JSON.stringify(timeline),
      },
    });

    const mappedIncident = mapIncident(updated);
    emitRealtimeEvent('incident_updated', mappedIncident);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Emergency response dispatched for incident ${id}`,
      module: 'Incident Response',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.json({ incident: mappedIncident, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/resolve', requirePermission('incidents:manage'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { notes } = req.body as { notes?: string };

    const existing = await prisma.incident.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const timeline = JSON.parse(existing.timelineJson || '[]');
    timeline.push({
      id: `TL-${Date.now()}`,
      time: 'Just now',
      action: notes
        ? `Incident marked Resolved: ${notes}`
        : 'Incident marked Resolved after on-ground clearance',
      actor: req.user!.name,
    });

    const updated = await prisma.incident.update({
      where: { id },
      data: {
        status: 'Resolved',
        timelineJson: JSON.stringify(timeline),
      },
    });

    const affectedAlerts = await prisma.emergencyAlert.findMany({
      where: { incidentId: id },
    });

    await prisma.emergencyAlert.updateMany({
      where: { incidentId: id },
      data: { status: 'Resolved' },
    });

    for (const a of affectedAlerts) {
      emitRealtimeEvent('alert_updated', mapAlert({ ...a, status: 'Resolved' }));
    }

    const mappedIncident = mapIncident(updated);
    emitRealtimeEvent('incident_updated', mappedIncident);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Incident ${id} marked Resolved`,
      module: 'Incident Response',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.json({ incident: mappedIncident, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
