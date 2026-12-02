import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtSize, courseLabel } from '../api';
import { useAuth, useCatalog } from '../context';
import { Upload as UploadIcon, File, Check, Shield } from '../components/Icons';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.docx';
const empty = { title: '', description: '', course: '', topic: '', teacher: '', semester: 'Fall 2026', type: '', language: 'ru' };
const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export default function Upload() {
  const catalog = useCatalog();
  const { refresh, reloadCatalog } = useAuth();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [f, setF] = useState(empty);
  const [honest, setHonest] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pick = (fl) => {
    if (!fl) return;
    setErr('');
    setFile(fl);
    if (!f.title) setF((x) => ({ ...x, title: fl.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }));
  };

  // Typed text is matched like on the server: by code, by name, or "CODE · Name"
  const course = f.course.trim() && catalog?.courses.find((c) =>
    [c.code, c.title, courseLabel(c)].some((x) => x && norm(x) === norm(f.course)));
  const topics = course?.topics || [];
  const isNew = (list, value) => value.trim() && !list.some((x) => norm(x) === norm(value));
  const newCourse = f.course.trim() && !course;
  const newTopic = isNew(topics.map((t) => t.name), f.topic);
  const newTeacher = isNew(catalog?.teachers.map((t) => t.name) || [], f.teacher);
  const ready = file && f.title.trim() && f.course.trim() && f.topic.trim() && f.type && f.language && f.semester && honest;

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    const form = new FormData();
    form.append('file', file);
    Object.entries(f).forEach(([k, v]) => form.append(k, v));
    form.append('honestUpload', String(honest));
    try {
      setDone(await api('/materials', { method: 'POST', form }));
      refresh();        // credits in the header
      reloadCatalog();  // new course / topic / teacher in filters
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="card stack" style={{ maxWidth: 560, margin: '40px auto', textAlign: 'center', alignItems: 'center', padding: 40 }}>
        <div className="dropzone-icon" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--ok-soft)', color: 'var(--ok)', display: 'grid', placeItems: 'center' }}>
          <Check size={28} />
        </div>
        <h2>Опубликовано</h2>
        <p className="muted">
          «{done.title}» прошёл автопроверку (формат и дубликаты) и уже в каталоге. Вам начислено <b>+10 кредитов</b>.
          Если на материал пожалуются, его проверит модератор.
        </p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
          <Link className="btn" to={`/materials/${done.id}`}>Открыть материал</Link>
          <button className="btn btn-primary" onClick={() => { setDone(null); setFile(null); setF(empty); setHonest(false); }}>
            Загрузить ещё
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <h1>Поделиться материалом</h1>
      <p className="muted" style={{ marginTop: 8, fontSize: 16 }}>Загрузите конспект, шпаргалку или тест — он сразу появится в каталоге, а вы получите +10 кредитов.</p>
      <div className="steps" style={{ margin: '20px 0 28px' }}>
        {['Файл', 'Курс и тема', 'Автопроверка', 'Публикация'].map((s, i) => (
          <span key={s} className="step"><b>{i + 1}</b>{s}</span>
        ))}
      </div>

      <form className="stack" style={{ gap: 22 }} onSubmit={submit}>
        {err && <div className="alert alert-error">{err}</div>}

        <div
          className={`dropzone ${drag ? 'drag' : ''}`}
          onClick={() => input.current.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
        >
          <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => pick(e.target.files[0])} />
          {file ? (
            <div className="row" style={{ justifyContent: 'center' }}>
              <File size={22} />
              <b style={{ fontWeight: 600 }}>{file.name}</b>
              <span className="muted small">{fmtSize(file.size)}</span>
              <span className="small" style={{ color: 'var(--accent-text)' }}>Заменить</span>
            </div>
          ) : (
            <>
              <div className="icon"><UploadIcon size={22} /></div>
              <div style={{ fontWeight: 500 }}>Перетащите файл сюда или нажмите, чтобы выбрать</div>
              <div className="small muted" style={{ marginTop: 4 }}>PDF, PNG, JPG, WEBP или DOCX · до 20 МБ</div>
            </>
          )}
        </div>

        <label className="field">
          <span className="label">Название *</span>
          <input className="input" value={f.title} onChange={set('title')} placeholder="Например: Нормализация 1NF–BCNF, неделя 6" required />
        </label>

        <div className="grid-2">
          <label className="field">
            <span className="label">Курс *</span>
            <input className="input" list="courses" value={f.course} onChange={set('course')} maxLength={100} required
              placeholder="Например: CSCI2104 или Databases" autoComplete="off" />
            <datalist id="courses">{catalog?.courses.map((c) => <option key={c.id} value={courseLabel(c)} />)}</datalist>
            <span className="hint">{newCourse ? 'Новый курс — он появится в каталоге для всех' : 'Выберите из списка или впишите свой'}</span>
          </label>
          <label className="field">
            <span className="label">Тема *</span>
            <input className="input" list="topics" value={f.topic} onChange={set('topic')} maxLength={100} required
              placeholder="Например: Normalization" autoComplete="off" />
            <datalist id="topics">{topics.map((t) => <option key={t.id} value={t.name} />)}</datalist>
            <span className="hint">{newTopic ? 'Новая тема будет добавлена к курсу' : topics.length ? 'Выберите из списка или впишите свою' : 'Впишите тему'}</span>
          </label>
          <label className="field">
            <span className="label">Преподаватель</span>
            <input className="input" list="teachers" value={f.teacher} onChange={set('teacher')} maxLength={100}
              placeholder="Не указан" autoComplete="off" />
            <datalist id="teachers">{catalog?.teachers.map((t) => <option key={t.id} value={t.name} />)}</datalist>
            {newTeacher && <span className="hint">Новый преподаватель будет добавлен в список</span>}
          </label>
          <label className="field">
            <span className="label">Семестр *</span>
            <select className="select" value={f.semester} onChange={set('semester')}>
              {catalog?.semesters.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>

        <div className="field">
          <span className="label">Тип материала *</span>
          <div className="chips">
            {catalog?.types.map((t) => (
              <button type="button" key={t.id} className={`chip ${f.type === t.id ? 'on' : ''}`} onClick={() => setF({ ...f, type: t.id })}>{t.label}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Язык *</span>
          <div className="chips">
            {catalog?.languages.map((l) => (
              <button type="button" key={l.id} className={`chip ${f.language === l.id ? 'on' : ''}`} onClick={() => setF({ ...f, language: l.id })}>{l.label}</button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="label">Описание</span>
          <textarea className="textarea" value={f.description} onChange={set('description')} maxLength={1000}
            placeholder="Что внутри, для какой недели/экзамена, чем полезно" />
        </label>

        <div className="card-flat stack" style={{ gap: 12 }}>
          <div className="row" style={{ fontWeight: 600 }}><Shield size={18} /> Честная загрузка</div>
          <label className="check">
            <input type="checkbox" checked={honest} onChange={(e) => setHonest(e.target.checked)} />
            <span className="small">
              Я подтверждаю, что это мой собственный материал: <b>не оригинальный экзамен</b>, не ответы на текущие задания
              и <b>не учебник, защищённый авторским правом</b>. Нарушения удаляются модераторами.
            </span>
          </label>
        </div>

        <div className="spread">
          <span className="small muted">* — обязательные поля</span>
          <button className="btn btn-primary btn-lg" disabled={!ready || busy}>
            {busy ? 'Проверяем файл…' : 'Опубликовать'}
          </button>
        </div>
      </form>
    </div>
  );
}
