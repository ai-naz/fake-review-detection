import { Link } from 'react-router-dom';
import Preview from './Preview';
import { TYPE_LABEL, LANG_LABEL } from '../api';
import { ThumbUp, Download, Chat } from './Icons';

export default function MaterialCard({ m }) {
  return (
    <Link to={`/materials/${m.id}`} className="mcard">
      <div className="mcard-thumb">
        <Preview id={m.id} mime={m.mime_type} width={240} />
      </div>
      <div className="mcard-body">
        <div className="row" style={{ gap: 6 }}>
          <span className={`tag tag-${m.type}`}>{TYPE_LABEL[m.type]}</span>
          <span className="tag">{m.course_code || m.course_title}</span>
          <span className="tag">{LANG_LABEL[m.language]}</span>
        </div>
        <div className="mcard-title">{m.title}</div>
        <div className="small muted">{m.topic_name} · {m.author_name}</div>
        <div className="mcard-meta">
          <span title="Полезно"><ThumbUp size={14} /> {m.helpful}</span>
          <span title="Скачиваний"><Download size={14} /> {m.downloads}</span>
          <span title="Комментарии"><Chat size={14} /> {m.comments}</span>
        </div>
      </div>
    </Link>
  );
}
