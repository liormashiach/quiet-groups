import { useCallback, useRef, useState } from "react";

// Ignores a second tap while the first is still being saved, which would
// otherwise create the same thing twice. Usage:
//   const { once, isBusy } = useOnce();
//   <form onSubmit={(e) => once("add", handleAdd, e)}>
export function useOnce() {
  // The ref blocks a tap that comes before React has re-rendered
  const runningRef = useRef(new Set());
  const [running, setRunning] = useState([]);

  const once = useCallback(async (key, action, ...args) => {
    // An ignored form submit must not reload the page either
    args[0]?.preventDefault?.();
    if (runningRef.current.has(key)) return;

    runningRef.current.add(key);
    setRunning([...runningRef.current]);
    try {
      await action(...args);
    } finally {
      runningRef.current.delete(key);
      setRunning([...runningRef.current]);
    }
  }, []);

  return { once, isBusy: (key) => running.includes(key) };
}
