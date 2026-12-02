import { Router } from 'express';
import { prisma } from '../config/database';
import { mapVideoFeed } from '../utils/mappers';
import { requirePermission } from '../middleware/auth.middleware';
import { emitRealtimeEvent } from '../realtime/socket';

const router = Router();

router.get('/', requirePermission('video:view'), async (_req, res, next) => {
  try {
    const feeds = await prisma.videoFeed.findMany({ orderBy: { id: 'asc' } });
    res.json(feeds.map(mapVideoFeed));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('settings:manage'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { status, bitrate, fps } = req.body;
    const updated = await prisma.videoFeed.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(bitrate ? { bitrate } : {}),
        ...(typeof fps === 'number' ? { fps } : {}),
      },
    });
    const mapped = mapVideoFeed(updated);
    emitRealtimeEvent('video_feed_updated', mapped);
    res.json(mapped);
  } catch (err) {
    next(err);
  }
});

export default router;
