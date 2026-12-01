import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Netflix-style: transparent navbar that turns solid once you scroll.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the mobile menu whenever the page changes.
  useEffect(() => setMenuOpen(false), [location.pathname]);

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
        <span className="avatar" title={user.email}>{user.name[0].toUpperCase()}</span>
        <button className="link-btn hide-mobile" onClick={() => { logout(); navigate('/login'); }}>Sign out</button>
      </div>
      {menuOpen && (
        <nav className="mobile-menu">
          {links}
          <button className="link-btn" onClick={() => { logout(); navigate('/login'); }}>Sign out</button>
        </nav>
      )}
    </header>
  );
}
