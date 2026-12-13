'use client';
import { useEffect, useRef } from 'react';

// Runs a task now and then on an interval, pausing while the tab is hidden and never overlapping.
// A run that was missed while hidden happens as soon as the tab is shown again.
// `current` turns false once the key changes, so a late answer to an old question can be dropped.
export function usePolling(task: (current: () => boolean) => Promise<void> | void, intervalMs: number, key = '', whileHidden = false) {
  const latest = useRef(task);
  latest.current = task;
  useEffect(() => {
    let stopped = false;
    let missed = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      missed = document.hidden && !whileHidden;
      if (!missed) await latest.current(() => !stopped);
      if (!stopped && !missed) timer = setTimeout(run, intervalMs);
    };
    const shown = () => { if (missed && !document.hidden) run(); };
    run();
    document.addEventListener('visibilitychange', shown);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', shown); };
  }, [intervalMs, key, whileHidden]);
}
