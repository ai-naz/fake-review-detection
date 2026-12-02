const TOKEN_KEY = 'peernotes_token';

// Demo build (npm run build:demo) swaps the real backend for an in-browser mock
export const DEMO = import.meta.env.VITE_DEMO === '1';
const mock = DEMO ? await import('./demo/mockApi.js') : null;

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setToken = (t) => {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
};

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

// Small fetch wrapper: JSON in/out, auth header, readable errors
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let status, data;
  if (mock) {
    ({ status, data } = await mock.mockFetch(path, { method, body, form, token }));
  } else {
    const res = await fetch(`/api${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    status = res.status;
    data = status === 204 ? null : await res.json().catch(() => ({}));
  }
  if (status === 204) return null;
  const res = { ok: status >= 200 && status < 300, status };
  if (!res.ok) {
    if (res.status === 401 && token) { setToken(null); window.dispatchEvent(new Event('auth:logout')); }
    throw new ApiError(data.error || 'Что-то пошло не так', res.status, data);
  }
  return data;
}

export const previewUrl = (id) =>
  mock ? mock.demoPreview(id) : `/api/materials/${id}/preview?token=${encodeURIComponent(getToken() || '')}`;
export const fileUrl = (id) =>
  mock ? mock.demoFile(id)?.url : `/api/materials/${id}/file?token=${encodeURIComponent(getToken() || '')}`;

// Starts the browser download of the full file.
// Returns false in the demo build, where there is no real file server.
export function downloadFile(id) {
  if (mock) return false;
  const a = document.createElement('a');
  a.href = fileUrl(id);
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}

// Labels
export const TYPE_LABEL = { notes: 'Конспект', cheatsheet: 'Шпаргалка', practice_test: 'Тест' };
export const LANG_LABEL = { ru: 'Рус', kk: 'Қаз', en: 'Eng' };
// Courses added by students have no code, only a name
export const courseLabel = (c) => (c.code ? `${c.code} · ${c.title}` : c.title);

export const STATUS_LABEL = { pending: 'На модерации', published: 'Опубликован', rejected: 'Отклонён', hidden: 'Скрыт' };
export const FLAG_LABEL = { duplicate: 'Дубликат', rules: 'Нарушение правил', quality: 'Плохое качество' };

export function timeAgo(date) {
  const s = (Date.now() - new Date(date).getTime()) / 1000;
  if (s < 60) return 'только что';
  if (s < 3600) return `${Math.floor(s / 60)} мин назад`;
  if (s < 86400) return `${Math.floor(s / 3600)} ч назад`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} дн назад`;
  return new Date(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const initials = (name = '') => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const fmtSize = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);
