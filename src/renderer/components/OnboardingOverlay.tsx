import { useState, useEffect } from 'react';

const slides = [
  { icon: '</>', title: 'minitok', body: '프로젝트 폴더를 열고 AI 에이전트와 함께 설계·편집·실행하세요.' },
  { icon: '▦', title: '하나의 워크벤치', body: 'Chat · Agent · Editor · Terminal · Git · Browser — 왼쪽 액티비티 바에서 모든 패널을 전환합니다.' },
  { icon: '⌘', title: '단축키', body: 'Ctrl+Shift+P 명령 팔레트 · Ctrl+P 빠른 열기 · Ctrl+/ 단축키 보기 · Ctrl+Alt+N 퀵 노트' },
];

const PROGRESS_KEY = 'minitok:onboarding-step';

export function OnboardingOverlay({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(() => {
    try {
      const n = Number(sessionStorage.getItem(PROGRESS_KEY));
      return Number.isFinite(n) && n >= 0 && n < slides.length ? n : 0;
    } catch {
      return 0;
    }
  });
  const last = step === slides.length - 1;
  const s = slides[step];

  useEffect(() => {
    try {
      sessionStorage.setItem(PROGRESS_KEY, String(step));
    } catch { /* ignore */ }
  }, [step]);

  const finish = () => {
    try {
      sessionStorage.removeItem(PROGRESS_KEY);
    } catch { /* ignore */ }
    onDone();
  };
  return (
    <div
      className="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      onKeyDown={(e) => { if (e.key === 'Escape') finish(); }}
    >
      <div className="onboarding-card">
        <div className="onboarding-icon">{s.icon}</div>
        <h2 className="onboarding-title">{s.title}</h2>
        <p className="onboarding-body">{s.body}</p>
        <div className="onboarding-progress" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={slides.length}>
          <span className="onboarding-progress-bar" style={{ width: `${((step + 1) / slides.length) * 100}%` }} />
        </div>
        <div className="onboarding-dots">
          {slides.map((_, i) => (
            <span key={i} className={`onboarding-dot ${i === step ? 'active' : ''}`} />
          ))}
        </div>
        <div className="onboarding-actions">
          <button type="button" className="onboarding-skip" onClick={finish}>건너뛰기</button>
          <button
            type="button"
            className="onboarding-next"
            autoFocus
            onClick={() => (last ? finish() : setStep(step + 1))}
          >
            {last ? '시작하기' : '다음'}
          </button>
        </div>
      </div>
    </div>
  );
}
