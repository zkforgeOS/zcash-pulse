import { useEffect, useState, useSyncExternalStore } from "react";
import recorded from "./data/explorer.json";
import { parseBlockchair, parseExplorer } from "./lib/parse";
import { Poller, type Snapshot } from "./lib/poller";

/** Dated copy written by scripts/snapshot.mjs. The interface always shows its date. */
export const ledger = { ...parseExplorer(recorded.response).data, takenAt: Date.parse(recorded.takenAt) };

export const blockchair = new Poller("https://api.blockchair.com/zcash/stats", parseBlockchair, 120_000);

export function useSnapshot<T>(poller: Poller<T>): Snapshot<T> {
  return useSyncExternalStore(poller.subscribe, poller.getSnapshot);
}

/** Polls while the tab is visible. */
export function usePolling(): void {
  useEffect(() => {
    const sync = () => {
      if (document.hidden) blockchair.stop();
      else blockchair.start();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      blockchair.stop();
    };
  }, []);
}

/** The current time, once a second, so that ages advance. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}
