import { Router } from 'express';
import { prisma } from '../config/database';
import { resetDatabaseToBaseline } from '../utils/seedData';
import { mapPersonnel, mapAlert, mapIncident, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import {
  emitRealtimeEvent,
  isSimulationActive,
  setServerSimulationActive,
} from '../realtime/socket';

const router = Router();

router.post('/simulation/toggle', requirePermission('demo:simulate'), async (req, res, next) => {
  try {
    const { active } = req.body as { active?: boolean };
    const nextState = typeof active === 'boolean' ? active : !isSimulationActive();
    setServerSimulationActive(nextState);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: nextState
        ? 'Real-Time Server GPS Telemetry Simulation Started'
        : 'Real-Time Server GPS Telemetry Simulation Paused',
      module: 'Live Tracking',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.json({ active: nextState, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.post('/reset', requirePermission('demo:simulate'), async (req, res, next) => {
  try {
    setServerSimulationActive(false);
    await resetDatabaseToBaseline();
    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: 'System database dataset restored to baseline',
      module: 'Settings',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });
    emitRealtimeEvent('baseline_reset', { resetBy: req.user!.name });
    res.json({ ok: true, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.post('/simulate-breach', requirePermission('demo:simulate'), async (req, res, next) => {
  try {
    const targetId = 'OFF-1042';
    const updatedPersonnel = await prisma.personnel.update({
      where: { id: targetId },
      data: {
        dutyStatus: 'Outside Duty Zone',
        locationStatus: 'Violated (+350m)',
        distanceFromAssignedZone: 480,
        lat: 24.7645,
        lng: 86.8335,
        address: 'NH-333 Northern Deviation (+480m from Zone Perimeter)',
        lastUpdate: 'Just now',
      },
    });

    const alert = await prisma.emergencyAlert.create({
      data: {
        id: `ALERT-${Date.now().toString().slice(-4)}`,
        title: 'CRITICAL ALERT: Live Geofence Boundary Breach',
        type: 'Geofence Breach',
        severity: 'Critical',
        location: 'NH-333 Northern Deviation, Katoria Outer Belt',
        lat: 24.7645,
        lng: 86.8335,
        time: 'Just now',
        reportingOfficer: 'Automated Geofence Radar',
        personnelId: targetId,
        status: 'Unacknowledged',
        details:
          'Officer Insp. Rajesh Kumar Singh has exceeded the 100m geofence tolerance buffer by 480 meters. Supervisor action required.',
      },
    });

    const mappedPersonnel = mapPersonnel(updatedPersonnel);
    const mappedAlert = mapAlert(alert);

    emitRealtimeEvent('location_update', mappedPersonnel);
    emitRealtimeEvent('alert_created', mappedAlert);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: 'Simulated geofence breach detected for Insp. Rajesh Kumar Singh (+480m)',
      module: 'Geofencing',
      ipDevice: req.ip || '10.24.1.10',
      status: 'WARNING',
    });

    res.json({
      personnel: mappedPersonnel,
      alert: mappedAlert,
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/simulate-incident', requirePermission('demo:simulate'), async (req, res, next) => {
  try {
    const incId = `INC-2026-${Math.floor(100 + Math.random() * 900)}`;
    const incident = await prisma.incident.create({
      data: {
        id: incId,
        title: 'Water Cordon Overcrowding at Papaharini Sarovar',
        category: 'Crowd Management',
        severity: 'High',
        status: 'Reported',
        lat: 24.8105,
        lng: 87.0255,
        address: 'Papaharini Lake South Pier, Mandar Hill Precinct',
        zoneId: 'ZONE-02',
        zoneName: 'Mandar Hill Pilgrimage & Fair Precinct',
        reportedBy: 'SI Manoj Pandey (OFF-1055)',
        reportedTime: 'Just now',
        responseTeamJson: JSON.stringify(['SDRF Rescue Squad-1', 'Bousi Police Post']),
        description:
          'Devotee surge along wooden barriers at sacred water bank. Reinforcement needed to control single-file bathing.',
        timelineJson: JSON.stringify([
          {
            id: `TL-${Date.now()}`,
            time: 'Just now',
            action: 'Emergency reported via Mobile Telemetry',
            actor: 'SI Manoj Pandey',
          },
        ]),
      },
    });

    const alert = await prisma.emergencyAlert.create({
      data: {
        id: `ALERT-${Date.now().toString().slice(-4)}`,
        title: `URGENT INCIDENT: ${incident.title}`,
        type: 'Critical Incident',
        severity: 'Critical',
        location: incident.address,
        lat: incident.lat,
        lng: incident.lng,
        time: 'Just now',
        reportingOfficer: incident.reportedBy,
        incidentId: incId,
        status: 'Unacknowledged',
        details: incident.description,
      },
    });

    const mappedIncident = mapIncident(incident);
    const mappedAlert = mapAlert(alert);

    emitRealtimeEvent('incident_created', mappedIncident);
    emitRealtimeEvent('alert_created', mappedAlert);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Simulated incident reported: ${incident.title} at ${incident.address}`,
      module: 'Incident Response',
      ipDevice: req.ip || '10.24.1.10',
      status: 'WARNING',
    });

    res.json({
      incident: mappedIncident,
      alert: mappedAlert,
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
