import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import Avatar from './Avatar.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // mobile links
  const [profileOpen, setProfileOpen] = useState(false); // avatar dropdown
  const profileRef = useRef(null);

  // Netflix-style: transparent navbar that turns solid once you scroll.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close menus whenever the page changes.
  useEffect(() => { setMenuOpen(false); setProfileOpen(false); }, [location.pathname]);

  // Close the profile dropdown on a click outside it or on Escape.
  useEffect(() => {
    if (!profileOpen) return;
    const onClick = (e) => { if (!profileRef.current?.contains(e.target)) setProfileOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setProfileOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [profileOpen]);

  const signOut = () => { logout(); navigate('/login'); };

  const links = (
    <>
      <NavLink to="/" end>Home</NavLink>
      <NavLink to="/search">Search</NavLink>
      <NavLink to="/my-list">My List</NavLink>
      {user.isAdmin && <NavLink to="/admin">Admin</NavLink>}
    </>
  );

  return (
    <header className={`navbar ${scrolled || menuOpen ? 'solid' : ''}`}>
      <button
        className="menu-toggle"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        {menuOpen ? '✕' : '☰'}
      </button>
      <Link to="/" className="logo">STREAMBOX</Link>
      <nav className="nav-links">{links}</nav>
      <div className="nav-right">
        <Link to="/search" className="icon-btn" aria-label="Search">⌕</Link>
        <div className="profile-menu" ref={profileRef}>
          <button className="profile-btn" aria-haspopup="menu" aria-expanded={profileOpen} aria-label="Account menu" onClick={() => setProfileOpen(!profileOpen)}>
            <Avatar name={user.name} avatar={user.avatar} />
            <span className={`caret ${profileOpen ? 'up' : ''}`}>▾</span>
          </button>
          {profileOpen && (
            <div className="dropdown" role="menu">
              <div className="dropdown-head">
                <Avatar name={user.name} avatar={user.avatar} size={36} />
                <div>
                  <strong>{user.name}</strong>
                  <div className="muted small">{user.email}</div>
                </div>
              </div>
              <Link role="menuitem" to="/account">Account &amp; profile</Link>
              <Link role="menuitem" to="/my-list">My List</Link>
              {user.isAdmin && <Link role="menuitem" to="/admin">Admin dashboard</Link>}
              <button role="menuitem" onClick={signOut}>Sign out of StreamBox</button>
            </div>
          )}
        </div>
      </div>
      {menuOpen && (
        <nav className="mobile-menu">
          {links}
          <NavLink to="/account">Account</NavLink>
          <button className="link-btn" onClick={signOut}>Sign out</button>
        </nav>
      )}
    </header>
  );
}
