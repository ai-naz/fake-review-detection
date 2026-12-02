import { useState } from 'react';
import { api } from '../api';
import { useAuth, useCatalog, useToast } from '../context';
import { CoursePicker } from './Auth';

export default function Profile() {
  const { user, setUser } = useAuth();
  const catalog = useCatalog();
  const notify = useToast();
  const [f, setF] = useState({ name: user.name, faculty: user.faculty, courseIds: user.courses.map((c) => c.id) });
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      setUser(await api('/auth/me', { method: 'PUT', body: f }));
      notify('Профиль сохранён');
    } catch (e) { notify(e.message); } finally { setBusy(false); }
  };

  return (
    <form className="stack" style={{ maxWidth: 720, margin: '0 auto', gap: 22 }} onSubmit={save}>
      <div>
        <h1>Профиль</h1>
        <p className="muted" style={{ marginTop: 6 }}>{user.email} · {user.role === 'moderator' ? 'модератор QA/CM' : 'студент'}</p>
      </div>
      <div className="card stack">
        <div className="grid-2">
          <label className="field">
            <span className="label">Имя</span>
            <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          </label>
          <label className="field">
            <span className="label">Факультет</span>
            <select className="select" value={f.faculty} onChange={(e) => setF({ ...f, faculty: e.target.value })}>
              <option value="">Не указан</option>
              {catalog?.faculties.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        <div className="field">
          <span className="label">Мои курсы</span>
          <span className="hint">Используется в фильтре «Только мои курсы» в каталоге.</span>
          <div style={{ marginTop: 6 }}>
            <CoursePicker value={f.courseIds} onChange={(courseIds) => setF({ ...f, courseIds })} />
          </div>
        </div>
      </div>
      <div><button className="btn btn-primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button></div>
    </form>
  );
}
