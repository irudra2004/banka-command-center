import { Router } from 'express';
import { prisma } from '../config/database';
import { mapAlert, mapGeofence, mapPersonnel } from '../utils/mappers';
import { requirePermission } from '../middleware/auth.middleware';
import { evaluateGeofence } from '../utils/geofence';
import { emitRealtimeEvent } from '../realtime/socket';
import { recordAuditLog } from '../utils/audit';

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

    const nextLat = typeof lat === 'number' ? lat : existing.lat;
    const nextLng = typeof lng === 'number' ? lng : existing.lng;
    const nextBattery = typeof batteryLevel === 'number' ? batteryLevel : existing.batteryLevel;
    const nextNetwork = typeof networkStatus === 'string' ? networkStatus : existing.networkStatus;
    const nextSpeed = typeof speedKmH === 'number' ? speedKmH : existing.speedKmH;
    const nextHeading = typeof headingDeg === 'number' ? headingDeg : existing.headingDeg;
    const nextAddress = typeof address === 'string' ? address : existing.address;

    let dutyStatus = existing.dutyStatus;
    let locationStatus = existing.locationStatus;
    let distanceFromAssignedZone = existing.distanceFromAssignedZone;
    let generatedAlert = null;

    // Server-side Point-in-Polygon geofence boundary evaluation
    const zone = await prisma.geofenceZone.findUnique({
      where: { id: existing.assignedZoneId },
    });

    if (zone && existing.dutyStatus !== 'Emergency') {
      const coords: [number, number][] = JSON.parse(zone.coordinatesJson || '[]');
      const evalResult = evaluateGeofence({
        lat: nextLat,
        lng: nextLng,
        zoneType: zone.type,
        coordinates: coords,
        centerLat: zone.centerLat,
        centerLng: zone.centerLng,
        radiusMeters: zone.radiusMeters,
        toleranceBufferMeters: zone.toleranceBufferMeters,
      });

      distanceFromAssignedZone = evalResult.distanceMeters;

      if (evalResult.breached) {
        const wasAlreadyBreached = existing.dutyStatus === 'Outside Duty Zone';
        dutyStatus = 'Outside Duty Zone';
        locationStatus = 'Violated (+350m)';

        if (!wasAlreadyBreached) {
          const updatedZone = await prisma.geofenceZone.update({
            where: { id: zone.id },
            data: { status: 'Violated' },
          });
          emitRealtimeEvent('geofence_updated', mapGeofence(updatedZone));

          const alert = await prisma.emergencyAlert.create({
            data: {
              id: `ALERT-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
              title: `CRITICAL ALERT: Live Geofence Breach — ${existing.name}`,
              type: 'Geofence Breach',
              severity: 'Critical',
              location: nextAddress,
              lat: nextLat,
              lng: nextLng,
              time: 'Just now',
              reportingOfficer: 'Automated Geofence Radar',
              personnelId: existing.id,
              status: 'Unacknowledged',
              details: `${existing.name} moved ${evalResult.distanceMeters}m outside ${zone.name} (tolerance: ${zone.toleranceBufferMeters}m).`,
            },
          });
          generatedAlert = mapAlert(alert);
          emitRealtimeEvent('alert_created', generatedAlert);

          await recordAuditLog({
            user: 'Automated Geofence Radar',
            role: 'Automated Daemon',
            action: `Geofence breach detected for ${existing.name} (+${evalResult.distanceMeters}m)`,
            module: 'Geofencing',
            ipDevice: req.ip || '10.24.1.42',
            status: 'WARNING',
          });
        }
      } else if (evalResult.insideZone) {
        if (dutyStatus === 'Outside Duty Zone' || dutyStatus === 'Offline') {
          dutyStatus = 'On Duty';
        }
        locationStatus = 'Inside Zone';
        distanceFromAssignedZone = 0;
      }
    }

    const updated = await prisma.personnel.update({
      where: { id },
      data: {
        lat: nextLat,
        lng: nextLng,
        address: nextAddress,
        batteryLevel: nextBattery,
        networkStatus: nextNetwork,
        speedKmH: nextSpeed,
        headingDeg: nextHeading,
        dutyStatus,
        locationStatus,
        distanceFromAssignedZone,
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

    const mapped = mapPersonnel(updated);
    emitRealtimeEvent('location_update', mapped);

    res.json({
      personnel: mapped,
      geofenceBreached: dutyStatus === 'Outside Duty Zone',
      alert: generatedAlert,
    });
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
    const mapped = mapPersonnel(updated);
    emitRealtimeEvent('location_update', mapped);
    res.json(mapped);
  } catch (err) {
    next(err);
  }
});

export default router;
