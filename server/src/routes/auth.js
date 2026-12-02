import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { query, tx } from '../db.js';
import { config, isUniversityEmail } from '../config.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { emailEnabled, sendCode } from '../email.js';

const r = Router();

async function loadProfile(userId) {
  const { rows: [user] } = await query(
    'SELECT id, email, name, faculty, role, credits, created_at FROM users WHERE id = $1', [userId]);
  const { rows: courses } = await query(
    `SELECT c.id, c.code, c.title FROM user_courses uc JOIN courses c ON c.id = uc.course_id
     WHERE uc.user_id = $1 ORDER BY c.code NULLS LAST, c.title`, [userId]);
  return { ...user, courses };
}

// ---------- Email confirmation code ----------
const hashCode = (userId, code) =>
  crypto.createHash('sha256').update(`${userId}:${code}:${config.jwtSecret}`).digest('hex');

// Creates a new 6-digit code (replacing the old one) and emails it
async function issueCode(user) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await query(
    `INSERT INTO email_codes (user_id, code_hash, expires_at, attempts, sent_at)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval, 0, now())
     ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
       attempts = 0, sent_at = now()`,
    [user.id, hashCode(user.id, code), String(config.code.ttlMinutes)]);
  await sendCode(user.email, code);
}

const needsCode = (email) => ({ needsVerification: true, email });

r.post('/register', async (req, res) => {
  const { email, password, name, faculty = '', courseIds = [] } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!isUniversityEmail(cleanEmail)) {
    return res.status(400).json({
      error: `Регистрация только по университетской почте (${config.allowedDomains.map((d) => '@' + d).join(', ')})`,
    });
  }
  if (!name?.trim()) return res.status(400).json({ error: 'Укажите имя' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Пароль — минимум 8 символов' });

  const verify = emailEnabled();
  const hash = await bcrypt.hash(password, 10);
  const { rows: [existing] } = await query('SELECT id, email_verified FROM users WHERE email = $1', [cleanEmail]);
  if (existing?.email_verified) return res.status(409).json({ error: 'Этот email уже зарегистрирован' });

  const user = await tx(async (c) => {
    let u;
    if (existing) {
      // Unconfirmed account: whoever can read this mailbox may claim it, so nobody can "reserve" someone else's email
      ({ rows: [u] } = await c.query(
        'UPDATE users SET password_hash = $2, name = $3, faculty = $4 WHERE id = $1 RETURNING id, email, role',
        [existing.id, hash, name.trim(), faculty.trim()]));
      await c.query('DELETE FROM user_courses WHERE user_id = $1', [u.id]);
    } else {
      ({ rows: [u] } = await c.query(
        `INSERT INTO users (email, password_hash, name, faculty, credits, email_verified)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, email, role`,
        [cleanEmail, hash, name.trim(), faculty.trim(), config.credits.signupBonus, !verify]));
      await c.query(`INSERT INTO credit_log (user_id, delta, reason) VALUES ($1, $2, 'Бонус за регистрацию')`,
        [u.id, config.credits.signupBonus]);
    }
    for (const cid of courseIds) {
      await c.query('INSERT INTO user_courses VALUES ($1, $2) ON CONFLICT DO NOTHING', [u.id, Number(cid)]);
    }
    return u;
  });

  if (!verify) return res.status(201).json({ token: signToken(user), user: await loadProfile(user.id) });
  try {
    await issueCode(user);
  } catch (e) {
    console.error('Email send failed:', e.message);
    return res.status(502).json({ error: 'Не удалось отправить письмо. Нажмите «Отправить код ещё раз».', ...needsCode(user.email) });
  }
  res.status(201).json(needsCode(user.email));
});

// Resend: at most once a minute; the answer does not reveal whether the email is registered
r.post('/send-code', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const { rows: [u] } = await query(
    `SELECT u.id, u.email, ec.sent_at > now() - ($2 || ' seconds')::interval AS too_soon
     FROM users u LEFT JOIN email_codes ec ON ec.user_id = u.id
     WHERE u.email = $1 AND NOT u.email_verified`, [email, String(config.code.resendSeconds)]);
  if (u?.too_soon) return res.status(429).json({ error: 'Новый код можно запросить через минуту' });
  if (u && emailEnabled()) {
    try { await issueCode(u); } catch (e) {
      console.error('Email send failed:', e.message);
      return res.status(502).json({ error: 'Не удалось отправить письмо, попробуйте позже' });
    }
  }
  res.json({ ok: true });
});

r.post('/verify', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const { rows: [row] } = await query(
    `SELECT u.id, ec.code_hash, ec.attempts, ec.expires_at < now() AS expired
     FROM users u JOIN email_codes ec ON ec.user_id = u.id
     WHERE u.email = $1 AND NOT u.email_verified`, [email]);
  if (!row || row.expired) return res.status(400).json({ error: 'Код истёк. Запросите новый код.' });
  if (row.attempts >= config.code.maxAttempts) {
    return res.status(400).json({ error: 'Слишком много попыток. Запросите новый код.' });
  }
  const ok = /^\d{6}$/.test(code) &&
    crypto.timingSafeEqual(Buffer.from(hashCode(row.id, code)), Buffer.from(row.code_hash));
  if (!ok) {
    await query('UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = $1', [row.id]);
    const left = config.code.maxAttempts - row.attempts - 1;
    return res.status(400).json({ error: left > 0 ? `Неверный код. Осталось попыток: ${left}` : 'Неверный код. Запросите новый код.' });
  }
  await tx(async (c) => {
    await c.query('UPDATE users SET email_verified = true WHERE id = $1', [row.id]);
    await c.query('DELETE FROM email_codes WHERE user_id = $1', [row.id]);
  });
  res.json({ token: signToken({ id: row.id, role: 'student' }), user: await loadProfile(row.id) });
});

r.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const { rows: [u] } = await query('SELECT * FROM users WHERE email = $1',
    [String(email || '').trim().toLowerCase()]);
  if (!u || !(await bcrypt.compare(password || '', u.password_hash))) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  if (!u.email_verified) {
    return res.status(403).json({ error: 'Сначала подтвердите почту кодом из письма', ...needsCode(u.email) });
  }
  res.json({ token: signToken(u), user: await loadProfile(u.id) });
});

r.get('/me', requireAuth, async (req, res) => {
  res.json(await loadProfile(req.user.id));
});

r.put('/me', requireAuth, async (req, res) => {
  const { name, faculty, courseIds } = req.body || {};
  await tx(async (c) => {
    if (name?.trim()) await c.query('UPDATE users SET name = $1 WHERE id = $2', [name.trim(), req.user.id]);
    if (typeof faculty === 'string') await c.query('UPDATE users SET faculty = $1 WHERE id = $2', [faculty.trim(), req.user.id]);
    if (Array.isArray(courseIds)) {
      await c.query('DELETE FROM user_courses WHERE user_id = $1', [req.user.id]);
      for (const cid of courseIds) await c.query('INSERT INTO user_courses VALUES ($1, $2)', [req.user.id, cid]);
    }
  });
  res.json(await loadProfile(req.user.id));
});

// "Мои материалы": uploads (any status) + downloads
r.get('/me/materials', requireAuth, async (req, res) => {
  const { rows: uploads } = await query(
    `SELECT m.id, m.title, m.type, m.status, m.reject_reason, m.created_at, COALESCE(c.code, c.title) AS course_code,
       (SELECT count(*) FROM downloads d WHERE d.material_id = m.id)::int AS downloads,
       (SELECT count(*) FROM votes v WHERE v.material_id = m.id AND v.helpful)::int AS helpful
     FROM materials m JOIN courses c ON c.id = m.course_id
     WHERE m.author_id = $1 ORDER BY m.created_at DESC`, [req.user.id]);
  const { rows: downloads } = await query(
    `SELECT m.id, m.title, m.type, m.status, d.created_at AS downloaded_at, COALESCE(c.code, c.title) AS course_code, u.name AS author_name
     FROM downloads d JOIN materials m ON m.id = d.material_id
     JOIN courses c ON c.id = m.course_id JOIN users u ON u.id = m.author_id
     WHERE d.user_id = $1 ORDER BY d.created_at DESC`, [req.user.id]);
  res.json({ uploads, downloads });
});

r.get('/me/credits', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT l.delta, l.reason, l.created_at, l.material_id, m.title AS material_title
     FROM credit_log l LEFT JOIN materials m ON m.id = l.material_id
     WHERE l.user_id = $1 ORDER BY l.created_at DESC LIMIT 50`, [req.user.id]);
  res.json({ balance: req.user.credits, log: rows });
});

export default r;
