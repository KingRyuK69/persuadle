import { useEffect, useState } from "react";

/** True for a while after the value changes, for messages that should fade by themselves. */
export function useRecent(value: unknown, milliseconds: number): boolean {
  const [isRecent, setIsRecent] = useState(false);
  useEffect(() => {
    if (value === undefined) {
      setIsRecent(false);
      return;
    }
    setIsRecent(true);
    const timer = setTimeout(() => setIsRecent(false), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);
  return isRecent;
}
