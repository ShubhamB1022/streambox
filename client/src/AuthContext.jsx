// Global "who is logged in" state. Any component can call useAuth() to read it.
import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken())); // only "loading" if there's a token to check

  // On page load, if we have a saved token, ask the server who it belongs to.
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null)) // expired or invalid: forget it
      .finally(() => setLoading(false));
  }, []);

  // api.js fires this when the server rejects our token mid-session.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('streambox:session-expired', onExpired);
    return () => window.removeEventListener('streambox:session-expired', onExpired);
  }, []);

  // mode is 'login' or 'signup'
  async function authenticate(mode, form) {
    const d = await api(`/auth/${mode}`, { method: 'POST', body: form });
    setToken(d.token);
    setUser(d.user);
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, authenticate, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
