import { Router } from 'express';
import { prisma } from '../config/database';
import { mapGeofence, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('geofences:view'), async (_req, res, next) => {
  try {
    const zones = await prisma.geofenceZone.findMany({ orderBy: { id: 'asc' } });
    res.json(zones.map(mapGeofence));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('geofences:write'), async (req, res, next) => {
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

    const mappedZone = mapGeofence(created);
    emitRealtimeEvent('geofence_created', mappedZone);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Geofence boundary defined: ${created.name}`,
      module: 'Geofencing',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.status(201).json({ geofence: mappedZone, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('geofences:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = req.body;
    const existing = await prisma.geofenceZone.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Geofence not found' });

    const updated = await prisma.geofenceZone.update({
      where: { id },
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

    const mappedZone = mapGeofence(updated);
    emitRealtimeEvent('geofence_updated', mappedZone);
    res.json(mappedZone);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('geofences:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.geofenceZone.delete({ where: { id } });
    emitRealtimeEvent('geofence_deleted', { id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
