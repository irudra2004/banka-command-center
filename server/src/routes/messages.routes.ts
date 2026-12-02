import { Router } from 'express';
import { prisma } from '../config/database';
import { mapMessage, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('communication:view'), async (_req, res, next) => {
  try {
    const messages = await prisma.chatMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(messages.map(mapMessage));
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('communication:send'), async (req, res, next) => {
  try {
    const { recipientGroup, text, isUrgent } = req.body;
    const id = `MSG-${Date.now().toString().slice(-6)}`;

    const created = await prisma.chatMessage.create({
      data: {
        id,
        senderId: req.user!.userId,
        senderName: req.user!.name,
        senderRole: req.user!.role,
        recipientGroup: recipientGroup || 'All Personnel',
        text,
        timestamp: 'Just now',
        isUrgent: Boolean(isUrgent ?? true),
      },
    });

    const mappedMsg = mapMessage(created);
    emitRealtimeEvent('message_created', mappedMsg);

    const log = await recordAuditLog({
      user: req.user!.name,
      role: req.user!.role,
      action: `Emergency broadcast transmitted to ${recipientGroup}: "${String(text).slice(0, 40)}..."`,
      module: 'Communication',
      ipDevice: req.ip || '10.24.1.10',
      status: 'SUCCESS',
    });

    res.status(201).json({ message: mappedMsg, auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
