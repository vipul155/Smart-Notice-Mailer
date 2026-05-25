import jwt from 'jsonwebtoken';
import { databaseState } from '../lib/database.js';
import { demoStore } from '../lib/demoStore.js';
import { User } from '../models/User.js';

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Authentication required' });

    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret');
    const user = databaseState.connected
      ? await User.findById(payload.id).select('-passwordHash')
      : demoStore.users.find((item) => item._id === payload.id);

    if (!user) return res.status(401).json({ message: 'Invalid session' });
    if (user.status && user.status !== 'approved') {
      return res.status(403).json({ message: 'Account is waiting for admin approval' });
    }
    req.user = user;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}
