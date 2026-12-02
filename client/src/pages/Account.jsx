import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import Avatar from '../components/Avatar.jsx';
import { AVATAR_IDS } from '../avatars.js';

const MIN_PASSWORD = 8; // same rule as the server

export default function Account() {
  const { user } = useAuth();
  return (
    <main className="page account">
      <h1>Account</h1>
      <p className="muted">
        {user.email}
        {user.createdAt && <> · Member since {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</>}
      </p>
      <div className="account-grid">
        <ProfileSection />
        <PasswordSection />
        <SecuritySection />
        <ActivitySection />
      </div>
    </main>
  );
}

function ProfileSection() {
  const { user, updateSession } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = name.trim() !== user.name || avatar !== user.avatar;

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name');
    setSaving(true);
    setError('');
    try {
      updateSession(await api('/auth/me', { method: 'PATCH', body: { name: name.trim(), avatar } }));
      toast('Profile updated');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <h2>Profile</h2>
      <form onSubmit={save} className="stack">
        <div className="profile-preview">
          <Avatar name={name || user.name} avatar={avatar} size={64} />
          <span className="muted small">This is how you appear on StreamBox.</span>
        </div>
        <fieldset className="field">
          <legend>Avatar</legend>
          <div className="avatar-picker" role="radiogroup" aria-label="Avatar colour">
            {AVATAR_IDS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={avatar === id}
                aria-label={id}
                className={avatar === id ? 'selected' : ''}
                onClick={() => setAvatar(id)}
              >
                <Avatar name={name || user.name} avatar={id} size={44} />
              </button>
            ))}
          </div>
        </fieldset>
        <label className={`field ${error ? 'has-error' : ''}`}>
          <span>Display name</span>
          <input value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setError(''); }} />
          {error && <small className="error">{error}</small>}
        </label>
        <div>
          <button className="btn btn-primary" disabled={!changed || saving}>{saving ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>
    </section>
  );
}

function PasswordSection() {
  const { updateSession } = useAuth();
  const toast = useToast();
  const empty = { currentPassword: '', newPassword: '', confirm: '' };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  async function submit(e) {
    e.preventDefault();
    // Quick checks here for instant feedback; the server checks again.
    const problems = {};
    if (!form.currentPassword) problems.currentPassword = 'Required';
    if (form.newPassword.length < MIN_PASSWORD) problems.newPassword = `At least ${MIN_PASSWORD} characters`;
    if (form.confirm !== form.newPassword) problems.confirm = "Passwords don't match";
    if (Object.keys(problems).length) return setErrors(problems);

    setSaving(true);
    try {
      updateSession(await api('/auth/change-password', { method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } }));
      setForm(empty);
      toast('Password changed. Other devices have been signed out.');
    } catch (err) {
      setErrors(err.fields ?? {});
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const field = (k, label, autoComplete) => (
    <label className={`field ${errors[k] ? 'has-error' : ''}`}>
      <span>{label}</span>
      <input type="password" value={form[k]} onChange={set(k)} autoComplete={autoComplete} aria-invalid={Boolean(errors[k])} />
      {errors[k] && <small className="error">{errors[k]}</small>}
    </label>
  );

  return (
    <section className="panel">
      <h2>Change password</h2>
      <form onSubmit={submit} className="stack" noValidate>
        {field('currentPassword', 'Current password', 'current-password')}
        {field('newPassword', `New password (${MIN_PASSWORD}+ characters)`, 'new-password')}
        {field('confirm', 'Confirm new password', 'new-password')}
        <div>
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Changing…' : 'Change password'}</button>
        </div>
      </form>
    </section>
  );
}

function SecuritySection() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  async function signOutEverywhere() {
    if (!confirming) return setConfirming(true); // first click asks for confirmation
    try {
      await api('/auth/logout-all', { method: 'POST' });
      logout();
      navigate('/login');
    } catch (err) {
      toast(err.message, 'error');
      setConfirming(false);
    }
  }

  return (
    <section className="panel">
      <h2>Security</h2>
      <p className="muted small">
        Lost a device or signed in on a shared computer? This ends every StreamBox session, including this one.
      </p>
      <button className={`btn ${confirming ? 'btn-primary' : 'btn-ghost'}`} onClick={signOutEverywhere} onBlur={() => setConfirming(false)}>
        {confirming ? 'Click again to sign out everywhere' : 'Sign out of all devices'}
      </button>
    </section>
  );
}

function ActivitySection() {
  const [items, setItems] = useState(null);
  useEffect(() => { api('/progress/history').then(setItems).catch(() => setItems([])); }, []);

  return (
    <section className="panel activity-panel">
      <h2>Viewing activity</h2>
      {items === null ? (
        <p className="muted">Loading…</p>
      ) : items.length ? (
        <ul className="history">
          {items.map((h) => (
            <li key={h.id}>
              <Link to={`/title/${h.id}`} className="history-title">{h.title}</Link>
              <div className="history-bar" aria-label={`${h.percent}% watched`}><div style={{ width: `${h.percent}%` }} /></div>
              <span className="muted small">{h.completed ? 'Finished' : `${h.percent}%`} · {new Date(h.updatedAt).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing watched yet. <Link to="/" className="link-inline">Find something to watch</Link></p>
      )}
    </section>
  );
}
