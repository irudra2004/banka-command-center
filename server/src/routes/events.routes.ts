import { Router } from 'express';
import { prisma } from '../config/database';
import { mapEvent, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const events = await prisma.systemEvent.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(events.map(mapEvent));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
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

    const log = await recordAuditLog({
      user: body.actorName || 'Command Supervisor',
      role: body.actorRole || 'District Administrator',
      action: `New major operation added: ${created.name}`,
      module: 'Settings',
      status: 'SUCCESS',
    });

    res.status(201).json({ event: mapEvent(created), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const body = req.body;
    const updated = await prisma.systemEvent.update({
      where: { id: req.params.id },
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
    res.json(mapEvent(updated));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await prisma.systemEvent.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
