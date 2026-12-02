// In-browser mock of the PeerNotes API — used only in demo builds (VITE_DEMO=1).
// Mirrors server/src/routes/*. State lives in memory and resets on reload.
import seed from './seed.json';

const db = structuredClone(seed);
const CREDITS = { signupBonus: 20, uploadReward: 10, downloadCost: 2, flagsToAutoHide: 3 };
const DOMAINS = ['kbtu.kz'];
const PASSWORDS = {}; // demo users all use password123
let seq = 1000;
const now = () => new Date().toISOString();

class HttpError extends Error { constructor(status, error) { super(error); this.status = status; } }
const fail = (status, error) => { throw new HttpError(status, error); };

const byId = (arr, id) => arr.find((x) => x.id === Number(id));
const userFromToken = (token) => {
  const id = Number(String(token || '').replace('demo:', ''));
  return byId(db.users, id) || null;
};

function profile(u) {
  const courses = db.user_courses.filter((uc) => uc.user_id === u.id)
    .map((uc) => byId(db.courses, uc.course_id)).map(({ id, code, title }) => ({ id, code, title }))
    .sort((a, b) => a.code.localeCompare(b.code));
  return { ...u, courses };
}

function card(m) {
  const c = byId(db.courses, m.course_id);
  const t = byId(db.topics, m.topic_id);
  const te = byId(db.teachers, m.teacher_id);
  const votes = db.votes.filter((v) => v.material_id === m.id);
  return {
    ...m,
    course_code: c.code, course_title: c.title,
    topic_name: t.name, teacher_name: te?.name || null,
    author_name: byId(db.users, m.author_id).name,
    helpful: votes.filter((v) => v.helpful).length,
    not_helpful: votes.filter((v) => !v.helpful).length,
    downloads: db.downloads.filter((d) => d.material_id === m.id).length,
    comments: db.comments.filter((x) => x.material_id === m.id).length,
  };
}

const canSee = (m, u) => m.status === 'published' || m.author_id === u.id || u.role === 'moderator';
const log = (user_id, delta, reason, material_id = null) =>
  db.credit_log.push({ id: ++seq, user_id, delta, reason, material_id, created_at: now() });

function modCard(m) {
  const c = card(m);
  return { ...c, author_email: byId(db.users, m.author_id).email };
}

async function sha(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function sniff(bytes) {
  const s = (a, b) => String.fromCharCode(...bytes.slice(a, b));
  const hex = [...bytes.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (s(0, 5) === '%PDF-') return 'application/pdf';
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'image/webp';
  if (hex.startsWith('504b0304')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return null;
}
const toDataUrl = (file) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });

// ---------- Route handlers ----------
const routes = [];
const on = (method, pattern, fn, { auth = true, mod = false } = {}) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, fn, auth, mod });
};

on('POST', '/auth/register', ({ body }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const domain = email.split('@')[1] || '';
  if (!DOMAINS.some((d) => domain === d || domain.endsWith('.' + d))) fail(400, 'Регистрация только по университетской почте (@kbtu.kz)');
  if (!body.name?.trim()) fail(400, 'Укажите имя');
  if (!body.password || body.password.length < 8) fail(400, 'Пароль — минимум 8 символов');
  if (db.users.some((u) => u.email === email)) fail(409, 'Этот email уже зарегистрирован');
  const u = { id: ++seq, email, name: body.name.trim(), faculty: body.faculty || '', role: 'student', credits: CREDITS.signupBonus, created_at: now() };
  db.users.push(u);
  PASSWORDS[u.id] = body.password;
  (body.courseIds || []).forEach((cid) => db.user_courses.push({ user_id: u.id, course_id: cid }));
  log(u.id, CREDITS.signupBonus, 'Бонус за регистрацию');
  return { token: `demo:${u.id}`, user: profile(u) };
}, { auth: false });

on('POST', '/auth/login', ({ body }) => {
  const u = db.users.find((x) => x.email === String(body.email || '').trim().toLowerCase());
  if (!u || body.password !== (PASSWORDS[u.id] || 'password123')) fail(401, 'Неверный email или пароль');
  return { token: `demo:${u.id}`, user: profile(u) };
}, { auth: false });

on('GET', '/auth/me', ({ user }) => profile(user));
on('PUT', '/auth/me', ({ user, body }) => {
  if (body.name?.trim()) user.name = body.name.trim();
  if (typeof body.faculty === 'string') user.faculty = body.faculty;
  if (Array.isArray(body.courseIds)) {
    db.user_courses = db.user_courses.filter((uc) => uc.user_id !== user.id);
    body.courseIds.forEach((cid) => db.user_courses.push({ user_id: user.id, course_id: cid }));
  }
  return profile(user);
});
on('GET', '/auth/me/materials', ({ user }) => ({
  uploads: db.materials.filter((m) => m.author_id === user.id).map(card)
    .sort((a, b) => b.created_at.localeCompare(a.created_at)),
  downloads: db.downloads.filter((d) => d.user_id === user.id)
    .map((d) => ({ ...card(byId(db.materials, d.material_id)), downloaded_at: d.created_at }))
    .sort((a, b) => b.downloaded_at.localeCompare(a.downloaded_at)),
}));
on('GET', '/auth/me/credits', ({ user }) => ({
  balance: user.credits,
  log: db.credit_log.filter((l) => l.user_id === user.id)
    .map((l) => ({ ...l, material_title: byId(db.materials, l.material_id)?.title }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id),
}));

on('GET', '/catalog', () => {
  const courses = [...db.courses].sort((a, b) => a.code.localeCompare(b.code))
    .map((c) => ({ ...c, topics: db.topics.filter((t) => t.course_id === c.id).map(({ id, name }) => ({ id, name })) }));
  return {
    courses,
    teachers: [...db.teachers].sort((a, b) => a.name.localeCompare(b.name)),
    types: [{ id: 'notes', label: 'Конспект' }, { id: 'cheatsheet', label: 'Шпаргалка' }, { id: 'practice_test', label: 'Тренировочный тест' }],
    languages: [{ id: 'ru', label: 'Русский' }, { id: 'kk', label: 'Қазақша' }, { id: 'en', label: 'English' }],
    semesters: ['Fall 2024', 'Spring 2025', 'Fall 2025', 'Spring 2026', 'Fall 2026'],
    faculties: [...new Set(courses.map((c) => c.faculty))],
  };
}, { auth: false });

on('GET', '/catalog/contributors', () => db.users.map((u) => {
  const mats = db.materials.filter((m) => m.author_id === u.id && m.status === 'published');
  return { id: u.id, name: u.name, faculty: u.faculty, materials: mats.length,
    downloads: db.downloads.filter((d) => mats.some((m) => m.id === d.material_id)).length };
}).filter((x) => x.materials > 0).sort((a, b) => b.downloads - a.downloads || b.materials - a.materials).slice(0, 10), { auth: false });

on('GET', '/materials', ({ user, query: q }) => {
  let items = db.materials.filter((m) => m.status === 'published').map(card);
  const text = (q.get('q') || '').trim().toLowerCase();
  if (text) items = items.filter((m) => [m.title, m.description, m.course_code, m.course_title, m.topic_name].some((s) => s?.toLowerCase().includes(text)));
  for (const [k, f] of [['courseId', 'course_id'], ['topicId', 'topic_id'], ['teacherId', 'teacher_id']]) {
    if (q.get(k)) items = items.filter((m) => m[f] === Number(q.get(k)));
  }
  for (const k of ['type', 'language', 'semester']) if (q.get(k)) items = items.filter((m) => m[k] === q.get(k));
  if (q.get('myCourses') === '1') {
    const mine = db.user_courses.filter((uc) => uc.user_id === user.id).map((uc) => uc.course_id);
    items = items.filter((m) => mine.includes(m.course_id));
  }
  const sort = q.get('sort') || 'new';
  const byNew = (a, b) => (b.published_at || '').localeCompare(a.published_at || '');
  items.sort(sort === 'top' ? (a, b) => (b.helpful - b.not_helpful) - (a.helpful - a.not_helpful) || byNew(a, b)
    : sort === 'popular' ? (a, b) => b.downloads - a.downloads || byNew(a, b) : byNew);
  const page = Math.max(1, Number(q.get('page')) || 1);
  return { items: items.slice((page - 1) * 24, page * 24), page, hasMore: items.length > page * 24 };
});

on('POST', '/materials', async ({ user, form }) => {
  const b = Object.fromEntries([...form.entries()].filter(([k]) => k !== 'file'));
  const file = form.get('file');
  if (!file || !file.size) fail(400, 'Прикрепите файл');
  if (b.honestUpload !== 'true') fail(400, 'Подтвердите, что это честная загрузка');
  if (!b.title?.trim()) fail(400, 'Укажите название');
  const topic = db.topics.find((t) => t.id === Number(b.topicId) && t.course_id === Number(b.courseId));
  if (!topic) fail(400, 'Выберите курс и тему из списка');
  if (!b.type) fail(400, 'Выберите тип материала');
  if (file.size > 20 * 1024 * 1024) fail(413, 'Файл больше 20 МБ');
  const buf = await file.arrayBuffer();
  const mime = sniff(new Uint8Array(buf.slice(0, 16)));
  if (!mime) fail(415, 'Формат не поддерживается. Разрешены PDF, PNG, JPG, WEBP, DOCX');
  const hash = await sha(buf);
  db.hashes ||= {};
  if (db.hashes[hash]) fail(409, `Такой файл уже есть: «${byId(db.materials, db.hashes[hash]).title}»`);
  const m = {
    id: ++seq, author_id: user.id, title: b.title.trim(), description: (b.description || '').trim(),
    course_id: Number(b.courseId), topic_id: topic.id, teacher_id: b.teacherId ? Number(b.teacherId) : null,
    semester: b.semester, type: b.type, language: b.language, file_name: file.name, mime_type: mime,
    file_size: file.size, status: 'pending', reject_reason: null, created_at: now(), published_at: null,
  };
  db.materials.push(m);
  db.hashes[hash] = m.id;
  db.files[m.id] = await toDataUrl(file);
  if (mime.startsWith('image/')) db.previews[m.id] = db.files[m.id];
  return card(m);
});

on('GET', '/materials/:id', ({ user, params }) => {
  const m = byId(db.materials, params.id);
  if (!m || !canSee(m, user)) fail(404, 'Материал не найден');
  const vote = db.votes.find((v) => v.user_id === user.id && v.material_id === m.id);
  const dl = db.downloads.some((d) => d.user_id === user.id && d.material_id === m.id);
  const flag = db.flags.find((f) => f.user_id === user.id && f.material_id === m.id);
  const isAuthor = m.author_id === user.id;
  return { ...card(m), my_vote: vote ? vote.helpful : null, downloaded: dl, my_flag: flag?.reason || null,
    is_author: isAuthor, preview: db.previews[m.id] ? 'png' : null,
    download_cost: isAuthor || dl || user.role === 'moderator' ? 0 : CREDITS.downloadCost };
});

on('POST', '/materials/:id/download', ({ user, params }) => {
  const m = byId(db.materials, params.id);
  if (!m || !canSee(m, user)) fail(404, 'Материал не найден');
  const already = db.downloads.some((d) => d.user_id === user.id && d.material_id === m.id);
  if (!already && m.author_id !== user.id && user.role !== 'moderator') {
    if (user.credits < CREDITS.downloadCost) fail(402, `Недостаточно кредитов (нужно ${CREDITS.downloadCost}). Загрузите свой материал, чтобы заработать.`);
    user.credits -= CREDITS.downloadCost;
    log(user.id, -CREDITS.downloadCost, 'Скачивание', m.id);
    db.downloads.push({ user_id: user.id, material_id: m.id, created_at: now() });
  }
  return { url: `/api/materials/${m.id}/file` };
});

on('POST', '/materials/:id/vote', ({ user, params, body }) => {
  const m = byId(db.materials, params.id);
  if (!m || m.status !== 'published') fail(404, 'Материал не найден');
  if (m.author_id === user.id) fail(400, 'Нельзя оценивать свой материал');
  db.votes = db.votes.filter((v) => !(v.user_id === user.id && v.material_id === m.id));
  if (body.helpful !== null) db.votes.push({ user_id: user.id, material_id: m.id, helpful: !!body.helpful });
  const c = card(m);
  return { helpful: c.helpful, not_helpful: c.not_helpful, my_vote: body.helpful === null ? null : !!body.helpful };
});

on('GET', '/materials/:id/comments', ({ params }) => db.comments.filter((c) => c.material_id === Number(params.id))
  .map((c) => { const u = byId(db.users, c.user_id); return { ...c, author_name: u.name, author_role: u.role }; }));
on('POST', '/materials/:id/comments', ({ user, params, body }) => {
  const text = String(body.body || '').trim();
  if (!text) fail(400, 'Комментарий пустой');
  const c = { id: ++seq, user_id: user.id, material_id: Number(params.id), body: text, created_at: now() };
  db.comments.push(c);
  return { ...c, author_name: user.name, author_role: user.role };
});
on('DELETE', '/materials/:id/comments/:cid', ({ user, params }) => {
  db.comments = db.comments.filter((c) => !(c.id === Number(params.cid) && (c.user_id === user.id || user.role === 'moderator')));
  return null;
});

on('POST', '/materials/:id/flag', ({ user, params, body }) => {
  const m = byId(db.materials, params.id);
  if (!['duplicate', 'rules', 'quality'].includes(body.reason)) fail(400, 'Выберите причину');
  if (!m || m.status !== 'published') fail(404, 'Материал не найден');
  if (m.author_id === user.id) fail(400, 'Нельзя пожаловаться на свой материал');
  if (db.flags.some((f) => f.user_id === user.id && f.material_id === m.id)) fail(409, 'Вы уже отправили жалобу');
  db.flags.push({ id: ++seq, user_id: user.id, material_id: m.id, reason: body.reason, note: body.note || '', resolved: false, created_at: now() });
  const n = db.flags.filter((f) => f.material_id === m.id && !f.resolved).length;
  if (n >= CREDITS.flagsToAutoHide) m.status = 'hidden';
  return { ok: true, hidden: n >= CREDITS.flagsToAutoHide };
});

const removeMaterial = (id) => {
  db.materials = db.materials.filter((m) => m.id !== Number(id));
  for (const k of ['downloads', 'votes', 'comments', 'flags']) db[k] = db[k].filter((x) => x.material_id !== Number(id));
  return null;
};
on('DELETE', '/materials/:id', ({ user, params }) => {
  const m = byId(db.materials, params.id);
  if (!m) fail(404, 'Не найдено');
  if (m.author_id !== user.id && user.role !== 'moderator') fail(403, 'Нет доступа');
  return removeMaterial(m.id);
});

// ---------- Moderation ----------
on('GET', '/moderation/stats', () => ({
  pending: db.materials.filter((m) => m.status === 'pending').length,
  flagged: new Set(db.flags.filter((f) => !f.resolved).map((f) => f.material_id)).size,
  hidden: db.materials.filter((m) => m.status === 'hidden').length,
  published: db.materials.filter((m) => m.status === 'published').length,
}), { mod: true });
on('GET', '/moderation/queue', () => db.materials.filter((m) => m.status === 'pending').map(modCard), { mod: true });
on('GET', '/moderation/flags', () => {
  const ids = [...new Set(db.flags.filter((f) => !f.resolved).map((f) => f.material_id))];
  return ids.map((id) => byId(db.materials, id)).filter(Boolean).map((m) => ({
    ...modCard(m),
    flags: db.flags.filter((f) => f.material_id === m.id && !f.resolved)
      .map((f) => ({ reason: f.reason, note: f.note, user: byId(db.users, f.user_id).name, created_at: f.created_at })),
  }));
}, { mod: true });
on('POST', '/moderation/:id/approve', ({ params }) => {
  const m = byId(db.materials, params.id);
  if (!m || !['pending', 'rejected'].includes(m.status)) fail(404, 'Материал не в очереди');
  m.status = 'published'; m.published_at ||= now(); m.reject_reason = null;
  if (!db.credit_log.some((l) => l.material_id === m.id && l.reason === 'Материал опубликован')) {
    byId(db.users, m.author_id).credits += CREDITS.uploadReward;
    log(m.author_id, CREDITS.uploadReward, 'Материал опубликован', m.id);
  }
  return { ok: true };
}, { mod: true });
on('POST', '/moderation/:id/reject', ({ params, body }) => {
  const m = byId(db.materials, params.id);
  if (m?.status === 'pending') { m.status = 'rejected'; m.reject_reason = body.reason?.trim() || 'Не соответствует правилам'; }
  return { ok: true };
}, { mod: true });
on('POST', '/moderation/:id/hide', ({ params }) => {
  byId(db.materials, params.id).status = 'hidden';
  db.flags.forEach((f) => { if (f.material_id === Number(params.id)) f.resolved = true; });
  return { ok: true };
}, { mod: true });
on('POST', '/moderation/:id/restore', ({ params }) => {
  const m = byId(db.materials, params.id);
  m.status = 'published'; m.published_at ||= now();
  db.flags.forEach((f) => { if (f.material_id === m.id) f.resolved = true; });
  return { ok: true };
}, { mod: true });
on('DELETE', '/moderation/:id', ({ params }) => removeMaterial(params.id), { mod: true });

// ---------- Entry point used by api.js ----------
export async function mockFetch(path, { method = 'GET', body, form, token }) {
  await new Promise((r) => setTimeout(r, 120)); // feel like a network
  const [pathname, search = ''] = path.split('?');
  for (const r of routes) {
    const match = r.method === method && pathname.match(r.re);
    if (!match) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(match[i + 1])]));
    const user = userFromToken(token);
    try {
      if (r.auth && !user) fail(401, 'Требуется вход');
      if (r.mod && user.role !== 'moderator') fail(403, 'Только для модераторов');
      const data = await r.fn({ user, params, body: body || {}, form, query: new URLSearchParams(search) });
      return { status: data === null ? 204 : 200, data: data === null ? null : structuredClone(data) };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, data: { error: e.message } };
      console.error(e);
      return { status: 500, data: { error: 'Ошибка демо-сервера' } };
    }
  }
  return { status: 404, data: { error: 'Not found' } };
}

export const demoPreview = (id) => db.previews[id] || null;
export const demoFile = (id) => {
  const m = byId(db.materials, id);
  return m ? { url: db.files[id], name: m.file_name } : null;
};
