import { Router } from 'express';
import { prisma } from '../config/database';
import { mapVideoFeed } from '../utils/mappers';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const feeds = await prisma.videoFeed.findMany({ orderBy: { id: 'asc' } });
    res.json(feeds.map(mapVideoFeed));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { status, bitrate, fps } = req.body;
    const updated = await prisma.videoFeed.update({
      where: { id: req.params.id },
      data: {
        ...(status ? { status } : {}),
        ...(bitrate ? { bitrate } : {}),
        ...(typeof fps === 'number' ? { fps } : {}),
      },
    });
    res.json(mapVideoFeed(updated));
  } catch (err) {
    next(err);
  }
});

export default router;
