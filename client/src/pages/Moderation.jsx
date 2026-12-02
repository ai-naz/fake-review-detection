import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadFile, TYPE_LABEL, FLAG_LABEL, STATUS_LABEL, timeAgo, fmtSize } from '../api';
import { useToast } from '../context';
import Preview from '../components/Preview';
import { Check, X, EyeOff, Eye, Trash, Download, Flag } from '../components/Icons';

function Item({ m, children }) {
  return (
    <div className="card mod-item">
      <div className="mod-thumb"><Preview id={m.id} mime={m.mime_type} width={150} /></div>
      <div className="stack" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className={`tag tag-${m.type}`}>{TYPE_LABEL[m.type]}</span>
          <span className="tag">{m.course_code}</span>
          <span className="tag">{m.topic_name}</span>
          <span className={`tag tag-${m.status}`}>{STATUS_LABEL[m.status]}</span>
        </div>
        <Link to={`/materials/${m.id}`} className="serif" style={{ fontSize: 19, color: 'var(--text)' }}>{m.title}</Link>
        {m.description && <p className="small muted">{m.description}</p>}
        <div className="small muted">
          {m.author_name} ({m.author_email}) · {m.file_name} · {fmtSize(m.file_size)} · {timeAgo(m.created_at)}
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Moderation() {
  const notify = useToast();
  const [tab, setTab] = useState('queue');
  const [stats, setStats] = useState(null);
  const [queue, setQueue] = useState(null);
  const [flags, setFlags] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    api('/moderation/stats').then(setStats);
    api('/moderation/queue').then(setQueue);
    api('/moderation/flags').then(setFlags);
  }, []);
  useEffect(load, [load]);

  const act = async (id, action, body, msg) => {
    try {
      await api(`/moderation/${id}${action ? '/' + action : ''}`, { method: action ? 'POST' : 'DELETE', body });
      notify(msg);
      setRejecting(null); setReason('');
      load();
    } catch (e) { notify(e.message); }
  };

  return (
    <div className="stack" style={{ gap: 26 }}>
      <div>
        <h1>Модерация QA/CM</h1>
        <p className="muted" style={{ marginTop: 6 }}>Автопроверка уже отсеяла неверные форматы и точные дубликаты. Проверьте честность контента.</p>
      </div>

      {stats && (
        <div className="stats">
          <div className="stat"><div className="n" style={{ color: 'var(--warn)' }}>{stats.pending}</div><div className="l">Ждут проверки</div></div>
          <div className="stat"><div className="n" style={{ color: 'var(--danger)' }}>{stats.flagged}</div><div className="l">С жалобами</div></div>
          <div className="stat"><div className="n">{stats.hidden}</div><div className="l">Скрыто</div></div>
          <div className="stat"><div className="n" style={{ color: 'var(--ok)' }}>{stats.published}</div><div className="l">Опубликовано</div></div>
        </div>
      )}

      <div>
        <div className="tabs">
          <button className={tab === 'queue' ? 'on' : ''} onClick={() => setTab('queue')}>Очередь · {queue?.length ?? '…'}</button>
          <button className={tab === 'flags' ? 'on' : ''} onClick={() => setTab('flags')}>Жалобы · {flags?.length ?? '…'}</button>
        </div>

        {tab === 'queue' && (
          !queue ? <div className="spinner" /> : queue.length === 0 ? (
            <div className="empty"><h3>Очередь пуста</h3><p>Все новые материалы проверены.</p></div>
          ) : (
            <div className="stack">
              {queue.map((m) => (
                <Item key={m.id} m={m}>
                  {rejecting === m.id ? (
                    <form className="row" onSubmit={(e) => { e.preventDefault(); act(m.id, 'reject', { reason }, 'Материал отклонён'); }}>
                      <input className="input" style={{ flex: 1, minWidth: 220 }} autoFocus placeholder="Причина (увидит автор)"
                        value={reason} onChange={(e) => setReason(e.target.value)} />
                      <button className="btn btn-danger">Отклонить</button>
                      <button type="button" className="btn btn-ghost" onClick={() => setRejecting(null)}>Отмена</button>
                    </form>
                  ) : (
                    <div className="row">
                      <button className="btn btn-primary btn-sm" onClick={() => act(m.id, 'approve', undefined, 'Опубликовано, автору +10 кредитов')}>
                        <Check size={15} /> Опубликовать
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => setRejecting(m.id)}><X size={15} /> Отклонить</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => downloadFile(m.id) || notify('В демо-версии файл не скачивается')}><Download size={15} /> Открыть файл</button>
                    </div>
                  )}
                </Item>
              ))}
            </div>
          )
        )}

        {tab === 'flags' && (
          !flags ? <div className="spinner" /> : flags.length === 0 ? (
            <div className="empty"><h3>Жалоб нет</h3><p>Сообщество довольно контентом.</p></div>
          ) : (
            <div className="stack">
              {flags.map((m) => (
                <Item key={m.id} m={m}>
                  <div className="card-flat stack" style={{ padding: 14, gap: 8 }}>
                    {m.flags.map((fl, i) => (
                      <div key={i} className="small row" style={{ gap: 8, alignItems: 'flex-start' }}>
                        <Flag size={14} style={{ color: 'var(--danger)', marginTop: 3 }} />
                        <span><b>{FLAG_LABEL[fl.reason]}</b> — {fl.user}{fl.note && `: «${fl.note}»`} <span className="muted">· {timeAgo(fl.created_at)}</span></span>
                      </div>
                    ))}
                  </div>
                  <div className="row">
                    <button className="btn btn-sm btn-ok" onClick={() => act(m.id, 'restore', undefined, 'Жалобы отклонены, материал в каталоге')}>
                      <Eye size={15} /> Оставить
                    </button>
                    <button className="btn btn-sm" onClick={() => act(m.id, 'hide', undefined, 'Материал скрыт')}>
                      <EyeOff size={15} /> Скрыть
                    </button>
                    {deleting === m.id ? (
                      <span className="confirm-row">
                        <button className="btn btn-sm btn-danger" onClick={() => { setDeleting(null); act(m.id, '', undefined, 'Материал удалён'); }}>Да, удалить навсегда</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => setDeleting(null)}>Отмена</button>
                      </span>
                    ) : (
                      <button className="btn btn-sm btn-danger" onClick={() => setDeleting(m.id)}><Trash size={15} /> Удалить</button>
                    )}
                  </div>
                </Item>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
