import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, courseLabel, downloadFile, TYPE_LABEL, STATUS_LABEL, FLAG_LABEL, timeAgo, initials, fmtSize } from '../api';
import { useAuth, useToast } from '../context';
import Preview from '../components/Preview';
import { Back, Download, ThumbUp, ThumbDown, Flag, Trash, Coin } from '../components/Icons';

const LANG_FULL = { ru: 'Русский', kk: 'Қазақша', en: 'English' };

function FlagModal({ onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="modal-back" onClick={onClose}>
      <form className="modal stack" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onSubmit(reason, note); }}>
        <h3>Пожаловаться на материал</h3>
        <p className="small muted">Жалоба уйдёт модераторам QA/CM. После нескольких жалоб материал скрывается автоматически.</p>
        <div className="stack" style={{ gap: 8 }}>
          {Object.entries(FLAG_LABEL).map(([k, l]) => (
            <label key={k} className="check">
              <input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
        <textarea className="textarea" placeholder="Комментарий (необязательно)" value={note}
          onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Отмена</button>
          <button className="btn btn-primary" disabled={!reason}>Отправить</button>
        </div>
      </form>
    </div>
  );
}

export default function Material() {
  const { id } = useParams();
  const { user, refresh } = useAuth();
  const notify = useToast();
  const nav = useNavigate();
  const [m, setM] = useState(null);
  const [err, setErr] = useState('');
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [flagOpen, setFlagOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setM(null); setErr('');
    api(`/materials/${id}`).then(setM).catch((e) => setErr(e.message));
    api(`/materials/${id}/comments`).then(setComments).catch(() => {});
  }, [id]);

  if (err) return <div className="empty"><h3>{err}</h3><Link to="/">Вернуться в каталог</Link></div>;
  if (!m) return <div className="spinner" />;

  const download = async () => {
    setBusy(true);
    try {
      await api(`/materials/${id}/download`, { method: 'POST' });
      const started = downloadFile(id);
      const paid = m.download_cost > 0 ? `Списано ${m.download_cost} кредита. ` : '';
      notify(started ? paid || 'Скачивание началось' : `${paid}Доступ открыт — в демо-версии сам файл не скачивается`);
      setM({ ...m, downloaded: true, download_cost: 0, downloads: m.downloaded ? m.downloads : m.downloads + 1 });
      refresh();
    } catch (e) { notify(e.message); } finally { setBusy(false); }
  };

  const vote = async (helpful) => {
    const next = m.my_vote === helpful ? null : helpful;
    try {
      const r = await api(`/materials/${id}/vote`, { method: 'POST', body: { helpful: next } });
      setM({ ...m, ...r });
    } catch (e) { notify(e.message); }
  };

  const comment = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      const c = await api(`/materials/${id}/comments`, { method: 'POST', body: { body } });
      setComments([...comments, c]);
      setBody('');
    } catch (e) { notify(e.message); }
  };

  const removeComment = async (cid) => {
    await api(`/materials/${id}/comments/${cid}`, { method: 'DELETE' });
    setComments(comments.filter((c) => c.id !== cid));
  };

  const flag = async (reason, note) => {
    try {
      const r = await api(`/materials/${id}/flag`, { method: 'POST', body: { reason, note } });
      setFlagOpen(false);
      setM({ ...m, my_flag: reason });
      notify(r.hidden ? 'Спасибо! Материал скрыт до проверки модератором' : 'Спасибо! Жалоба отправлена модераторам');
    } catch (e) { setFlagOpen(false); notify(e.message); }
  };

  const remove = async () => {
    await api(`/materials/${id}`, { method: 'DELETE' });
    notify('Материал удалён');
    nav(user.role === 'moderator' ? '/moderation' : '/my');
  };

  const published = m.status === 'published';

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => nav(-1)} style={{ marginBottom: 18 }}><Back size={16} /> Назад</button>
      <div className="detail">
        <div className="preview-frame">
          <Preview id={m.id} mime={m.mime_type} width={520} />
          {m.preview && !m.downloaded && !m.is_author && (
            <div className="preview-note">Превью — только первая страница. Скачайте, чтобы открыть весь файл.</div>
          )}
        </div>

        <div className="stack" style={{ gap: 22 }}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 6 }}>
              <span className={`tag tag-${m.type}`}>{TYPE_LABEL[m.type]}</span>
              <span className="tag">{m.course_code || m.course_title}</span>
              {!published && <span className={`tag tag-${m.status}`}>{STATUS_LABEL[m.status]}</span>}
            </div>
            <h1 style={{ fontSize: 32 }}>{m.title}</h1>
            {m.description && <p className="muted" style={{ fontSize: 16 }}>{m.description}</p>}
            {m.status === 'rejected' && m.reject_reason && (
              <div className="alert alert-error">Причина отклонения: {m.reject_reason}</div>
            )}
          </div>

          <div className="card stack">
            <div className="spread">
              <div>
                <div style={{ fontWeight: 600 }}>
                  {m.download_cost > 0 ? `Стоимость: ${m.download_cost} кредита` : m.downloaded ? 'Уже у вас' : 'Бесплатно для вас'}
                </div>
                <div className="small muted">
                  {m.download_cost > 0 ? `У вас ${user.credits} кредитов · повторное скачивание бесплатно` : 'Можно скачивать повторно без списания'}
                </div>
              </div>
              <button className="btn btn-primary btn-lg" onClick={download} disabled={busy}>
                {m.download_cost > 0 ? <Coin size={18} /> : <Download size={18} />}
                {m.downloaded || m.is_author ? 'Скачать' : 'Скачать файл'}
              </button>
            </div>
            {m.download_cost > user.credits && (
              <div className="alert alert-warn small">
                Не хватает кредитов. <Link to="/upload">Загрузите свой материал</Link> — +10 кредитов после публикации.
              </div>
            )}
          </div>

          {published && (
            <div className="spread">
              <div className="vote">
                <button className={m.my_vote === true ? 'on-up' : ''} onClick={() => vote(true)} disabled={m.is_author} title="Полезно">
                  <ThumbUp size={16} /> Полезно · {m.helpful}
                </button>
                <button className={m.my_vote === false ? 'on-down' : ''} onClick={() => vote(false)} disabled={m.is_author} title="Не полезно">
                  <ThumbDown size={16} /> {m.not_helpful}
                </button>
              </div>
              <div className="row">
                {!m.is_author && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setFlagOpen(true)} disabled={!!m.my_flag}>
                    <Flag size={15} /> {m.my_flag ? 'Жалоба отправлена' : 'Пожаловаться'}
                  </button>
                )}
              </div>
            </div>
          )}

          <dl className="meta-list">
            <dt>Курс</dt><dd>{courseLabel({ code: m.course_code, title: m.course_title })}</dd>
            <dt>Тема</dt><dd>{m.topic_name}</dd>
            {m.teacher_name && <><dt>Преподаватель</dt><dd>{m.teacher_name}</dd></>}
            <dt>Семестр</dt><dd>{m.semester}</dd>
            <dt>Язык</dt><dd>{LANG_FULL[m.language]}</dd>
            <dt>Автор</dt><dd>{m.author_name}</dd>
            <dt>Файл</dt><dd>{m.mime_type.split('/')[1].toUpperCase().replace(/.*WORDPROCESSINGML.*/, 'DOCX')} · {fmtSize(m.file_size)}</dd>
            <dt>Скачиваний</dt><dd>{m.downloads}</dd>
            <dt>Добавлен</dt><dd>{timeAgo(m.published_at || m.created_at)}</dd>
          </dl>

          {(m.is_author || user.role === 'moderator') && (
            <div>
              {confirmDelete ? (
                <span className="confirm-row">
                  <span className="small">Удалить навсегда?</span>
                  <button className="btn btn-danger btn-sm" onClick={remove}>Да, удалить</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>Отмена</button>
                </span>
              ) : (
                <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}><Trash size={15} /> Удалить материал</button>
              )}
            </div>
          )}
        </div>
      </div>

      {published && (
        <section style={{ marginTop: 48, maxWidth: 760 }}>
          <h2>Комментарии <span className="muted" style={{ fontSize: 18 }}>{comments.length}</span></h2>
          <form onSubmit={comment} className="stack" style={{ marginTop: 16, gap: 10 }}>
            <textarea className="textarea" placeholder="Помог материал? Нашли ошибку? Напишите автору…"
              value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
            <div><button className="btn btn-primary" disabled={!body.trim()}>Отправить</button></div>
          </form>
          <div style={{ marginTop: 20 }}>
            {comments.length === 0 && <p className="muted">Пока нет комментариев — будьте первым.</p>}
            {comments.map((c) => (
              <div key={c.id} className="comment">
                <span className="avatar">{initials(c.author_name)}</span>
                <div style={{ flex: 1 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <b style={{ fontWeight: 600, fontSize: 14 }}>{c.author_name}</b>
                    {c.author_role === 'moderator' && <span className="tag">модератор</span>}
                    {c.user_id === m.author_id && <span className="tag tag-cheatsheet">автор</span>}
                    <span className="small muted">{timeAgo(c.created_at)}</span>
                    {(c.user_id === user.id || user.role === 'moderator') && (
                      <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', height: 26 }} onClick={() => removeComment(c.id)}>Удалить</button>
                    )}
                  </div>
                  <p style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{c.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {flagOpen && <FlagModal onClose={() => setFlagOpen(false)} onSubmit={flag} />}
    </>
  );
}
