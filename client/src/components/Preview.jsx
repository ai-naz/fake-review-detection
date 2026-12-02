import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { previewUrl, DEMO } from '../api';
import { File } from './Icons';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const kindOf = (mime, id) =>
  DEMO ? (previewUrl(id) ? 'image' : 'other')
  : mime === 'application/pdf' ? 'pdf' : mime?.startsWith('image/') ? 'image' : 'other';

// Renders the server-generated first-page preview. Lazy: only loads when scrolled into view.
export default function Preview({ id, mime, width = 480 }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const kind = kindOf(mime, id);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || kind !== 'pdf') return;
    let cancelled = false;
    let task;
    (async () => {
      try {
        task = pdfjs.getDocument({ url: previewUrl(id) });
        const doc = await task.promise;
        const page = await doc.getPage(1);
        if (cancelled || !canvas.current) return;
        const base = page.getViewport({ scale: 1 });
        const scale = (width / base.width) * Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale });
        const c = canvas.current;
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
      } catch (e) {
        console.error('preview', e);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; task?.destroy?.(); };
  }, [visible, kind, id, width]);

  if (kind === 'other' || failed) {
    return (
      <div ref={box} className="file-placeholder">
        <File size={34} />
        {kind === 'other' ? 'DOCX' : 'Нет превью'}
      </div>
    );
  }
  return (
    <div ref={box} className="preview-box">
      {kind === 'pdf'
        ? <canvas ref={canvas} />
        : visible && <img src={previewUrl(id)} alt="Превью" onError={() => setFailed(true)} />}
    </div>
  );
}
