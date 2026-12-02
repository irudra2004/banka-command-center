import { Router } from 'express';
import { prisma } from '../config/database';
import { mapUser, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/users', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    res.json(users.map(mapUser));
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { userId, employeeId } = req.body as { userId?: string; employeeId?: string };

    let user = null;
    if (userId) {
      user = await prisma.user.findUnique({ where: { id: userId } });
    } else if (employeeId) {
      user = await prisma.user.findUnique({ where: { employeeId } });
    }

    if (!user) {
      return res.status(404).json({ error: 'Authorized user not found' });
    }

    const log = await recordAuditLog({
      user: user.name,
      role: user.role,
      action: `User logged in: ${user.name} (${user.role})`,
      module: 'Authentication',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({
      user: mapUser(user),
      auditLog: mapAuditLog(log),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const { userName, userRole } = req.body as { userName?: string; userRole?: string };
    let log = null;
    if (userName) {
      log = await recordAuditLog({
        user: userName,
        role: userRole || 'System',
        action: `User logged out: ${userName}`,
        module: 'Authentication',
        ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
        status: 'SUCCESS',
      });
    }
    res.json({ ok: true, auditLog: log ? mapAuditLog(log) : null });
  } catch (err) {
    next(err);
  }
});

router.post('/switch-role', async (req, res, next) => {
  try {
    const { userId } = req.body as { userId: string };
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User role not found' });
    }

    const log = await recordAuditLog({
      user: user.name,
      role: user.role,
      action: `Switched active view role to: ${user.role}`,
      module: 'Settings',
      ipDevice: req.ip || '10.24.1.10 (Banka NIC Intranet)',
      status: 'SUCCESS',
    });

    res.json({ user: mapUser(user), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
