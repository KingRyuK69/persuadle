import { useSyncExternalStore } from "react";

/** A value that changes many times a second. Only what shows it is drawn again. */
export class Feed<T> {
  private readonly listeners = new Set<() => void>();

  constructor(private value: T) {}

  get current(): T {
    return this.value;
  }

  readonly set = (value: T): void => {
    this.value = value;
    for (const listener of this.listeners) listener();
  };

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

/** `pick` must return plain text, a number or something that keeps its identity. */
export function useFeed<T, Picked>(feed: Feed<T>, pick: (value: T) => Picked): Picked {
  return useSyncExternalStore(feed.subscribe, () => pick(feed.current));
}
