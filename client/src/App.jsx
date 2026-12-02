import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DEMO } from './api';
import { Providers, useAuth } from './context';
import Layout from './components/Layout';
import { Login, Register, Verify } from './pages/Auth';
import Catalog from './pages/Catalog';
import Material from './pages/Material';
import Upload from './pages/Upload';
import My from './pages/My';
import Profile from './pages/Profile';
import Moderation from './pages/Moderation';

// Demo build runs from a single file, so it uses #/routes
const Router = DEMO ? HashRouter : BrowserRouter;

function Private({ children, moderator }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="spinner" />;
  if (!user) return <Navigate to="/login" replace />;
  if (moderator && user.role !== 'moderator') return <Navigate to="/" replace />;
  return children;
}

function Public({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="spinner" />;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Providers>
      <Router>
        <Routes>
          <Route path="/login" element={<Public><Login /></Public>} />
          <Route path="/register" element={<Public><Register /></Public>} />
          <Route path="/verify" element={<Public><Verify /></Public>} />
          <Route element={<Private><Layout /></Private>}>
            <Route index element={<Catalog />} />
            <Route path="materials/:id" element={<Material />} />
            <Route path="upload" element={<Upload />} />
            <Route path="my" element={<My />} />
            <Route path="profile" element={<Profile />} />
            <Route path="moderation" element={<Private moderator><Moderation /></Private>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </Providers>
  );
}
