import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  // Netflix-style: transparent navbar that turns solid once you scroll.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`navbar ${scrolled ? 'solid' : ''}`}>
      <Link to="/" className="logo">STREAMBOX</Link>
      <nav>
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/search">Search</NavLink>
        <NavLink to="/my-list">My List</NavLink>
      </nav>
      <div className="nav-right">
        <span className="avatar" title={user.email}>{user.name[0].toUpperCase()}</span>
        <button className="link-btn" onClick={() => { logout(); navigate('/login'); }}>Sign out</button>
      </div>
    </header>
  );
}
