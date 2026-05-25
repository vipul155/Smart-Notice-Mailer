import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getVapidPublicKey, savePushSubscription } from '../services/pushService.js';

const router = Router();

router.get('/public-key', (_req, res) => {
  res.json({ publicKey: getVapidPublicKey() });
});

router.post('/subscribe', requireAuth, async (req, res, next) => {
  try {
    await savePushSubscription(req.user._id, req.body);
    res.status(201).json({ message: 'Push subscription saved' });
  } catch (error) {
    next(error);
  }
});

export default router;
