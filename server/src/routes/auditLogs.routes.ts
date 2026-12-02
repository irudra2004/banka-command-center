import { Router } from 'express';
import { prisma } from '../config/database';
import { mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';

const router = Router();

router.get('/', requirePermission('audit:view'), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(logs.map(mapAuditLog));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('settings:manage'), async (req, res, next) => {
  try {
    const { action, module, status } = req.body;
    const created = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action,
      module: module || 'Settings',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: status || 'SUCCESS',
    });
    res.status(201).json(mapAuditLog(created));
  } catch (err) {
    next(err);
  }
});

export default router;
