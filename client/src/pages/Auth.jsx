import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, courseLabel } from '../api';
import { useAuth, useCatalog } from '../context';
import { Logo } from '../components/Layout';

function Side() {
  return (
    <aside className="auth-side">
      <Logo />
      <div>
        <h1>Учитесь вместе.<br />Делитесь тем, что уже знаете.</h1>
        <p className="muted" style={{ marginTop: 14, fontSize: 16, maxWidth: 440 }}>
          Конспекты, шпаргалки и тренировочные тесты от студентов вашего университета.
        </p>
        <ol className="flow">
          {[
            ['Войдите по университетской почте', 'Только студенты — никаких посторонних'],
            ['Найдите материал по курсу и теме', 'Превью первой страницы и рейтинг'],
            ['Загрузите свой конспект', 'Он сразу появится в каталоге, а вы получите кредиты'],
          ].map(([t, s], i) => (
            <li key={t}>
              <span className="num">{i + 1}</span>
              <div><div style={{ fontWeight: 500 }}>{t}</div><div className="small muted">{s}</div></div>
            </li>
          ))}
        </ol>
      </div>
      <p className="small muted">KBTU · студенческий проект</p>
    </aside>
  );
}

export function CoursePicker({ value, onChange }) {
  const catalog = useCatalog();
  if (!catalog) return <div className="small muted">Загрузка курсов…</div>;
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="chips">
      {catalog.courses.map((c) => (
        <button type="button" key={c.id} className={`chip ${value.includes(c.id) ? 'on' : ''}`}
          onClick={() => toggle(c.id)} title={c.title}>
          {courseLabel(c)}
        </button>
      ))}
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const { token, user } = await api('/auth/login', { method: 'POST', body: f });
      login(token, user);
      nav('/');
    } catch (e) {
      if (e.data?.needsVerification) return nav(`/verify?email=${encodeURIComponent(e.data.email)}`);
      setErr(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <Side />
      <main className="auth-main">
        <form className="auth-form stack" onSubmit={submit}>
          <div>
            <h2>С возвращением</h2>
            <p className="muted" style={{ marginTop: 6 }}>Войдите, чтобы открыть каталог материалов.</p>
          </div>
          {err && <div className="alert alert-error">{err}</div>}
          <label className="field">
            <span className="label">Университетская почта</span>
            <input className="input" type="email" required autoComplete="email" placeholder="name@kbtu.kz"
              value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Пароль</span>
            <input className="input" type="password" required autoComplete="current-password"
              value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </label>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
          <p className="small muted" style={{ textAlign: 'center' }}>
            Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
          </p>
          <div className="card-flat small muted stack" style={{ gap: 8 }}>
            <div>Демо-доступ (пароль <b>password123</b>) — нажмите, чтобы подставить:</div>
            <div className="chips">
              {[['teacher@kbtu.kz', 'Преподаватель (студент)'], ['moderator@kbtu.kz', 'Модератор']].map(([email, label]) => (
                <button type="button" key={email} className="chip" onClick={() => setF({ email, password: 'password123' })}>
                  {label}: {email}
                </button>
              ))}
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}

export function Register() {
  const { login } = useAuth();
  const catalog = useCatalog();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '', name: '', faculty: '', courseIds: [] });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const res = await api('/auth/register', { method: 'POST', body: f });
      if (res.needsVerification) return nav(`/verify?email=${encodeURIComponent(res.email)}`);
      login(res.token, res.user);
      nav('/');
    } catch (e) {
      if (e.data?.needsVerification) return nav(`/verify?email=${encodeURIComponent(e.data.email)}&sendFailed=1`);
      setErr(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <Side />
      <main className="auth-main">
        <form className="auth-form stack" onSubmit={submit} style={{ maxWidth: 480 }}>
          <div>
            <h2>Создать аккаунт</h2>
            <p className="muted" style={{ marginTop: 6 }}>20 стартовых кредитов — хватит на 10 скачиваний.</p>
          </div>
          {err && <div className="alert alert-error">{err}</div>}
          <label className="field">
            <span className="label">Университетская почта</span>
            <input className="input" type="email" required placeholder="name@kbtu.kz" value={f.email} onChange={set('email')} />
            <span className="hint">Регистрация доступна только с университетского домена.</span>
          </label>
          <div className="grid-2">
            <label className="field">
              <span className="label">Имя</span>
              <input className="input" required value={f.name} onChange={set('name')} />
            </label>
            <label className="field">
              <span className="label">Факультет</span>
              <select className="select" value={f.faculty} onChange={set('faculty')}>
                <option value="">Выберите…</option>
                {catalog?.faculties.map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span className="label">Пароль</span>
            <input className="input" type="password" required minLength={8} value={f.password} onChange={set('password')} />
            <span className="hint">Минимум 8 символов.</span>
          </label>
          <div className="field">
            <span className="label">Мои курсы</span>
            <CoursePicker value={f.courseIds} onChange={(courseIds) => setF({ ...f, courseIds })} />
          </div>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Создаём…' : 'Зарегистрироваться'}</button>
          <p className="small muted" style={{ textAlign: 'center' }}>
            Уже есть аккаунт? <Link to="/login">Войти</Link>
          </p>
        </form>
      </main>
    </div>
  );
}

// Step 2 of sign-up: 6-digit code from the email (valid 15 minutes, 5 attempts)
export function Verify() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const [code, setCode] = useState('');
  const [err, setErr] = useState(params.get('sendFailed') ? 'Не удалось отправить письмо. Нажмите «Отправить код ещё раз».' : '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(params.get('sendFailed') ? 0 : 60);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setInfo(''); setBusy(true);
    try {
      const { token, user } = await api('/auth/verify', { method: 'POST', body: { email, code } });
      login(token, user);
      nav('/');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const resend = async () => {
    setErr(''); setInfo('');
    try {
      await api('/auth/send-code', { method: 'POST', body: { email } });
      setInfo('Новый код отправлен. Проверьте почту и папку «Спам».');
      setCode('');
      setWait(60);
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className="auth">
      <Side />
      <main className="auth-main">
        <form className="auth-form stack" onSubmit={submit}>
          <div>
            <h2>Подтвердите почту</h2>
            <p className="muted" style={{ marginTop: 6 }}>Мы отправили 6-значный код на <b>{email}</b>. Код действует 15 минут.</p>
          </div>
          {err && <div className="alert alert-error">{err}</div>}
          {info && <div className="alert">{info}</div>}
          <label className="field">
            <span className="label">Код из письма</span>
            <input className="input" inputMode="numeric" autoComplete="one-time-code" required
              placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ letterSpacing: 6, fontSize: 22, textAlign: 'center' }} />
          </label>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy || code.length !== 6}>
            {busy ? 'Проверяем…' : 'Подтвердить'}
          </button>
          <button type="button" className="btn btn-block" onClick={resend} disabled={wait > 0}>
            {wait > 0 ? `Отправить код ещё раз (через ${wait} с)` : 'Отправить код ещё раз'}
          </button>
          <p className="small muted" style={{ textAlign: 'center' }}>
            Не та почта? <Link to="/register">Зарегистрироваться заново</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
