import { Router } from 'express';
import { prisma } from '../config/database';
import { mapMessage, mapAuditLog } from '../utils/mappers';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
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

router.post('/', async (req, res, next) => {
  try {
    const { senderId, senderName, senderRole, recipientGroup, text, isUrgent } = req.body;
    const id = `MSG-${Date.now().toString().slice(-6)}`;

    const created = await prisma.chatMessage.create({
      data: {
        id,
        senderId: senderId || 'USR-001',
        senderName: senderName || 'DM Banka',
        senderRole: senderRole || 'District Administrator',
        recipientGroup: recipientGroup || 'All Personnel',
        text,
        timestamp: 'Just now',
        isUrgent: Boolean(isUrgent ?? true),
      },
    });

    const log = await recordAuditLog({
      user: senderName || 'DM Banka',
      role: senderRole || 'District Administrator',
      action: `Emergency broadcast transmitted to ${recipientGroup}: "${String(text).slice(0, 40)}..."`,
      module: 'Communication',
      status: 'SUCCESS',
    });

    res.status(201).json({ message: mapMessage(created), auditLog: mapAuditLog(log) });
  } catch (err) {
    next(err);
  }
});

export default router;
