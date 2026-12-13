import { useEffect, useState } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AboutDialog({ open, onClose }: Props) {
  const [version, setVersion] = useState('');

  useEffect(() => {
    if (!open) return;
    void window.minitok.app.getVersion().then(setVersion).catch(() => {});
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="about-overlay" onClick={onClose}>
      <div className="about-card" role="dialog" aria-modal="true" aria-label="About Minitok" onClick={(e) => e.stopPropagation()}>
        <div className="about-icon">
          <svg viewBox="0 0 24 24"><path d="M8.5 7 4 12l4.5 5"/><path d="M15.5 7 20 12l-4.5 5"/><path d="M13.2 5.5 10.8 18.5"/></svg>
        </div>
        <div className="about-name">Minitok Desktop</div>
        <div className="about-version">Version {version || '0.1.0'}</div>
        <p className="about-desc">AI coding workbench for your local workspace.</p>
        <button className="primary about-close" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
