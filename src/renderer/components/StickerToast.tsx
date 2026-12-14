import { useEffect, useState } from 'react';
import { STICKER_EVENT, type StickerDef } from '../lib/stickers';

interface QueueItem extends StickerDef {
  key: number;
}

let seq = 0;

export function StickerToast() {
  const [items, setItems] = useState<QueueItem[]>([]);

  useEffect(() => {
    const onEarn = (e: Event) => {
      const def = (e as CustomEvent<StickerDef>).detail;
      if (!def) return;
      const key = ++seq;
      setItems((q) => [...q, { ...def, key }]);
      window.setTimeout(() => {
        setItems((q) => q.filter((i) => i.key !== key));
      }, 4200);
    };
    window.addEventListener(STICKER_EVENT, onEarn);
    return () => window.removeEventListener(STICKER_EVENT, onEarn);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="sticker-toast-stack" aria-live="polite">
      {items.map((s) => (
        <div key={s.key} className="sticker-toast" role="status">
          <span className="sticker-toast-icon" aria-hidden="true">{s.icon}</span>
          <span className="sticker-toast-body">
            <span className="sticker-toast-title">{s.title}</span>
            <span className="sticker-toast-desc">{s.description}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
