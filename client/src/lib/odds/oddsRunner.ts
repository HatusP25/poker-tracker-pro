import type { OddsRequest, OddsResponse } from './odds.worker';

/** A count takes well under a second. Past this the worker is dead, not slow. */
export const TIMEOUT_MS = 10_000;

/**
 * Runs hands through a Web Worker, one at a time, and never throws.
 *
 * Only the latest hand matters: anything asked for while the worker is busy
 * replaces whatever was waiting, so fast edits on a slow phone can't pile up.
 * A worker that fails, hangs or can't be created is thrown away and the hand is
 * reported as failed; asking again starts a fresh one.
 */
export class OddsRunner {
  private worker: Worker | null = null;
  private latest: OddsRequest | null = null;
  private running: OddsRequest | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private readonly createWorker: () => Worker;
  private readonly onAnswer: (answer: OddsResponse) => void;
  private readonly onFail: (key: string) => void;

  constructor(
    createWorker: () => Worker,
    onAnswer: (answer: OddsResponse) => void,
    onFail: (key: string) => void
  ) {
    this.createWorker = createWorker;
    this.onAnswer = onAnswer;
    this.onFail = onFail;
  }

  /** Null when the hand on screen can't be counted. */
  request(hand: OddsRequest | null): void {
    this.latest = hand;
    if (!this.running) this.runLatest();
  }

  dispose(): void {
    this.latest = null;
    this.stop();
  }

  private runLatest(): void {
    if (!this.latest) return;
    this.running = this.latest;
    try {
      this.worker ??= this.createWorker();
      this.worker.onmessage = ({ data }: MessageEvent<OddsResponse>) => this.finish(data);
      this.worker.onerror = () => this.fail();
      this.timer = setTimeout(() => this.fail(), TIMEOUT_MS);
      this.worker.postMessage(this.running);
    } catch {
      this.fail();
    }
  }

  private finish(answer: OddsResponse): void {
    clearTimeout(this.timer);
    this.running = null;
    if (answer.key === this.latest?.key) this.onAnswer(answer);
    else this.runLatest();
  }

  private fail(): void {
    const failed = this.running;
    this.stop();
    if (failed && failed.key === this.latest?.key) this.onFail(failed.key);
    else this.runLatest();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.running = null;
  }
}
