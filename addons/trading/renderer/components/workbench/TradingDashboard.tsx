import { HealthPanel } from '../HealthPanel';
import { ReentryPanel } from '../ReentryPanel';
import { PositionsPanel } from '../PositionsPanel';
import { EventsPanel } from '../EventsPanel';
import { ProfitabilityPanel } from '../ProfitabilityPanel';
import { useHealthSnapshot } from '../../hooks/useMinitok';

export function TradingDashboard() {
  const { snap } = useHealthSnapshot();
  return (
    <div className="trading-dashboard">
      <div className="dashboard-grid">
        <HealthPanel snap={snap} />
        <ReentryPanel snap={snap} />
        <PositionsPanel snap={snap} />
        <ProfitabilityPanel snap={snap} />
        <div className="panel full">
          <EventsPanel snap={snap} />
        </div>
      </div>
    </div>
  );
}
