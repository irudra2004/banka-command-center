import { Router } from 'express';
import { prisma } from '../config/database';
import { mapPersonnel } from '../utils/mappers';
import { requirePermission } from '../middleware/auth.middleware';

const router = Router();

router.get('/', requirePermission('personnel:view'), async (_req, res, next) => {
  try {
    const list = await prisma.personnel.findMany({ orderBy: { id: 'asc' } });
    res.json(list.map(mapPersonnel));
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('personnel:view'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const officer = await prisma.personnel.findUnique({ where: { id } });
    if (!officer) return res.status(404).json({ error: 'Personnel not found' });
    res.json(mapPersonnel(officer));
  } catch (err) {
    next(err);
  }
});

router.put('/:id/location', requirePermission('personnel:update_location'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { lat, lng, address, batteryLevel, networkStatus, speedKmH, headingDeg } = req.body;
    const existing = await prisma.personnel.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Personnel not found' });

    const updated = await prisma.personnel.update({
      where: { id },
      data: {
        lat: typeof lat === 'number' ? lat : existing.lat,
        lng: typeof lng === 'number' ? lng : existing.lng,
        address: typeof address === 'string' ? address : existing.address,
        batteryLevel: typeof batteryLevel === 'number' ? batteryLevel : existing.batteryLevel,
        networkStatus: typeof networkStatus === 'string' ? networkStatus : existing.networkStatus,
        speedKmH: typeof speedKmH === 'number' ? speedKmH : existing.speedKmH,
        headingDeg: typeof headingDeg === 'number' ? headingDeg : existing.headingDeg,
        lastUpdate: 'Just now',
      },
    });

    await prisma.gpsLog.create({
      data: {
        personnelId: updated.id,
        lat: updated.lat,
        lng: updated.lng,
        speedKmH: updated.speedKmH,
        headingDeg: updated.headingDeg,
        batteryLevel: updated.batteryLevel,
        networkStatus: updated.networkStatus,
      },
    });

    res.json(mapPersonnel(updated));
  } catch (err) {
    next(err);
  }
});

router.put('/:id/status', requirePermission('duties:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { dutyStatus, locationStatus } = req.body;
    const updated = await prisma.personnel.update({
      where: { id },
      data: {
        ...(dutyStatus ? { dutyStatus } : {}),
        ...(locationStatus ? { locationStatus } : {}),
        lastUpdate: 'Just now',
      },
    });
    res.json(mapPersonnel(updated));
  } catch (err) {
    next(err);
  }
});

export default router;
