import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { upload } from '../lib/upload.js';
import { databaseState } from '../lib/database.js';
import { demoStore, makeId } from '../lib/demoStore.js';
import { Notice } from '../models/Notice.js';
import { Team } from '../models/Team.js';
import { User } from '../models/User.js';
import { generateAiSummary } from '../services/aiService.js';
import { sendNoticeEmail } from '../services/emailService.js';
import { notifyUsers } from '../services/pushService.js';

const router = Router();

function mapUploadedFiles(files) {
  return (files || []).map((file) => ({
    originalName: file.originalname,
    storedName: file.filename,
    path: file.path,
    mimetype: file.mimetype,
    size: file.size
  }));
}

async function resolveRecipients({ audience, teamId }) {
  if (databaseState.connected) {
    if (audience === 'team' && teamId) {
      const team = await Team.findById(teamId).populate('members', 'name email');
      return team?.members || [];
    }
    return User.find().select('name email');
  }

  if (audience === 'team' && teamId) {
    const team = demoStore.teams.find((item) => item._id === teamId);
    return (team?.members || []).map((id) => demoStore.users.find((user) => user._id === id)).filter(Boolean);
  }
  return demoStore.users;
}

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const notices = databaseState.connected
      ? await Notice.find().populate('createdBy', 'name email').populate('team', 'name').sort({ createdAt: -1 })
      : demoStore.notices
          .map((notice) => ({
            ...notice,
            createdBy: demoStore.users.find((user) => user._id === notice.createdBy),
            team: demoStore.teams.find((team) => team._id === notice.team)
          }))
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(notices);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const notice = databaseState.connected
      ? await Notice.findById(req.params.id).populate('createdBy', 'name email').populate('team', 'name')
      : demoStore.notices.find((item) => item._id === req.params.id);

    if (!notice) return res.status(404).json({ message: 'Notice not found' });
    res.json(notice);
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, requireAdmin, upload.array('attachments', 5), async (req, res, next) => {
  try {
    const { title, content, audience = 'organization', team, priority = 'normal' } = req.body;
    if (!title || !content) {
      return res.status(400).json({ message: 'Title and content are required' });
    }

    const attachments = mapUploadedFiles(req.files);
    const aiSummary = await generateAiSummary({ title, content, attachments });
    const recipients = await resolveRecipients({ audience, teamId: team });
    const recipientIds = recipients.map((user) => user._id);

    let notice;
    const noticePayload = {
      title,
      content,
      audience,
      team: audience === 'team' ? team : null,
      priority: aiSummary.priority || priority,
      attachments,
      aiSummary,
      recipients: recipientIds,
      createdBy: req.user._id,
      createdAt: new Date()
    };

    if (databaseState.connected) {
      notice = await Notice.create(noticePayload);
    } else {
      notice = { _id: makeId('notice'), ...noticePayload };
      demoStore.notices.push(notice);
    }

    await sendNoticeEmail({ notice, recipients, senderName: req.user.name });
    await notifyUsers(recipientIds, {
      title: notice.title,
      body: notice.aiSummary?.summary || notice.content.slice(0, 120),
      url: '/notices'
    });

    res.status(201).json(notice);
  } catch (error) {
    next(error);
  }
});

export default router;
