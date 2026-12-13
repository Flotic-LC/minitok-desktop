export interface HealthSnapshot {
  ts: string;
  health: unknown;
  ws: unknown;
  reentryGate: unknown;
  dailyPlan: unknown;
  profitability: unknown;
  tradingControls: unknown;
  eventStoreSummary: { files: number; records: number; retentionDays: number } | null;
  sidecarHealth: unknown;
  intelligence: unknown;
}

export interface DaemonClientOptions {
  baseUrl: string;
  adminToken?: string;
  sidecarBaseUrl?: string;
  timeoutMs?: number;
}

interface FetchOptions {
  admin?: boolean;
  timeoutMs?: number;
}

export class DaemonClient {
  private baseUrl: string;
  private adminToken: string | null;
  private sidecarBaseUrl: string;
  private timeoutMs: number;

  constructor(opts: DaemonClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, '');
    this.adminToken = opts.adminToken ?? null;
    this.sidecarBaseUrl = (opts.sidecarBaseUrl ?? 'http://127.0.0.1:18471').replace(/\/$/, '');
    this.timeoutMs = opts.timeoutMs ?? 10000;
  }

  setAdminToken(token: string | null): void {
    this.adminToken = token;
  }

  private async request<T>(
    url: string,
    opts: FetchOptions = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      opts.timeoutMs ?? this.timeoutMs,
    );

    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (opts.admin && this.adminToken) {
        headers['x-admin-token'] = this.adminToken;
        headers['Authorization'] = `Bearer ${this.adminToken}`;
      }
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`${res.status} ${res.statusText} ${url} ${body.slice(0, 120)}`);
      }
      const text = await res.text();
      if (!text) return null as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        return text as unknown as T;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async snapshot(): Promise<HealthSnapshot> {
    const [health, ws, funnel, dailyPlan, sidecarHealth] = await Promise.all([
      this.request<unknown>(`${this.baseUrl}/health`),
      this.request<unknown>(`${this.baseUrl}/api/v1/ws/status`),
      this.request<unknown>(`${this.baseUrl}/api/v1/profitability/funnel`),
      this.request<unknown>(`${this.baseUrl}/api/v1/strategy/plan`).catch(() => null),
      this.request<unknown>(`${this.sidecarBaseUrl}/health`).catch(() => null),
    ]);

    const healthObj = (health && typeof health === 'object' ? health : {}) as Record<string, unknown>;

    return {
      ts: new Date().toISOString(),
      health,
      ws,
      reentryGate: healthObj.reentryGate ?? null,
      dailyPlan,
      profitability: funnel,
      tradingControls: healthObj.tradingControls ?? null,
      eventStoreSummary: (healthObj.eventStore as HealthSnapshot['eventStoreSummary']) ?? null,
      sidecarHealth,
      intelligence: healthObj.intelligence ?? null,
    };
  }

  async fetchEvents(limit = 100): Promise<unknown> {
    if (!this.adminToken) {
      throw new Error('Admin token required for /events');
    }
    return this.request<unknown>(
      `${this.baseUrl}/events?limit=${limit}`,
      { admin: true },
    );
  }

  async fetchGates(): Promise<unknown> {
    if (!this.adminToken) {
      throw new Error('Admin token required for /gates');
    }
    return this.request<unknown>(`${this.baseUrl}/gates`, { admin: true });
  }
}
