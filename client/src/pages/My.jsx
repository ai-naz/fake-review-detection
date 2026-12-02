import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, TYPE_LABEL, STATUS_LABEL, timeAgo } from '../api';
import { useAuth } from '../context';
import { Coin, Download, ThumbUp, Upload } from '../components/Icons';

export default function My() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'uploads';
  const [data, setData] = useState(null);
  const [credits, setCredits] = useState(null);

  useEffect(() => {
    api('/auth/me/materials').then(setData);
    api('/auth/me/credits').then(setCredits);
  }, [user.credits]);

  if (!data) return <div className="spinner" />;
  const published = data.uploads.filter((u) => u.status === 'published');
  const totalDownloads = published.reduce((s, u) => s + u.downloads, 0);
  const totalHelpful = published.reduce((s, u) => s + u.helpful, 0);

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div className="spread">
        <div>
          <h1>Мои материалы</h1>
          <p className="muted" style={{ marginTop: 6 }}>Ваш вклад в сообщество и история кредитов.</p>
        </div>
        <Link to="/upload" className="btn btn-primary"><Upload size={16} /> Загрузить материал</Link>
      </div>

      <div className="stats">
        <div className="stat"><div className="n" style={{ color: 'var(--accent-text)' }}>{user.credits}</div><div className="l">Swap Credits</div></div>
        <div className="stat"><div className="n">{published.length}</div><div className="l">Опубликовано</div></div>
        <div className="stat"><div className="n">{totalDownloads}</div><div className="l">Скачали ваши материалы</div></div>
        <div className="stat"><div className="n">{totalHelpful}</div><div className="l">Отметок «полезно»</div></div>
      </div>

      <div>
        <div className="tabs">
          {[['uploads', `Загруженные · ${data.uploads.length}`], ['downloads', `Скачанные · ${data.downloads.length}`], ['credits', 'Кредиты']].map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>{l}</button>
          ))}
        </div>

        {tab === 'uploads' && (
          data.uploads.length === 0 ? (
            <div className="empty"><h3>Вы ещё ничего не загрузили</h3><p>Первый материал = +10 кредитов.</p></div>
          ) : (
            <div className="card" style={{ padding: '6px 22px' }}>
              {data.uploads.map((u) => (
                <div key={u.id} className="list-row">
                  <div className="grow">
                    <Link to={`/materials/${u.id}`} style={{ color: 'var(--text)', fontWeight: 500 }}>{u.title}</Link>
                    <div className="small muted">{u.course_code} · {TYPE_LABEL[u.type]} · {timeAgo(u.created_at)}</div>
                    {u.status === 'rejected' && u.reject_reason && <div className="small" style={{ color: 'var(--danger)' }}>{u.reject_reason}</div>}
                  </div>
                  <span className="small muted row" style={{ gap: 12 }}>
                    <span className="row" style={{ gap: 4 }}><Download size={14} /> {u.downloads}</span>
                    <span className="row" style={{ gap: 4 }}><ThumbUp size={14} /> {u.helpful}</span>
                  </span>
                  <span className={`tag tag-${u.status}`}>{STATUS_LABEL[u.status]}</span>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'downloads' && (
          data.downloads.length === 0 ? (
            <div className="empty"><h3>Пока нет скачанных материалов</h3><Link to="/">Перейти в каталог</Link></div>
          ) : (
            <div className="card" style={{ padding: '6px 22px' }}>
              {data.downloads.map((d) => (
                <div key={d.id} className="list-row">
                  <div className="grow">
                    <Link to={`/materials/${d.id}`} style={{ color: 'var(--text)', fontWeight: 500 }}>{d.title}</Link>
                    <div className="small muted">{d.course_code} · {TYPE_LABEL[d.type]} · автор {d.author_name}</div>
                  </div>
                  <span className="small muted">{timeAgo(d.downloaded_at)}</span>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'credits' && credits && (
          <div className="stack">
            <div className="alert alert-info small">
              Как это работает: <b>+20</b> при регистрации · <b>+10</b> за каждый опубликованный материал · <b>−2</b> за скачивание чужого материала (повторно — бесплатно).
            </div>
            <div className="card" style={{ padding: '6px 22px' }}>
              {credits.log.map((l, i) => (
                <div key={i} className="list-row">
                  <Coin size={18} />
                  <div className="grow">
                    <div style={{ fontWeight: 500 }}>{l.reason}</div>
                    {l.material_title && <Link to={`/materials/${l.material_id}`} className="small">{l.material_title}</Link>}
                  </div>
                  <span className="small muted">{timeAgo(l.created_at)}</span>
                  <b style={{ color: l.delta > 0 ? 'var(--ok)' : 'var(--danger)', minWidth: 40, textAlign: 'right' }}>
                    {l.delta > 0 ? '+' : ''}{l.delta}
                  </b>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
