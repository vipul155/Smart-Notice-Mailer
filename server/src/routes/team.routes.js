import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { databaseState } from '../lib/database.js';
import { demoStore, makeId } from '../lib/demoStore.js';
import { Team } from '../models/Team.js';

const router = Router();

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const teams = databaseState.connected
      ? await Team.find().populate('members', 'name email department').sort({ createdAt: -1 })
      : demoStore.teams.map((team) => ({
          ...team,
          members: team.members.map((id) => demoStore.users.find((user) => user._id === id)).filter(Boolean)
        }));
    res.json(teams);
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { name, description, members = [] } = req.body;
    if (!name) return res.status(400).json({ message: 'Team name is required' });

    const team = databaseState.connected
      ? await Team.create({ name, description, members, createdBy: req.user._id })
      : {
          _id: makeId('team'),
          name,
          description,
          members,
          createdBy: req.user._id,
          createdAt: new Date()
        };

    if (!databaseState.connected) demoStore.teams.push(team);
    res.status(201).json(team);
  } catch (error) {
    next(error);
  }
});

router.delete('/:teamId/members/:memberId', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { teamId, memberId } = req.params;

    if (databaseState.connected) {
      const team = await Team.findByIdAndUpdate(
        teamId,
        { $pull: { members: memberId } },
        { new: true }
      ).populate('members', 'name email department');

      if (!team) return res.status(404).json({ message: 'Team not found' });
      return res.json({ message: 'Member removed from team', team });
    }

    const team = demoStore.teams.find((item) => item._id === teamId);
    if (!team) return res.status(404).json({ message: 'Team not found' });
    team.members = team.members.filter((id) => id !== memberId);
    res.json({ message: 'Member removed from team', team });
  } catch (error) {
    next(error);
  }
});

export default router;
