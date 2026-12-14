import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityItem } from '../../src/renderer/lib/activityBus';

type Bus = typeof import('../../src/renderer/lib/activityBus');
let bus: Bus;

beforeEach(async () => {
  vi.resetModules();
  bus = await import('../../src/renderer/lib/activityBus');
});

describe('activityBus', () => {
  it('starts an activity as running and notifies subscribers', () => {
    let latest: ActivityItem[] = [];
    bus.onActivity((items) => { latest = items; });
    const id = bus.startActivity('read_file package.json');
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({ id, text: 'read_file package.json', kind: 'running' });
  });

  it('finishes only the matching running item', () => {
    let latest: ActivityItem[] = [];
    bus.onActivity((items) => { latest = items; });
    const a = bus.startActivity('tool a');
    const b = bus.startActivity('tool b');
    bus.finishActivity(a, 'done');
    expect(latest.find((item) => item.id === a)?.kind).toBe('done');
    expect(latest.find((item) => item.id === b)?.kind).toBe('running');
  });

  it('settles every running item left behind', () => {
    let latest: ActivityItem[] = [];
    bus.onActivity((items) => { latest = items; });
    bus.startActivity('tool a');
    bus.startActivity('tool b');
    bus.finishAllRunning('error');
    expect(latest.every((item) => item.kind === 'error')).toBe(true);
  });

  it('keeps the eight newest activities', () => {
    let latest: ActivityItem[] = [];
    bus.onActivity((items) => { latest = items; });
    for (let i = 0; i < 12; i++) bus.startActivity(`job ${i}`);
    expect(latest).toHaveLength(8);
    expect(latest[0].text).toBe('job 11');
    expect(latest[7].text).toBe('job 4');
  });

  it('stops notifying after unsubscribe', () => {
    const listener = vi.fn();
    const off = bus.onActivity(listener);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    bus.startActivity('tool a');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
