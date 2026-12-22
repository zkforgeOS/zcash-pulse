import { DataError, type Parsed } from "./parse";

export interface Snapshot<T> {
  /** Last good data. It survives later failures. */
  data: T | null;
  /** When that data was assembled by the source, or received here if the source does not say. */
  dataAt: number | null;
  /** Why the latest request failed, or null when it succeeded. */
  error: string | null;
  loading: boolean;
  /** When the next automatic request is due, or null while paused. */
  nextAt: number | null;
}

const TIMEOUT_MS = 15_000;

class StatusError extends Error {}

function explain(error: unknown): string {
  if (error instanceof StatusError) return error.message;
  if (error instanceof DataError || error instanceof SyntaxError) return "sent data this page does not recognise";
  if (error instanceof DOMException && error.name === "TimeoutError") return "did not answer within 15 seconds";
  return "could not be reached";
}

/** Polls one source. Independent pollers keep one failure from touching the other source. */
export class Poller<T> {
  private snapshot: Snapshot<T> = { data: null, dataAt: null, error: null, loading: false, nextAt: null };
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastStart = -Infinity;
  private running = false;

  constructor(
    private readonly url: string,
    private readonly parse: (raw: unknown) => Parsed<T>,
    readonly intervalMs: number,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): Snapshot<T> => this.snapshot;

  /** Starts or resumes. Requests at once only when the interval has already passed. */
  start(): void {
    this.running = true;
    this.schedule();
  }

  /** Stops automatic requests. A request in flight still completes. */
  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
    this.set({ nextAt: null });
  }

  async refresh(): Promise<void> {
    if (this.snapshot.loading) return;
    clearTimeout(this.timer);
    this.lastStart = Date.now();
    this.set({ loading: true, nextAt: null });
    try {
      const response = await fetch(this.url, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new StatusError(`answered with status ${response.status}`);
      const { data, assembledAt } = this.parse(await response.json());
      const received = Date.now();
      this.set({ data, dataAt: Math.min(assembledAt ?? received, received), error: null, loading: false });
    } catch (error) {
      this.set({ error: explain(error), loading: false });
    }
    if (this.running) this.schedule();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (this.snapshot.loading) return;
    const nextAt = this.lastStart + this.intervalMs;
    const wait = nextAt - Date.now();
    if (wait <= 0) {
      void this.refresh();
      return;
    }
    this.set({ nextAt });
    this.timer = setTimeout(() => void this.refresh(), wait);
  }

  private set(change: Partial<Snapshot<T>>): void {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
