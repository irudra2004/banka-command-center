import { Router } from 'express';
import { prisma } from '../config/database';
import { mapAlert, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const alerts = await prisma.emergencyAlert.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(alerts.map(mapAlert));
  } catch (err) {
    next(err);
  }
});

router.put('/:id/acknowledge', async (req, res, next) => {
  try {
    const { actorName, actorRole } = req.body as { actorName?: string; actorRole?: string };
    const updated = await prisma.emergencyAlert.update({
      where: { id: req.params.id },
      data: { status: 'Acknowledged' },
    });

    const log = await recordAuditLog({
      user: actorName || 'Monitoring Officer',
      role: actorRole || 'District Administrator',
      action: `Alert ${req.params.id} acknowledged by ${actorName || 'Command Room'}`,
      module: 'Emergency Alert',
      status: 'SUCCESS',
    });

    res.json({ alert: mapAlert(updated), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/escalate', async (req, res, next) => {
  try {
    const { actorName, actorRole } = req.body as { actorName?: string; actorRole?: string };
    const updated = await prisma.emergencyAlert.update({
      where: { id: req.params.id },
      data: { severity: 'Critical' },
    });

    const log = await recordAuditLog({
      user: actorName || 'Monitoring Officer',
      role: actorRole || 'District Administrator',
      action: `Alert ${req.params.id} escalated to VVIP District Emergency Command`,
      module: 'Emergency Alert',
      status: 'WARNING',
    });

    res.json({ alert: mapAlert(updated), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
