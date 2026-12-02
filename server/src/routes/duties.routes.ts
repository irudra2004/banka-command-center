import { Router } from 'express';
import { prisma } from '../config/database';
import { mapDuty, mapPersonnel, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('duties:view'), async (_req, res, next) => {
  try {
    const duties = await prisma.dutyAssignment.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(duties.map(mapDuty));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('duties:write'), async (req, res, next) => {
  try {
    const body = req.body;
    const id = `DUTY-2026-${Math.floor(100 + Math.random() * 900)}`;

    const created = await prisma.dutyAssignment.create({
      data: {
        id,
        title: body.title,
        eventName: body.eventName,
        personnelId: body.personnelId,
        personnelName: body.personnelName,
        designation: body.designation,
        zoneId: body.zoneId,
        zoneName: body.zoneName,
        startTime: body.startTime,
        endTime: body.endTime,
        date: body.date,
        status: body.status || 'Active',
        instructions: body.instructions || '',
        checkpointsJson: JSON.stringify(body.checkpoints || []),
      },
    });

    const mappedDuty = mapDuty(created);
    emitRealtimeEvent('duty_created', mappedDuty);

    let updatedPersonnel = null;
    if (body.personnelId) {
      const existingPerson = await prisma.personnel.findUnique({
        where: { id: body.personnelId },
      });
      if (existingPerson) {
        updatedPersonnel = await prisma.personnel.update({
          where: { id: body.personnelId },
          data: {
            assignedDutyId: id,
            assignedDutyTitle: body.title,
            assignedZoneId: body.zoneId,
            assignedZoneName: body.zoneName,
            assignedEvent: body.eventName,
            dutyStatus: 'On Duty',
          },
        });
        emitRealtimeEvent('location_update', mapPersonnel(updatedPersonnel));
      }
    }

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Duty assignment created: ${body.title} for ${body.personnelName}`,
      module: 'Duty Assignment',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.status(201).json({
      duty: mappedDuty,
      personnel: updatedPersonnel ? mapPersonnel(updatedPersonnel) : null,
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('duties:write'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = req.body;
    const updated = await prisma.dutyAssignment.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.instructions !== undefined ? { instructions: body.instructions } : {}),
        ...(Array.isArray(body.checkpoints)
          ? { checkpointsJson: JSON.stringify(body.checkpoints) }
          : {}),
      },
    });
    const mappedDuty = mapDuty(updated);
    emitRealtimeEvent('duty_updated', mappedDuty);
    res.json(mappedDuty);
  } catch (err) {
    next(err);
  }
});

export default router;
