export function ReentryPanel({ snap }: { snap: HealthSnapshot | null }) {
  const gate = snap?.reentryGate ?? null;
  if (!gate) return <div className="panel"><h2>Reentry Gate</h2><p>no data</p></div>;

  const state = gate.state;
  const conditions = Object.entries(gate.conditions ?? {});
  const passed = conditions.filter(([_, v]) => (v as { pass: boolean }).pass).length;

  return (
    <div className="panel">
      <h2>Reentry Gate</h2>
      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">Phase</div>
          <div className="value">
            <span className={`pill ${state.phase === 'GRADUAL_OPEN' ? 'ok' : 'warn'}`}>
              {state.phase}
            </span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Level</div>
          <div className="value">{state.level}</div>
        </div>
        <div className="kpi">
          <div className="label">Mode</div>
          <div className="value">{state.mode}</div>
        </div>
        <div className="kpi">
          <div className="label">Enter Ready</div>
          <div className="value">
            <span className={`pill ${gate.enterReady ? 'ok' : 'bad'}`}>
              {gate.enterReady ? 'yes' : 'no'}
            </span>
          </div>
        </div>
      </div>
      <div style={{ fontSize: 12, color: '#aaa' }}>
        Reason: <strong style={{ color: '#f59e0b' }}>{state.reason}</strong>
      </div>
      <div style={{ fontSize: 12, color: '#888' }}>
        Conditions: {passed}/{conditions.length} passed
      </div>
      <div className="conditions">
        {conditions.slice(0, 12).map(([name, v]) => {
          const { pass } = v as { pass: boolean };
          return (
            <div key={name} className="condition">
              <span className="name">{name}</span>
              <span className={`pass ${String(pass)}`}>{pass ? 'PASS' : 'FAIL'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
