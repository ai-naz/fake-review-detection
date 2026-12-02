import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context';
import { api, initials, DEMO } from '../api';
import { Coin, Menu, Swap, Upload } from './Icons';

export function Logo() {
  return (
    <Link to="/" className="logo">
      <span className="logo-mark"><Swap size={18} strokeWidth={2.2} /></span>
      <span className="logo-text">PeerNotes</span>
    </Link>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const [nav, setNav] = useState(false);
  const [pending, setPending] = useState(0);
  const loc = useLocation();
  const navigate = useNavigate();

  useEffect(() => { setMenu(false); setNav(false); }, [loc.pathname]);
  useEffect(() => {
    if (user?.role !== 'moderator') return;
    api('/moderation/stats').then((s) => setPending(s.pending + s.flagged)).catch(() => {});
  }, [user, loc.pathname]);

  return (
    <>
      {DEMO && (
        <div className="demo-bar">Демо-версия: сервер работает прямо в браузере, изменения сбрасываются при перезагрузке страницы</div>
      )}
      <header className="header">
        <div className="container">
          <div className="header-inner">
          <button className="btn btn-ghost icon-btn burger" aria-label="Меню" onClick={() => setNav(!nav)}><Menu /></button>
          <Logo />
          <nav className={`nav ${nav ? 'open' : ''}`}>
            <NavLink to="/" end>Каталог</NavLink>
            <NavLink to="/upload" className="only-mobile">Загрузить</NavLink>
            <NavLink to="/my">Мои материалы</NavLink>
            {user.role === 'moderator' && (
              <NavLink to="/moderation">Модерация{pending > 0 && <span className="badge-dot">{pending}</span>}</NavLink>
            )}
          </nav>
          <span className="spacer" />
          <Link to="/upload" className="btn btn-primary header-cta"><Upload size={16} /> Загрузить</Link>
          <Link to="/my?tab=credits" className="credits-pill" title="Swap Credits">
            <Coin size={16} /> {user.credits}
          </Link>
          <div className="menu">
            <button className="avatar" onClick={() => setMenu(!menu)} aria-label="Профиль">{initials(user.name)}</button>
            {menu && (
              <div className="menu-pop">
                <div className="menu-head">
                  <div style={{ fontWeight: 600 }}>{user.name}</div>
                  <div className="small muted">{user.email}</div>
                </div>
                <Link to="/profile">Профиль и курсы</Link>
                <Link to="/my">Мои материалы</Link>
                <button onClick={() => { logout(); navigate('/login'); }}>Выйти</button>
              </div>
            )}
          </div>
          </div>
        </div>
      </header>
      <main className="container page">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container spread">
          <span>PeerNotes · обмен учебными материалами для студентов</span>
          <span>Загружайте только свои конспекты — не оригинальные экзамены и не учебники под авторским правом.</span>
        </div>
      </footer>
    </>
  );
}
