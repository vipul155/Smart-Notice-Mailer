import bcrypt from 'bcryptjs';
import { databaseState } from './database.js';
import { Team } from '../models/Team.js';
import { User } from '../models/User.js';

export const demoStore = {
  users: [],
  teams: [],
  notices: [],
  pushSubscriptions: []
};

export function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

const sharedRecipientEmail = 'zilagurgaon@gmail.com';

function getDepartmentSeed() {
  return [
    {
      name: 'Human Resources',
      description: 'HR notices, onboarding updates, policies, and employee coordination',
      members: [
        ['Ananya Sharma', 'HR'],
        ['Rohit Mehra', 'HR'],
        ['Kavya Bansal', 'HR']
      ]
    },
    {
      name: 'Management',
      description: 'Leadership announcements, approvals, strategy, and organization-wide decisions',
      members: [
        ['Vikram Malhotra', 'Management'],
        ['Neha Sood', 'Management'],
        ['Arjun Khanna', 'Management']
      ]
    },
    {
      name: 'Development Team',
      description: 'Frontend, backend, API, database, and release engineering notices',
      members: [
        ['Aarav Gupta', 'Development'],
        ['Ishita Rao', 'Development'],
        ['Kabir Singh', 'Development'],
        ['Meera Nair', 'Development']
      ]
    },
    {
      name: 'QA Team',
      description: 'Testing cycles, bug triage, release validation, and quality reports',
      members: [
        ['Sanya Kapoor', 'Quality Assurance'],
        ['Devansh Verma', 'Quality Assurance'],
        ['Riya Chawla', 'Quality Assurance']
      ]
    },
    {
      name: 'Design Team',
      description: 'UI/UX reviews, prototype handoffs, brand assets, and design feedback',
      members: [
        ['Tara Joshi', 'Design'],
        ['Nikhil Arora', 'Design'],
        ['Priya Menon', 'Design']
      ]
    },
    {
      name: 'Finance',
      description: 'Budget approvals, reimbursements, invoices, and payment notices',
      members: [
        ['Sameer Ahuja', 'Finance'],
        ['Lavanya Iyer', 'Finance']
      ]
    }
  ];
}

export async function ensureDemoData() {
  if (databaseState.connected) {
    await ensureMongoDemoData();
    return;
  }

  if (demoStore.users.length > 0) return;

  const adminId = makeId('user');
  const passwordHash = await bcrypt.hash('password123', 10);
  const createdAt = new Date();
  const departments = getDepartmentSeed();

  demoStore.users.push(
    {
      _id: adminId,
      name: 'Project Admin',
      email: 'admin@smartnotice.ai',
      passwordHash,
      role: 'admin',
      requestedRole: 'admin',
      department: 'Administration',
      status: 'approved',
      createdAt
    }
  );

  departments.forEach((department) => {
    const memberIds = department.members.map(([name, memberDepartment]) => {
      const member = {
        _id: makeId('user'),
        name,
        email: sharedRecipientEmail,
        passwordHash,
        role: 'member',
        requestedRole: 'member',
        department: memberDepartment,
        status: 'approved',
        createdAt
      };
      demoStore.users.push(member);
      return member._id;
    });

    demoStore.teams.push({
      _id: makeId('team'),
      name: department.name,
      description: department.description,
      members: memberIds,
      createdBy: adminId,
      createdAt
    });
  });
}

async function ensureMongoDemoData() {
  await User.updateMany({ status: { $exists: false } }, { $set: { status: 'approved' } });
  await User.updateMany({ requestedRole: { $exists: false } }, [{ $set: { requestedRole: '$role' } }]);
  const existingAdmin = await User.findOne({ email: 'admin@smartnotice.ai' });
  if (existingAdmin) {
    if (existingAdmin.status !== 'approved') {
      existingAdmin.status = 'approved';
      await existingAdmin.save();
    }
    await ensureMongoTeams(existingAdmin);
    return;
  }

  await dropLegacyUniqueEmailIndex();

  const passwordHash = await bcrypt.hash('password123', 10);
  const admin = await User.create({
    name: 'Project Admin',
    email: 'admin@smartnotice.ai',
    passwordHash,
    role: 'admin',
    requestedRole: 'admin',
    department: 'Administration',
    status: 'approved'
  });

  await ensureMongoTeams(admin);
}

async function ensureMongoTeams(admin) {
  const departments = getDepartmentSeed();
  const passwordHash = await bcrypt.hash('password123', 10);

  for (const department of departments) {
    const existingTeam = await Team.findOne({ name: department.name });
    if (existingTeam) continue;

    const members = [];
    for (const [name, memberDepartment] of department.members) {
      const member = await User.create({
        name,
        email: sharedRecipientEmail,
        passwordHash,
        role: 'member',
        requestedRole: 'member',
        department: memberDepartment,
        status: 'approved'
      });
      members.push(member._id);
    }

    await Team.create({
      name: department.name,
      description: department.description,
      members,
      createdBy: admin._id
    });
  }
}

async function dropLegacyUniqueEmailIndex() {
  try {
    const indexes = await User.collection.indexes();
    const emailIndex = indexes.find((index) => index.name === 'email_1' && index.unique);
    if (emailIndex) {
      await User.collection.dropIndex('email_1');
      console.log('Dropped legacy unique email index for shared demo recipient emails.');
    }
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') {
      console.warn('Could not inspect/drop email index:', error.message);
    }
  }
}
