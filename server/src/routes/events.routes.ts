import { Router } from 'express';
import { prisma } from '../config/database';
import { mapEvent, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('events:view'), async (_req, res, next) => {
  try {
    const events = await prisma.systemEvent.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(events.map(mapEvent));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('events:write'), async (req, res, next) => {
  try {
    const body = req.body;
    const count = await prisma.systemEvent.count();
    const id = `EVT-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;

    const created = await prisma.systemEvent.create({
      data: {
        id,
        name: body.name,
        date: body.date || 'Upcoming Schedule',
        location: body.location || 'Banka District Administrative Area',
        expectedCrowd: body.expectedCrowd || '50,000+ Attendees',
        deployedPersonnelCount: Number(body.deployedPersonnelCount ?? 0),
        activeIncidentsCount: Number(body.activeIncidentsCount ?? 0),
        status: body.status || 'Active',
        dutyZonesJson: JSON.stringify(Array.isArray(body.dutyZones) ? body.dutyZones : ['ZONE-01']),
        securityLevel: body.securityLevel || 'Heightened',
      },
    });

    const mappedEvent = mapEvent(created);
    emitRealtimeEvent('event_created', mappedEvent);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `New major operation added: ${created.name}`,
      module: 'Settings',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.status(201).json({ event: mappedEvent, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('events:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = req.body;
    const updated = await prisma.systemEvent.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.date ? { date: body.date } : {}),
        ...(body.location ? { location: body.location } : {}),
        ...(body.expectedCrowd ? { expectedCrowd: body.expectedCrowd } : {}),
        ...(body.status ? { status: body.status } : {}),
        ...(body.securityLevel ? { securityLevel: body.securityLevel } : {}),
        ...(Array.isArray(body.dutyZones) ? { dutyZonesJson: JSON.stringify(body.dutyZones) } : {}),
      },
    });
    const mappedEvent = mapEvent(updated);
    emitRealtimeEvent('event_updated', mappedEvent);
    res.json(mappedEvent);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('events:delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.systemEvent.delete({ where: { id } });
    emitRealtimeEvent('event_deleted', { id });
    await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Deleted event operation ${id}`,
      module: 'Settings',
      ipDevice: req.ip || '10.24.1.10',
      status: 'WARNING',
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
