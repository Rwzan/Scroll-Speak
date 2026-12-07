"use client";

import { useSyncExternalStore } from "react";

/**
 * A small typed store over one localStorage key, readable from React with
 * useSyncExternalStore. Values are JSON. If storage is blocked (private mode,
 * sandboxed iframe) the latest value is kept in memory for this page.
 * Other tabs are followed through the `storage` event.
 */
export function createLocalStore<T>(key: string, parse: (raw: unknown) => T, fallback: T) {
  const listeners = new Set<() => void>();
  let memory: T | undefined;
  let cachedRaw: string | null | undefined;
  let cachedValue: T = fallback;

  function read(): T {
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return memory ?? fallback;
    }
    if (raw === cachedRaw) return cachedValue; // stable snapshot between changes
    cachedRaw = raw;
    try {
      cachedValue = raw === null ? (memory ?? fallback) : parse(JSON.parse(raw));
    } catch {
      cachedValue = fallback; // corrupt value: start clean rather than crash
    }
    return cachedValue;
  }

  function write(value: T) {
    memory = value;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      cachedRaw = undefined; // re-read from memory
    }
    listeners.forEach((l) => l());
  }

  function update(change: (value: T) => T) {
    write(change(read()));
  }

  function subscribe(onChange: () => void) {
    listeners.add(onChange);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) onChange();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  /** The current value; `fallback` on the server and during hydration. */
  function useValue(): T {
    return useSyncExternalStore(subscribe, read, () => fallback);
  }

  return { read, write, update, subscribe, useValue };
}
