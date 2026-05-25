import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { databaseState } from '../lib/database.js';
import { demoStore, makeId } from '../lib/demoStore.js';
import { User } from '../models/User.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { sendOtpEmail } from '../services/emailService.js';
import { sanitizeUser, signToken } from '../services/tokenService.js';

const router = Router();
const otpTtlMinutes = 10;

function createOtp() {
  return crypto.randomInt(100000, 999999).toString();
}

function getOtpExpiry() {
  return new Date(Date.now() + otpTtlMinutes * 60 * 1000);
}

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, department, requestedRole = 'member' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    if (!['admin', 'member'].includes(requestedRole)) {
      return res.status(400).json({ message: 'Invalid requested role' });
    }

    const normalizedEmail = email.toLowerCase();
    const passwordHash = await bcrypt.hash(password, 10);
    const otp = createOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const otpExpiresAt = getOtpExpiry();
    let user;

    if (databaseState.connected) {
      const exists = await User.findOne({ email: normalizedEmail, status: { $ne: 'rejected' } });
      if (exists && exists.status !== 'email_unverified') {
        return res.status(409).json({ message: 'An active account or approval request already exists for this email' });
      }
      if (exists) {
        exists.name = name;
        exists.passwordHash = passwordHash;
        exists.department = department;
        exists.role = 'member';
        exists.requestedRole = requestedRole;
        exists.status = 'email_unverified';
        exists.otpHash = otpHash;
        exists.otpExpiresAt = otpExpiresAt;
        user = await exists.save();
      } else {
        user = await User.create({
          name,
          email: normalizedEmail,
          passwordHash,
          department,
          role: 'member',
          requestedRole,
          status: 'email_unverified',
          otpHash,
          otpExpiresAt
        });
      }
    } else {
      const exists = demoStore.users.find((item) => item.email === normalizedEmail && item.status !== 'rejected');
      if (exists && exists.status !== 'email_unverified') {
        return res.status(409).json({ message: 'An active account or approval request already exists for this email' });
      }
      if (exists) {
        Object.assign(exists, {
          name,
          passwordHash,
          department,
          role: 'member',
          requestedRole,
          status: 'email_unverified',
          otpHash,
          otpExpiresAt
        });
        user = exists;
      } else {
        user = {
          _id: makeId('user'),
          name,
          email: normalizedEmail,
          passwordHash,
          department,
          role: 'member',
          requestedRole,
          status: 'email_unverified',
          otpHash,
          otpExpiresAt,
          createdAt: new Date()
        };
        demoStore.users.push(user);
      }
    }

    await sendOtpEmail({ email: normalizedEmail, name, otp });

    res.status(201).json({
      message: 'OTP sent to your email. Verify it to complete registration.',
      user: sanitizeUser(user)
    });
  } catch (error) {
    next(error);
  }
});

router.post('/verify-otp', async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const normalizedEmail = email?.toLowerCase();
    if (!normalizedEmail || !otp) {
      return res.status(400).json({ message: 'Email and OTP are required' });
    }

    const user = databaseState.connected
      ? await User.findOne({ email: normalizedEmail, status: 'email_unverified' })
      : demoStore.users.find((item) => item.email === normalizedEmail && item.status === 'email_unverified');

    if (!user) {
      return res.status(404).json({ message: 'No email verification request found' });
    }
    if (!user.otpExpiresAt || new Date(user.otpExpiresAt).getTime() < Date.now()) {
      return res.status(400).json({ message: 'OTP expired. Please register again to receive a new OTP' });
    }
    if (!(await bcrypt.compare(otp, user.otpHash || ''))) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    const wantsAdmin = user.requestedRole === 'admin';
    user.status = wantsAdmin ? 'pending' : 'approved';
    user.role = wantsAdmin ? 'member' : 'member';
    user.otpHash = '';
    user.otpExpiresAt = null;
    if (databaseState.connected) await user.save();

    res.json({
      message: wantsAdmin
        ? 'Email verified. Your admin request is waiting for approval from an existing admin.'
        : 'Email verified. You can now login.',
      user: sanitizeUser(user)
    });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email?.toLowerCase();
    const candidates = databaseState.connected
      ? await User.find({ email: normalizedEmail, status: { $ne: 'rejected' } })
      : demoStore.users.filter((item) => item.email === normalizedEmail && item.status !== 'rejected');

    let user = null;
    for (const candidate of candidates) {
      if (await bcrypt.compare(password || '', candidate.passwordHash)) {
        user = candidate;
        break;
      }
    }

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status !== 'approved') {
      const message = user.status === 'email_unverified'
        ? 'Please verify your email OTP before login'
        : 'Your admin request is waiting for approval';
      return res.status(403).json({ message });
    }

    res.json({ token: signToken(user), user: sanitizeUser(user) });
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.get('/users', requireAuth, async (_req, res, next) => {
  try {
    const users = databaseState.connected
      ? await User.find({ status: 'approved' }).select('-passwordHash').sort({ createdAt: -1 })
      : demoStore.users.filter((user) => user.status === 'approved').map(sanitizeUser);
    res.json(users);
  } catch (error) {
    next(error);
  }
});

router.get('/pending-users', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const users = databaseState.connected
      ? await User.find({ status: 'pending' }).select('-passwordHash').sort({ createdAt: -1 })
      : demoStore.users.filter((user) => user.status === 'pending').map(sanitizeUser);
    res.json(users);
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/approve', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    let user;
    if (databaseState.connected) {
      user = await User.findById(req.params.id);
      if (user) {
        user.status = 'approved';
        user.role = user.requestedRole || 'member';
        await user.save();
        user = sanitizeUser(user);
      }
    } else {
      user = demoStore.users.find((item) => item._id === req.params.id);
      if (user) {
        user.status = 'approved';
        user.role = user.requestedRole || 'member';
      }
      user = user ? sanitizeUser(user) : null;
    }

    if (!user) return res.status(404).json({ message: 'User request not found' });
    res.json({ message: 'User approved', user });
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/reject', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    let user;
    if (databaseState.connected) {
      user = await User.findByIdAndUpdate(
        req.params.id,
        { status: 'rejected' },
        { new: true }
      ).select('-passwordHash');
    } else {
      user = demoStore.users.find((item) => item._id === req.params.id);
      if (user) user.status = 'rejected';
      user = user ? sanitizeUser(user) : null;
    }

    if (!user) return res.status(404).json({ message: 'User request not found' });
    res.json({ message: 'User rejected', user });
  } catch (error) {
    next(error);
  }
});

export default router;
