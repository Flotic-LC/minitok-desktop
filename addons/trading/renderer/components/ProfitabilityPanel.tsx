export function ProfitabilityPanel({ snap }: { snap: HealthSnapshot | null }) {
  const profit = (snap?.profitability as Record<string, unknown>) ?? {};
  if (!snap || Object.keys(profit).length === 0) {
    return <div className="panel"><h2>Profitability</h2><p>no data</p></div>;
  }

  const fmt = (n: unknown, digits = 2) =>
    typeof n === 'number' ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-';

  return (
    <div className="panel">
      <h2>Profitability Funnel</h2>
      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">OOS Verdict</div>
          <div className="value">
            <span className={`pill ${String(profit.oos_verdict ?? '').includes('not_an') ? 'warn' : 'ok'}`}>
              {String(profit.oos_verdict ?? '-')}
            </span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Expectancy</div>
          <div className={`value ${(typeof profit.expectancy === 'number' && profit.expectancy > 0) ? 'pos' : 'neg'}`}>
            {fmt(profit.expectancy, 4)}
          </div>
        </div>
        <div className="kpi">
          <div className="label">Profit Factor</div>
          <div className={`value ${(typeof profit.profit_factor === 'number' && profit.profit_factor > 1) ? 'pos' : 'neg'}`}>
            {fmt(profit.profit_factor, 3)}
          </div>
        </div>
        <div className="kpi">
          <div className="label">Max Drawdown</div>
          <div className="value">{fmt(profit.max_drawdown_pct)}%</div>
        </div>
        <div className="kpi">
          <div className="label">Cost Ratio</div>
          <div className="value">{fmt(profit.cost_ratio, 3)}</div>
        </div>
        <div className="kpi">
          <div className="label">Proven Profitable</div>
          <div className="value">
            <span className={`pill ${profit.proven_profitable ? 'ok' : 'bad'}`}>
              {profit.proven_profitable ? 'yes' : 'no'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
