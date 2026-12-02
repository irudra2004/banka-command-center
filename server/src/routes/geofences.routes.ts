import { Router } from 'express';
import { prisma } from '../config/database';
import { mapGeofence, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const zones = await prisma.geofenceZone.findMany({ orderBy: { id: 'asc' } });
    res.json(zones.map(mapGeofence));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const body = req.body;
    const count = await prisma.geofenceZone.count();
    const id = `ZONE-${String(count + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;

    const center: [number, number] = Array.isArray(body.center) ? body.center : [24.886, 86.924];
    const coordinates = Array.isArray(body.coordinates) ? body.coordinates : [];

    const created = await prisma.geofenceZone.create({
      data: {
        id,
        name: body.name,
        type: body.type || 'polygon',
        coordinatesJson: JSON.stringify(coordinates),
        centerLat: center[0],
        centerLng: center[1],
        radiusMeters: typeof body.radiusMeters === 'number' ? body.radiusMeters : null,
        color: body.color || '#3b82f6',
        status: body.status || 'Active',
        assignedPersonnelCount: Number(body.assignedPersonnelCount ?? 0),
        toleranceBufferMeters: Number(body.toleranceBufferMeters ?? 100),
        activeEvent: body.activeEvent || 'General Administration',
        riskLevel: body.riskLevel || 'Normal',
        description: body.description || '',
      },
    });

    const log = await recordAuditLog({
      user: body.actorName || 'Command Supervisor',
      role: body.actorRole || 'District Administrator',
      action: `Geofence boundary defined: ${created.name}`,
      module: 'Geofencing',
      status: 'SUCCESS',
    });

    res.status(201).json({ geofence: mapGeofence(created), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const body = req.body;
    const existing = await prisma.geofenceZone.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Geofence not found' });

    const updated = await prisma.geofenceZone.update({
      where: { id: req.params.id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.status ? { status: body.status } : {}),
        ...(body.riskLevel ? { riskLevel: body.riskLevel } : {}),
        ...(typeof body.toleranceBufferMeters === 'number'
          ? { toleranceBufferMeters: body.toleranceBufferMeters }
          : {}),
        ...(Array.isArray(body.coordinates)
          ? { coordinatesJson: JSON.stringify(body.coordinates) }
          : {}),
      },
    });

    res.json(mapGeofence(updated));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await prisma.geofenceZone.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
