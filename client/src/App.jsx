import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Users
} from 'lucide-react';
import { api, setAuthToken } from './api';

const initialNoticeForm = {
  title: '',
  content: '',
  audience: 'organization',
  team: '',
  priority: 'normal',
  attachments: []
};

function App() {
  const [token, setToken] = useState(localStorage.getItem('smart_notice_token') || '');
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    name: '',
    email: 'admin@smartnotice.ai',
    password: 'password123',
    department: 'Administration',
    requestedRole: 'member',
    otp: ''
  });
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [notices, setNotices] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [noticeForm, setNoticeForm] = useState(initialNoticeForm);
  const [teamForm, setTeamForm] = useState({ name: '', description: '', members: [] });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setAuthToken(token);
    if (token) {
      localStorage.setItem('smart_notice_token', token);
      hydrate();
    } else {
      localStorage.removeItem('smart_notice_token');
    }
  }, [token]);

  async function hydrate() {
    try {
      const me = await api.get('/api/auth/me');
      setUser(me.data.user);
      await refreshData();
    } catch {
      setToken('');
      setUser(null);
    }
  }

  async function refreshData() {
    const [noticeResponse, teamResponse, userResponse] = await Promise.all([
      api.get('/api/notices'),
      api.get('/api/teams'),
      api.get('/api/auth/users')
    ]);
    setNotices(noticeResponse.data);
    setTeams(teamResponse.data);
    setUsers(userResponse.data);

    try {
      const pendingResponse = await api.get('/api/auth/pending-users');
      setPendingUsers(pendingResponse.data);
    } catch {
      setPendingUsers([]);
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const response = await api.post(endpoint, authMode === 'login' ? {
        email: authForm.email,
        password: authForm.password
      } : authForm);

      if (authMode === 'register') {
        setAwaitingOtp(true);
        setMessage(response.data.message || 'Registration request submitted. Please wait for admin approval.');
        return;
      }

      setToken(response.data.token);
      setUser(response.data.user);
      setMessage('Welcome to Smart Notice AI.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(event) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const response = await api.post('/api/auth/verify-otp', {
        email: authForm.email,
        otp: authForm.otp
      });
      setAwaitingOtp(false);
      setAuthMode('login');
      setAuthForm({
        ...authForm,
        password: '',
        otp: '',
        email: authForm.email
      });
      setMessage(response.data.message);
    } catch (error) {
      setMessage(error.response?.data?.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function createNotice(event) {
    event.preventDefault();
    setLoading(true);
    setMessage('Generating AI summary and sending notice...');

    const formData = new FormData();
    Object.entries(noticeForm).forEach(([key, value]) => {
      if (key !== 'attachments') formData.append(key, value);
    });
    Array.from(noticeForm.attachments).forEach((file) => formData.append('attachments', file));

    try {
      await api.post('/api/notices', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setNoticeForm(initialNoticeForm);
      await refreshData();
      setView('notices');
      setMessage('Notice sent with AI summary, email, and push notification flow.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Notice creation failed');
    } finally {
      setLoading(false);
    }
  }

  async function createTeam(event) {
    event.preventDefault();
    setLoading(true);
    try {
      await api.post('/api/teams', teamForm);
      setTeamForm({ name: '', description: '', members: [] });
      await refreshData();
      setMessage('Team created.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Team creation failed');
    } finally {
      setLoading(false);
    }
  }

  async function removeTeamMember(teamId, memberId) {
    setLoading(true);
    try {
      await api.delete(`/api/teams/${teamId}/members/${memberId}`);
      await refreshData();
      setMessage('Member removed from team.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not remove member');
    } finally {
      setLoading(false);
    }
  }

  async function reviewUser(userId, action) {
    setLoading(true);
    try {
      await api.patch(`/api/auth/users/${userId}/${action}`);
      await refreshData();
      setMessage(action === 'approve' ? 'User approved.' : 'User rejected.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not update registration request');
    } finally {
      setLoading(false);
    }
  }

  async function enablePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setMessage('Push notifications are not supported in this browser.');
      return;
    }

    const { data } = await api.get('/api/push/public-key');
    if (!data.publicKey) {
      setMessage('Push keys are not configured yet. Add VAPID keys in server/.env.');
      return;
    }

    const registration = await navigator.serviceWorker.register('/sw.js');
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(data.publicKey)
    });
    await api.post('/api/push/subscribe', subscription);
    setMessage('Push notifications enabled.');
  }

  function logout() {
    setToken('');
    setUser(null);
  }

  const stats = useMemo(() => {
    const urgent = notices.filter((notice) => notice.priority === 'urgent' || notice.priority === 'high').length;
    const attachments = notices.reduce((total, notice) => total + (notice.attachments?.length || 0), 0);
    return { urgent, attachments };
  }, [notices]);

  if (!user) {
    return (
      <main className="min-h-screen bg-[#f7fafc] px-4 py-8">
        <section className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-8 md:grid-cols-[1fr_420px]">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-white px-4 py-2 text-sm font-medium text-teal">
              <Sparkles size={16} />
              AI-powered college major project
            </div>
            <div>
              <h1 className="max-w-3xl text-4xl font-bold tracking-normal text-ink md:text-6xl">
                Smart Notice AI
              </h1>
              <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
                Send organization or team notices with original attachments, AI summaries, action items, deadlines, emails, and push notifications.
              </p>
            </div>
            <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
              <Feature icon={FileText} label="PDF DOCX TXT" />
              <Feature icon={Mail} label="Smart Emails" />
              <Feature icon={Bell} label="Push Alerts" />
            </div>
          </div>

          <form onSubmit={awaitingOtp ? verifyOtp : handleAuth} className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAwaitingOtp(false);
                  setAuthForm({
                    name: '',
                    email: 'admin@smartnotice.ai',
                    password: 'password123',
                    department: 'Administration',
                    requestedRole: 'member',
                    otp: ''
                  });
                }}
                className={tabClass(authMode === 'login')}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAwaitingOtp(false);
                  setAuthForm({
                    name: '',
                    email: '',
                    password: '',
                    department: '',
                    requestedRole: 'member',
                    otp: ''
                  });
                }}
                className={tabClass(authMode === 'register')}
              >
                Register
              </button>
            </div>
            {authMode === 'register' && !awaitingOtp && (
              <>
                <Input label="Name" value={authForm.name} onChange={(value) => setAuthForm({ ...authForm, name: value })} />
                <Input label="Department" value={authForm.department} onChange={(value) => setAuthForm({ ...authForm, department: value })} />
                <label className="mb-4 block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Register As</span>
                  <select
                    value={authForm.requestedRole}
                    onChange={(event) => setAuthForm({ ...authForm, requestedRole: event.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-teal"
                  >
                    <option value="member">Department Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
              </>
            )}
            {awaitingOtp ? (
              <>
                <Input label="Email" type="email" value={authForm.email} onChange={(value) => setAuthForm({ ...authForm, email: value })} />
                <Input label="Email OTP" value={authForm.otp} onChange={(value) => setAuthForm({ ...authForm, otp: value })} />
              </>
            ) : (
              <>
                <Input label="Email" type="email" value={authForm.email} onChange={(value) => setAuthForm({ ...authForm, email: value })} />
                <Input label="Password" type="password" value={authForm.password} onChange={(value) => setAuthForm({ ...authForm, password: value })} />
              </>
            )}
            <button disabled={loading} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-teal px-4 py-3 font-semibold text-white hover:bg-teal/90 disabled:opacity-60">
              <Shield size={18} />
              {loading ? 'Please wait...' : awaitingOtp ? 'Verify OTP' : authMode === 'login' ? 'Login' : 'Send OTP'}
            </button>
            {awaitingOtp && (
              <button
                type="button"
                onClick={() => setAwaitingOtp(false)}
                className="mt-3 w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Edit registration details
              </button>
            )}
            {message && <p className="mt-4 text-sm text-slate-600">{message}</p>}
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="shell-grid min-h-screen bg-[#f7fafc]">
      <aside className="border-r border-slate-200 bg-white p-4">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal text-white">
            <Sparkles size={22} />
          </div>
          <div>
            <p className="font-bold text-ink">Smart Notice AI</p>
            <p className="text-xs text-slate-500">Major Project</p>
          </div>
        </div>
        <nav className="space-y-2">
          <NavButton active={view === 'dashboard'} icon={LayoutDashboard} label="Dashboard" onClick={() => setView('dashboard')} />
          <NavButton active={view === 'create'} icon={Plus} label="Create Notice" onClick={() => setView('create')} />
          <NavButton active={view === 'notices'} icon={FileText} label="Notice History" onClick={() => setView('notices')} />
          <NavButton active={view === 'teams'} icon={Users} label="Teams" onClick={() => setView('teams')} />
        </nav>
        <div className="mt-8 space-y-2">
          <button onClick={enablePush} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100">
            <Bell size={18} />
            Enable Push
          </button>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100">
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>

      <main className="min-w-0 p-4 md:p-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink">{viewTitle(view)}</h1>
            <p className="text-sm text-slate-500">Signed in as {user.name} ({user.role})</p>
          </div>
          <button onClick={refreshData} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
            <RefreshCw size={16} />
            Refresh
          </button>
        </header>

        {message && <div className="mb-5 rounded-lg border border-teal/20 bg-teal/10 px-4 py-3 text-sm text-teal">{message}</div>}

        {view === 'dashboard' && (
          <Dashboard
            notices={notices}
            teams={teams}
            users={users}
            pendingUsers={pendingUsers}
            stats={stats}
            currentUser={user}
            loading={loading}
            onReviewUser={reviewUser}
          />
        )}
        {view === 'create' && (
          <CreateNotice
            form={noticeForm}
            setForm={setNoticeForm}
            teams={teams}
            loading={loading}
            onSubmit={createNotice}
          />
        )}
        {view === 'notices' && <NoticeHistory notices={notices} />}
        {view === 'teams' && (
          <Teams
            users={users}
            teams={teams}
            form={teamForm}
            setForm={setTeamForm}
            loading={loading}
            onSubmit={createTeam}
            onRemoveMember={removeTeamMember}
          />
        )}
      </main>
    </div>
  );
}

function Dashboard({ notices, teams, users, pendingUsers, stats, currentUser, loading, onReviewUser }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total Notices" value={notices.length} icon={FileText} />
        <Stat label="Teams" value={teams.length} icon={Users} />
        <Stat label="Users" value={users.length} icon={Shield} />
        <Stat label="High Priority" value={stats.urgent} icon={Bell} />
      </div>
      {currentUser?.role === 'admin' && (
        <PendingApprovals users={pendingUsers} loading={loading} onReviewUser={onReviewUser} />
      )}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">Recent Notices</h2>
        <NoticeHistory notices={notices.slice(0, 3)} compact />
      </section>
    </div>
  );
}

function PendingApprovals({ users, loading, onReviewUser }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Registration Requests</h2>
          <p className="text-sm text-slate-500">Admin access requests need approval from an existing admin.</p>
        </div>
        <span className="rounded-full bg-mist px-3 py-1 text-sm font-semibold text-teal">{users.length} pending</span>
      </div>
      {!users.length ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-5 text-sm text-slate-500">No pending requests.</div>
      ) : (
        <div className="space-y-3">
          {users.map((item) => (
            <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4">
              <div>
                <p className="font-semibold text-ink">{item.name}</p>
                <p className="text-sm text-slate-500">{item.email} · {item.department || 'No department'} · wants {item.requestedRole || 'member'} access</p>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={loading}
                  onClick={() => onReviewUser(item._id, 'reject')}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  Reject
                </button>
                <button
                  disabled={loading}
                  onClick={() => onReviewUser(item._id, 'approve')}
                  className="rounded-lg bg-teal px-3 py-2 text-sm font-semibold text-white hover:bg-teal/90 disabled:opacity-60"
                >
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CreateNotice({ form, setForm, teams, loading, onSubmit }) {
  return (
    <form onSubmit={onSubmit} className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <Input label="Notice Title" value={form.title} onChange={(value) => setForm({ ...form, title: value })} />
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Original Notice</span>
          <textarea
            required
            rows={12}
            value={form.content}
            onChange={(event) => setForm({ ...form, content: event.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-teal"
            placeholder="Write the full notice here..."
          />
        </label>
        <button disabled={loading} className="flex items-center gap-2 rounded-lg bg-teal px-4 py-3 font-semibold text-white hover:bg-teal/90 disabled:opacity-60">
          <Send size={18} />
          {loading ? 'Processing...' : 'Send Notice'}
        </button>
      </section>

      <section className="h-fit rounded-lg border border-slate-200 bg-white p-5">
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Audience</span>
          <select value={form.audience} onChange={(event) => setForm({ ...form, audience: event.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2">
            <option value="organization">Whole Organization</option>
            <option value="team">Specific Team</option>
          </select>
        </label>
        {form.audience === 'team' && (
          <label className="mb-4 block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Team</span>
            <select value={form.team} onChange={(event) => setForm({ ...form, team: event.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2">
              <option value="">Select team</option>
              {teams.map((team) => <option key={team._id} value={team._id}>{team.name}</option>)}
            </select>
          </label>
        )}
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Priority</span>
          <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2">
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Attachments</span>
          <input
            type="file"
            multiple
            accept=".pdf,.docx,.txt"
            onChange={(event) => setForm({ ...form, attachments: event.target.files })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </label>
      </section>
    </form>
  );
}

function NoticeHistory({ notices, compact = false }) {
  if (!notices.length) {
    return <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">No notices yet.</div>;
  }

  return (
    <div className="space-y-4">
      {notices.map((notice) => (
        <article key={notice._id} className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">{notice.title}</h2>
              <p className="text-sm text-slate-500">
                {notice.audience === 'team' ? notice.team?.name || 'Team' : 'Whole Organization'} · {new Date(notice.createdAt).toLocaleString()}
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${priorityClass(notice.priority)}`}>{notice.priority}</span>
          </div>
          {!compact && <p className="mt-4 whitespace-pre-wrap text-slate-700">{notice.content}</p>}
          <div className="mt-4 rounded-lg bg-mist p-4">
            <div className="mb-2 flex items-center gap-2 font-semibold text-teal">
              <Sparkles size={16} />
              AI Summary
            </div>
            <p className="text-sm leading-6 text-slate-700">{notice.aiSummary?.summary || 'No summary available.'}</p>
            {!compact && (
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <MiniList title="Key Points" items={notice.aiSummary?.keyPoints} />
                <MiniList title="Actions" items={notice.aiSummary?.actionItems} />
                <MiniList title="Deadlines" items={notice.aiSummary?.deadlines} />
              </div>
            )}
          </div>
          {!!notice.attachments?.length && (
            <div className="mt-3 flex flex-wrap gap-2">
              {notice.attachments.map((file) => (
                <span key={file.storedName} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                  {file.originalName}
                </span>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function Teams({ users, teams, form, setForm, loading, onSubmit, onRemoveMember }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <form onSubmit={onSubmit} className="h-fit rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">Create Team</h2>
        <Input label="Team Name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} />
        <Input label="Description" value={form.description} onChange={(value) => setForm({ ...form, description: value })} />
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Members</span>
          <select
            multiple
            value={form.members}
            onChange={(event) => setForm({ ...form, members: Array.from(event.target.selectedOptions).map((option) => option.value) })}
            className="h-40 w-full rounded-lg border border-slate-200 px-3 py-2"
          >
            {users.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.email})</option>)}
          </select>
        </label>
        <button disabled={loading} className="rounded-lg bg-teal px-4 py-2 font-semibold text-white disabled:opacity-60">Create Team</button>
      </form>
      <section className="space-y-4">
        {teams.map((team) => (
          <article key={team._id} className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">{team.name}</h2>
            <p className="text-sm text-slate-500">{team.description}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(team.members || []).map((member) => (
                <span key={member._id || member} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                  <span>{member.name || member}</span>
                  {member._id && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onRemoveMember(team._id, member._id)}
                      className="rounded-full px-1 font-bold text-slate-500 hover:bg-white hover:text-red-600 disabled:opacity-50"
                      title={`Remove ${member.name} from ${team.name}`}
                    >
                      x
                    </button>
                  )}
                </span>
              ))}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

function Stat({ label, value, icon: Icon }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-mist text-teal">
        <Icon size={20} />
      </div>
      <p className="text-3xl font-bold">{value}</p>
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

function MiniList({ title, items = [] }) {
  return (
    <div>
      <p className="mb-1 text-xs font-bold uppercase text-slate-500">{title}</p>
      <ul className="space-y-1 text-sm text-slate-700">
        {(items.length ? items : ['None found']).map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

function Feature({ icon: Icon, label }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm font-semibold text-slate-700">
      <Icon size={18} className="text-teal" />
      {label}
    </div>
  );
}

function NavButton({ active, icon: Icon, label, onClick }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium ${active ? 'bg-teal text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
      <Icon size={18} />
      {label}
    </button>
  );
}

function Input({ label, value, onChange, type = 'text' }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input
        required
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-teal"
      />
    </label>
  );
}

function tabClass(active) {
  return `flex-1 rounded-md px-3 py-2 text-sm font-semibold ${active ? 'bg-white text-teal shadow-sm' : 'text-slate-500'}`;
}

function viewTitle(view) {
  return {
    dashboard: 'Dashboard',
    create: 'Create Notice',
    notices: 'Notice History',
    teams: 'Teams'
  }[view];
}

function priorityClass(priority) {
  return {
    urgent: 'bg-red-100 text-red-700',
    high: 'bg-orange-100 text-orange-700',
    normal: 'bg-teal/10 text-teal',
    low: 'bg-slate-100 text-slate-600'
  }[priority] || 'bg-slate-100 text-slate-600';
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

export default App;
