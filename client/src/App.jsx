import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import Login from './pages/Login.jsx';
import Browse from './pages/Browse.jsx';
import Search from './pages/Search.jsx';
import MyList from './pages/MyList.jsx';
import TitleDetails from './pages/TitleDetails.jsx';
import Watch from './pages/Watch.jsx';
import NotFound from './pages/NotFound.jsx';
import Account from './pages/Account.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminTitleForm from './pages/admin/AdminTitleForm.jsx';

// Wraps pages that need a logged-in user; everyone else is sent to /login.
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="status">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

// Admin pages. This only hides the pages from normal users; the real protection is
// on the server, which rejects every /api/admin request from a non-admin.
function AdminOnly({ children }) {
  const { user } = useAuth();
  return <Protected>{user?.isAdmin ? children : <NotFound />}</Protected>;
}

export default function App() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const watching = pathname.startsWith('/watch/'); // the player takes the whole screen

  return (
    <>
      {user && !watching && <Navbar />}
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/" element={<Protected><Browse /></Protected>} />
        <Route path="/search" element={<Protected><Search /></Protected>} />
        <Route path="/my-list" element={<Protected><MyList /></Protected>} />
        <Route path="/title/:id" element={<Protected><TitleDetails /></Protected>} />
        <Route path="/account" element={<Protected><Account /></Protected>} />
        <Route path="/watch/:id" element={<Protected><Watch /></Protected>} />
        <Route path="/admin" element={<AdminOnly><AdminDashboard /></AdminOnly>} />
        <Route path="/admin/titles/new" element={<AdminOnly><AdminTitleForm /></AdminOnly>} />
        <Route path="/admin/titles/:id/edit" element={<AdminOnly><AdminTitleForm /></AdminOnly>} />
        <Route path="*" element={<Protected><NotFound /></Protected>} />
      </Routes>
      {user && !watching && <Footer />}
    </>
  );
}
