import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';

const AuthCtx = createContext(null);
const CatalogCtx = createContext(null);
const ToastCtx = createContext(() => {});

export function Providers({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [catalog, setCatalog] = useState(null);
  const [toast, setToast] = useState(null);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); return; }
    try { setUser(await api('/auth/me')); } catch { setUser(null); }
  }, []);

  // Re-read after an upload: it may have added a new course, topic or teacher
  const reloadCatalog = useCallback(() => api('/catalog').then(setCatalog).catch(() => {}), []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
    reloadCatalog();
    const onLogout = () => setUser(null);
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, [refresh, reloadCatalog]);

  const login = (token, u) => { setToken(token); setUser(u); };
  const logout = () => { setToken(null); setUser(null); };

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(notify.t);
    notify.t = setTimeout(() => setToast(null), 3200);
  }, []);

  return (
    <AuthCtx.Provider value={{ user, ready, login, logout, refresh, setUser, reloadCatalog }}>
      <CatalogCtx.Provider value={catalog}>
        <ToastCtx.Provider value={notify}>
          {children}
          {toast && <div className="toast" role="status">{toast}</div>}
        </ToastCtx.Provider>
      </CatalogCtx.Provider>
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
export const useCatalog = () => useContext(CatalogCtx);
export const useToast = () => useContext(ToastCtx);
