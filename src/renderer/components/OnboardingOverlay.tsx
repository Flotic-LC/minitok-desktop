import { useState } from 'react';

const slides = [
  { icon: '</>', title: 'Minitok Desktop', body: '무료·로컬 우선 AI 개발 워크벤치입니다. 모든 기능이 제한 없이 열려 있습니다.' },
  { icon: '▦', title: '하나의 워크벤치', body: 'Chat · Agent · Editor · Terminal · Git · Browser — 왼쪽 액티비티 바에서 모든 패널을 전환합니다.' },
  { icon: '⌘', title: '단축키', body: 'Ctrl+Shift+P 명령 팔레트 · Ctrl+P 빠른 열기 · Ctrl+/ 단축키 보기 · Ctrl+Alt+N 퀵 노트' },
];

export function OnboardingOverlay({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const last = step === slides.length - 1;
  const s = slides[step];
  return (
    <div
      className="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      onKeyDown={(e) => { if (e.key === 'Escape') onDone(); }}
    >
      <div className="onboarding-card">
        <div className="onboarding-icon">{s.icon}</div>
        <h2 className="onboarding-title">{s.title}</h2>
        <p className="onboarding-body">{s.body}</p>
        <div className="onboarding-dots">
          {slides.map((_, i) => (
            <span key={i} className={`onboarding-dot ${i === step ? 'active' : ''}`} />
          ))}
        </div>
        <div className="onboarding-actions">
          <button type="button" className="onboarding-skip" onClick={onDone}>건너뛰기</button>
          <button
            type="button"
            className="onboarding-next"
            autoFocus
            onClick={() => (last ? onDone() : setStep(step + 1))}
          >
            {last ? '시작하기' : '다음'}
          </button>
        </div>
      </div>
    </div>
  );
}
