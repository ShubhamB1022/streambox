import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import Login from './pages/Login.jsx';
import Browse from './pages/Browse.jsx';
import Search from './pages/Search.jsx';
import MyList from './pages/MyList.jsx';
import Watch from './pages/Watch.jsx';

// Wraps pages that need a logged-in user; everyone else is sent to /login.
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="status">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <>
      {user && <Navbar />}
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/" element={<Protected><Browse /></Protected>} />
        <Route path="/search" element={<Protected><Search /></Protected>} />
        <Route path="/my-list" element={<Protected><MyList /></Protected>} />
        <Route path="/watch/:id" element={<Protected><Watch /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
