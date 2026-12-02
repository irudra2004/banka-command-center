import { Router } from 'express';
import { prisma } from '../config/database';
import { mapAlert, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('alerts:view'), async (_req, res, next) => {
  try {
    const alerts = await prisma.emergencyAlert.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(alerts.map(mapAlert));
  } catch (err) {
    next(err);
  }
});

router.put('/:id/acknowledge', requirePermission('alerts:acknowledge'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const updated = await prisma.emergencyAlert.update({
      where: { id },
      data: { status: 'Acknowledged' },
    });

    const mappedAlert = mapAlert(updated);
    emitRealtimeEvent('alert_updated', mappedAlert);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Alert ${id} acknowledged by ${req.user!.name}`,
      module: 'Emergency Alert',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.json({ alert: mappedAlert, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/escalate', requirePermission('alerts:escalate'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const updated = await prisma.emergencyAlert.update({
      where: { id },
      data: { severity: 'Critical' },
    });

    const mappedAlert = mapAlert(updated);
    emitRealtimeEvent('alert_updated', mappedAlert);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Alert ${id} escalated to VVIP District Emergency Command`,
      module: 'Emergency Alert',
      ipDevice: req.ip || '10.24.1.10',
      status: 'WARNING',
    });

    res.json({ alert: mappedAlert, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
