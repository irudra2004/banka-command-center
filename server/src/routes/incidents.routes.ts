import { Router } from 'express';
import { prisma } from '../config/database';
import { mapIncident, mapAlert, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const incidents = await prisma.incident.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(incidents.map(mapIncident));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const body = req.body;
    const id = `INC-2026-${Math.floor(100 + Math.random() * 900)}`;
    const actor = body.actorName || body.reportedBy || 'Control Room';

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
        reportedBy: body.reportedBy || actor,
        reportedTime: body.reportedTime || 'Just now',
        assignedOfficerId: body.assignedOfficerId || null,
        assignedOfficerName: body.assignedOfficerName || null,
        responseTeamJson: JSON.stringify(Array.isArray(body.responseTeam) ? body.responseTeam : []),
        description: body.description || '',
        timelineJson: JSON.stringify(timeline),
      },
    });

    let createdAlert = null;
    if (body.severity === 'High' || body.severity === 'Critical') {
      const alertId = `ALERT-${Date.now().toString().slice(-4)}`;
      createdAlert = await prisma.emergencyAlert.create({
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
    }

    const log = await recordAuditLog({
      user: body.actorName || actor,
      role: body.actorRole || 'District Administrator',
      action: `Incident logged: [${body.category}] ${body.title}`,
      module: 'Incident Response',
      status: 'SUCCESS',
    });

    res.status(201).json({
      incident: mapIncident(created),
      alert: createdAlert ? mapAlert(createdAlert) : null,
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/dispatch', async (req, res, next) => {
  try {
    const { teamMembers, actorName, actorRole } = req.body as {
      teamMembers: string[];
      actorName?: string;
      actorRole?: string;
    };

    const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const currentTeam: string[] = JSON.parse(existing.responseTeamJson || '[]');
    const mergedTeam = [...new Set([...currentTeam, ...(teamMembers || [])])];

    const timeline = JSON.parse(existing.timelineJson || '[]');
    timeline.push({
      id: `TL-${Date.now()}`,
      time: 'Just now',
      action: `Response team deployed: ${(teamMembers || []).join(', ')}`,
      actor: actorName || 'Command Supervisor',
    });

    const updated = await prisma.incident.update({
      where: { id: req.params.id },
      data: {
        status: 'Team Dispatched',
        responseTeamJson: JSON.stringify(mergedTeam),
        timelineJson: JSON.stringify(timeline),
      },
    });

    const log = await recordAuditLog({
      user: actorName || 'Command Supervisor',
      role: actorRole || 'District Administrator',
      action: `Emergency response dispatched for incident ${req.params.id}`,
      module: 'Incident Response',
      status: 'SUCCESS',
    });

    res.json({ incident: mapIncident(updated), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/resolve', async (req, res, next) => {
  try {
    const { notes, actorName, actorRole } = req.body as {
      notes?: string;
      actorName?: string;
      actorRole?: string;
    };

    const existing = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const timeline = JSON.parse(existing.timelineJson || '[]');
    timeline.push({
      id: `TL-${Date.now()}`,
      time: 'Just now',
      action: notes
        ? `Incident marked Resolved: ${notes}`
        : 'Incident marked Resolved after on-ground clearance',
      actor: actorName || 'District Magistrate',
    });

    const updated = await prisma.incident.update({
      where: { id: req.params.id },
      data: {
        status: 'Resolved',
        timelineJson: JSON.stringify(timeline),
      },
    });

    await prisma.emergencyAlert.updateMany({
      where: { incidentId: req.params.id },
      data: { status: 'Resolved' },
    });

    const log = await recordAuditLog({
      user: actorName || 'District Magistrate',
      role: actorRole || 'District Administrator',
      action: `Incident ${req.params.id} marked Resolved`,
      module: 'Incident Response',
      status: 'SUCCESS',
    });

    res.json({ incident: mapIncident(updated), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
