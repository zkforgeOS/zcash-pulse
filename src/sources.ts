import { useEffect, useState, useSyncExternalStore } from "react";
import { parseBlockchair, parseExplorer } from "./lib/parse";
import { Poller, type Snapshot } from "./lib/poller";

export const explorer = new Poller("https://mainnet.zcashexplorer.app/api/v1/blockchain-info", parseExplorer, 60_000);
export const blockchair = new Poller("https://api.blockchair.com/zcash/stats", parseBlockchair, 120_000);

export function useSnapshot<T>(poller: Poller<T>): Snapshot<T> {
  return useSyncExternalStore(poller.subscribe, poller.getSnapshot);
}

/** Runs both pollers while the tab is visible. */
export function usePolling(): void {
  useEffect(() => {
    const sync = () => {
      for (const poller of [explorer, blockchair]) {
        if (document.hidden) poller.stop();
        else poller.start();
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      explorer.stop();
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
