export function PositionsPanel({ snap }: { snap: HealthSnapshot | null }) {
  const health = (snap?.health as Record<string, unknown>) ?? {};
  const symbols = (health.openPositionSymbols as string[]) ?? [];
  const count = (health.openPositions as number) ?? 0;

  return (
    <div className="panel">
      <h2>Open Positions ({count})</h2>
      <div style={{ overflow: 'auto', maxHeight: 320 }}>
        <table className="positions-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Venue</th>
              <th>Symbol</th>
            </tr>
          </thead>
          <tbody>
            {symbols.length === 0 && (
              <tr><td colSpan={3} style={{ color: '#6b7280', textAlign: 'center' }}>no open positions</td></tr>
            )}
            {symbols.map((s, i) => {
              const [venue, symbol] = s.split(':');
              return (
                <tr key={s}>
                  <td>{i + 1}</td>
                  <td><span className="pill ok">{venue}</span></td>
                  <td>{symbol ?? s}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
