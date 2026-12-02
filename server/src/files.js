import crypto from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { query } from './db.js';

// Files are stored in PostgreSQL (table "files"), not on the server disk:
// free hosts wipe the disk on every redeploy, the database keeps them.

// Detect the real format from magic bytes, never trust the extension / client mime type.
export function sniffFormat(buf) {
  const hex = buf.subarray(0, 8).toString('hex');
  if (buf.subarray(0, 5).toString() === '%PDF-') return { ext: 'pdf', mime: 'application/pdf', kind: 'pdf' };
  if (hex.startsWith('89504e470d0a1a0a')) return { ext: 'png', mime: 'image/png', kind: 'image' };
  if (hex.startsWith('ffd8ff')) return { ext: 'jpg', mime: 'image/jpeg', kind: 'image' };
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP')
    return { ext: 'webp', mime: 'image/webp', kind: 'image' };
  // .docx is a zip that contains "word/document.xml"
  if (hex.startsWith('504b0304') && buf.includes('word/'))
    return { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'docx' };
  return null;
}

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function putFile(db, materialId, kind, mime, buf) {
  await db.query(
    `INSERT INTO files (material_id, kind, mime, data) VALUES ($1, $2, $3, $4)
     ON CONFLICT (material_id, kind) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data`,
    [materialId, kind, mime, buf]);
}

export const saveOriginal = (materialId, mime, buf, db = { query }) => putFile(db, materialId, 'original', mime, buf);

// Builds a preview that never contains more than the first page.
// Returns true if a preview was stored (docx has no preview).
export async function buildPreview(materialId, buf, kind, db = { query }) {
  if (kind === 'pdf') {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const [first] = await out.copyPages(src, [0]);
    out.addPage(first);
    await putFile(db, materialId, 'preview', 'application/pdf', Buffer.from(await out.save()));
    return true;
  }
  if (kind === 'image') {
    const webp = await sharp(buf).rotate().resize({ width: 520, withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
    await putFile(db, materialId, 'preview', 'image/webp', webp);
    return true;
  }
  return false;
}

// Only metadata, no bytes: used on the details page.
export async function findPreview(materialId) {
  const { rows: [f] } = await query(`SELECT mime FROM files WHERE material_id = $1 AND kind = 'preview'`, [materialId]);
  if (!f) return null;
  return { ext: f.mime === 'application/pdf' ? 'pdf' : 'webp', mime: f.mime };
}

export async function readFile(materialId, kind) {
  const { rows: [f] } = await query('SELECT mime, data FROM files WHERE material_id = $1 AND kind = $2', [materialId, kind]);
  return f || null;
}
