import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OddsRunner, TIMEOUT_MS } from './oddsRunner';
import type { OddsRequest, OddsResponse } from './odds.worker';

class FakeWorker {
  onmessage: ((e: MessageEvent<OddsResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  terminated = false;
  postMessage(request: OddsRequest) {
    this.sent.push(request.key);
  }
  terminate() {
    this.terminated = true;
  }
  answer(key: string) {
    this.onmessage?.({ data: { key, streets: [] } } as unknown as MessageEvent<OddsResponse>);
  }
}

const ask = (key: string): OddsRequest => ({ key, hands: [], board: [] });

describe('OddsRunner', () => {
  let workers: FakeWorker[];
  let answered: string[];
  let failed: string[];
  let runner: OddsRunner;

  beforeEach(() => {
    vi.useFakeTimers();
    workers = [];
    answered = [];
    failed = [];
    runner = new OddsRunner(
      () => {
        workers.push(new FakeWorker());
        return workers[workers.length - 1] as unknown as Worker;
      },
      ({ key }) => answered.push(key),
      (key) => failed.push(key)
    );
  });
  afterEach(() => vi.useRealTimers());

  it('counts one hand at a time and skips the ones already replaced', () => {
    for (const key of ['a', 'b', 'c', 'd']) runner.request(ask(key));
    expect(workers[0].sent).toEqual(['a']);
    workers[0].answer('a');
    expect(workers[0].sent).toEqual(['a', 'd']);
    workers[0].answer('d');
    expect(answered).toEqual(['d']);
    expect(workers).toHaveLength(1);
  });

  it('stays quiet when the hand was cleared meanwhile', () => {
    runner.request(ask('a'));
    runner.request(null);
    workers[0].answer('a');
    expect(answered).toEqual([]);
    expect(workers[0].sent).toEqual(['a']);
  });

  it('gives up on a worker that never answers, and starts a new one next time', () => {
    runner.request(ask('a'));
    vi.advanceTimersByTime(TIMEOUT_MS);
    expect(failed).toEqual(['a']);
    expect(workers[0].terminated).toBe(true);
    runner.request(ask('a'));
    workers[1].answer('a');
    expect(answered).toEqual(['a']);
    vi.advanceTimersByTime(TIMEOUT_MS * 2);
    expect(failed).toEqual(['a']);
  });

  it('retries on its own when the hand that failed is no longer on screen', () => {
    runner.request(ask('a'));
    runner.request(ask('b'));
    workers[0].onerror?.();
    expect(failed).toEqual([]);
    workers[1].answer('b');
    expect(answered).toEqual(['b']);
  });

  it('reports a worker that cannot be created instead of throwing', () => {
    const blocked = new OddsRunner(
      () => {
        throw new Error('blocked');
      },
      () => undefined,
      (key) => failed.push(key)
    );
    expect(() => blocked.request(ask('a'))).not.toThrow();
    expect(failed).toEqual(['a']);
  });

  it('stops everything when disposed, and can be used again', () => {
    runner.request(ask('a'));
    runner.dispose();
    expect(workers[0].terminated).toBe(true);
    vi.advanceTimersByTime(TIMEOUT_MS);
    expect(failed).toEqual([]);
    runner.request(ask('b'));
    expect(workers[1].sent).toEqual(['b']);
  });
});
