import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';

export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, { expiresIn: '7d' });
}

// Loads req.user from "Authorization: Bearer <token>" (or ?token= for file downloads)
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
  if (!token) return res.status(401).json({ error: 'Требуется вход' });
  try {
    const { id } = jwt.verify(token, config.jwtSecret);
    const { rows } = await query(
      'SELECT id, email, name, faculty, role, credits FROM users WHERE id = $1', [id]);
    if (!rows[0]) return res.status(401).json({ error: 'Пользователь не найден' });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Сессия истекла, войдите снова' });
  }
}

export function requireModerator(req, res, next) {
  if (req.user?.role !== 'moderator') return res.status(403).json({ error: 'Только для модераторов' });
  next();
}
