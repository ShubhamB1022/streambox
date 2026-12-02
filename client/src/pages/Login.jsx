import { useState } from 'react';
import { useAuth } from '../AuthContext.jsx';

export default function Login() {
  const { authenticate } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault(); // stop the browser's default full-page form submit
    setError('');
    setBusy(true);
    try {
      await authenticate(mode, form); // on success, App redirects to "/"
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="logo auth-logo">STREAMBOX</div>
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>{mode === 'login' ? 'Sign In' : 'Create account'}</h1>
        {mode === 'signup' && (
          <input name="name" placeholder="Your name" value={form.name} onChange={update} required />
        )}
        <input name="email" type="email" placeholder="Email" value={form.email} onChange={update} required />
        <input name="password" type="password" placeholder={mode === 'signup' ? 'Password (8+ characters)' : 'Password'} minLength={mode === 'signup' ? 8 : undefined} value={form.password} onChange={update} required />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary wide" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Sign Up'}
        </button>
        <p className="muted">
          {mode === 'login' ? 'New to StreamBox? ' : 'Already have an account? '}
          <button type="button" className="link-btn" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Sign up now' : 'Sign in'}
          </button>
        </p>
      </form>
    </div>
  );
}
