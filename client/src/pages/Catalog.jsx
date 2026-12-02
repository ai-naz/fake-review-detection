import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, courseLabel } from '../api';
import { useAuth, useCatalog } from '../context';
import MaterialCard from '../components/MaterialCard';
import { Search, Sliders, Upload, Sparkle } from '../components/Icons';
import Preview from '../components/Preview';

const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

const FILTER_KEYS = ['courseId', 'topicId', 'teacherId', 'type', 'language', 'semester', 'myCourses'];

export default function Catalog() {
  const { user } = useAuth();
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [data, setData] = useState({ items: [], hasMore: false, page: 1 });
  const [loading, setLoading] = useState(true);
  const [leaders, setLeaders] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [top, setTop] = useState(null);

  const sort = params.get('sort') || 'new';
  const qs = params.toString();

  useEffect(() => {
    api('/catalog/contributors').then(setLeaders).catch(() => {});
    api('/materials?sort=popular').then((r) => setTop(r.items[0] || null)).catch(() => {});
  }, []);

  // Debounced text search → URL
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      q ? next.set('q', q) : next.delete('q');
      if (next.toString() !== params.toString()) setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLoading(true);
    api(`/materials?${qs}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [qs]);

  const loadMore = async () => {
    const next = new URLSearchParams(params);
    next.set('page', data.page + 1);
    const more = await api(`/materials?${next}`);
    setData({ ...more, items: [...data.items, ...more.items] });
  };

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key === 'courseId') next.delete('topicId');
    setParams(next);
  };

  const topics = useMemo(
    () => catalog?.courses.find((c) => String(c.id) === params.get('courseId'))?.topics || [],
    [catalog, params]);
  const activeCount = FILTER_KEYS.filter((k) => params.get(k)).length;

  return (
    <>
      <section className="hero glass">
        <div>
          <p className="hero-hello">Привет, {user.name.split(' ')[0]}</p>
          <h1>Конспекты от тех, кто уже сдал</h1>
          <p className="hero-sub grad-text">Готовься по материалам своего курса</p>
          <p className="hero-lead">Шпаргалки, конспекты и тренировочные тесты студентов KBTU — с превью первой страницы и оценками.</p>
          <div className="search-bar">
            <Search size={20} />
            <input className="input" placeholder="Поиск по названию, курсу или теме…" value={q}
              onChange={(e) => setQ(e.target.value)} aria-label="Поиск" />
          </div>
          {catalog && (
            <div className="hero-courses">
              <span className="label">Популярные курсы</span>
              <div className="row" style={{ gap: 22 }}>
                {catalog.courses.slice(0, 5).map((c) => (
                  <button key={c.id} className="course-link" title={c.title} onClick={() => setFilter('courseId', String(c.id))}>{c.code || c.title}</button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-frame">
            <div className="hero-frame-inner">
              {top && <Preview id={top.id} mime={top.mime_type} width={260} />}
            </div>
          </div>
          <div className="float-card tr">
            <div className="n">{user.credits}</div>
            <div className="l">кредитов<br />на скачивания</div>
          </div>
          {leaders[0] && (
            <div className="float-card br">
              <div className="l" style={{ marginTop: 0 }}>Топ автор недели</div>
              <div style={{ fontWeight: 800, fontSize: 17, marginTop: 4 }}>{leaders[0].name}</div>
              <div className="l">{leaders[0].downloads} {plural(leaders[0].downloads, 'скачивание', 'скачивания', 'скачиваний')}</div>
            </div>
          )}
          <span className="float-orb"><Sparkle size={24} /></span>
        </div>
      </section>

      <div className="catalog">
        <aside className={`filters ${showFilters ? '' : 'collapsed'}`}>
          <button className="btn filters-toggle" onClick={() => setShowFilters(!showFilters)}>
            <Sliders size={16} /> Фильтры {activeCount > 0 && `· ${activeCount}`}
          </button>
          <div className="filters-body stack glass">
            <div className="spread">
              <h3>Фильтры</h3>
              {activeCount > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={() => {
                  const next = new URLSearchParams();
                  if (params.get('q')) next.set('q', params.get('q'));
                  setParams(next);
                }}>Сбросить</button>
              )}
            </div>
            <label className="check">
              <input type="checkbox" checked={params.get('myCourses') === '1'}
                onChange={(e) => setFilter('myCourses', e.target.checked ? '1' : '')} />
              <span>Только мои курсы</span>
            </label>
            <label className="field">
              <span className="label">Курс</span>
              <select className="select" value={params.get('courseId') || ''} onChange={(e) => setFilter('courseId', e.target.value)}>
                <option value="">Все курсы</option>
                {catalog?.courses.map((c) => <option key={c.id} value={c.id}>{courseLabel(c)}</option>)}
              </select>
            </label>
            {topics.length > 0 && (
              <label className="field">
                <span className="label">Тема</span>
                <select className="select" value={params.get('topicId') || ''} onChange={(e) => setFilter('topicId', e.target.value)}>
                  <option value="">Все темы</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
            <div className="field">
              <span className="label">Тип материала</span>
              <div className="chips">
                {catalog?.types.map((t) => (
                  <button key={t.id} className={`chip ${params.get('type') === t.id ? 'on' : ''}`}
                    onClick={() => setFilter('type', params.get('type') === t.id ? '' : t.id)}>{t.label}</button>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="label">Язык</span>
              <div className="chips">
                {catalog?.languages.map((l) => (
                  <button key={l.id} className={`chip ${params.get('language') === l.id ? 'on' : ''}`}
                    onClick={() => setFilter('language', params.get('language') === l.id ? '' : l.id)}>{l.label}</button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="label">Преподаватель</span>
              <select className="select" value={params.get('teacherId') || ''} onChange={(e) => setFilter('teacherId', e.target.value)}>
                <option value="">Любой</option>
                {catalog?.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="label">Семестр</span>
              <select className="select" value={params.get('semester') || ''} onChange={(e) => setFilter('semester', e.target.value)}>
                <option value="">Любой</option>
                {catalog?.semesters.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>

            {leaders.length > 0 && (
              <div className="leaderboard" style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <h3 style={{ fontSize: 16 }}>Топ авторов</h3>
                <ol>
                  {leaders.slice(0, 5).map((l, i) => (
                    <li key={l.id}>
                      <span className={`rank ${i === 0 ? 'gold' : ''}`}>{i + 1}</span>
                      <span style={{ flex: 1 }}>{l.name}</span>
                      <span className="small muted">{l.downloads} скач.</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </aside>

        <section>
          <div className="spread" style={{ marginBottom: 16 }}>
            <span className="muted small">{loading ? 'Ищем…' : `${data.items.length}${data.hasMore ? '+' : ''} материалов`}</span>
            <div className="chips">
              {[['new', 'Новые'], ['top', 'Лучшие'], ['popular', 'Популярные']].map(([k, l]) => (
                <button key={k} className={`chip ${sort === k ? 'on' : ''}`} onClick={() => setFilter('sort', k === 'new' ? '' : k)}>{l}</button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="materials-grid">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="mcard skeleton" style={{ height: 300 }} />)}
            </div>
          ) : data.items.length === 0 ? (
            <div className="empty card">
              <h3>Ничего не нашлось</h3>
              <p>Попробуйте другие фильтры — или станьте первым, кто загрузит материал по этой теме.</p>
              <Link to="/upload" className="btn btn-primary" style={{ marginTop: 18 }}><Upload size={16} /> Загрузить</Link>
            </div>
          ) : (
            <>
              <div className="materials-grid">
                {data.items.map((m) => <MaterialCard key={m.id} m={m} />)}
              </div>
              {data.hasMore && (
                <div style={{ textAlign: 'center', marginTop: 24 }}>
                  <button className="btn" onClick={loadMore}>Показать ещё</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
