import { useCallback, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

const HISTORY_LIMIT = 80;

export function useHistoryState<T>(initialValue: T) {
  const [state, setReactState] = useState<T>(initialValue);
  const stateRef = useRef(state);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);\n  const batchStart = useRef<{ value: T } | null>(null);
  const [revision, setRevision] = useState(0);

  const setState = useCallback<Dispatch<SetStateAction<T>>>((action) => {
    const previous = stateRef.current;
    const next = typeof action === "function"
      ? (action as (value: T) => T)(previous)
      : action;
    if (Object.is(previous, next)) return;
    if (!batchStart.current) {
      past.current = [...past.current.slice(-(HISTORY_LIMIT - 1)), previous];
      future.current = [];
    }
    stateRef.current = next;
    setReactState(next);
    setRevision(value => value + 1);
  }, []);

  const replaceState = useCallback((next: T) => {
    stateRef.current = next;
    setReactState(next);
    past.current = [];
    future.current = [];
    setRevision(value => value + 1);
  }, []);

  const beginBatch = useCallback(() => {
    if (!batchStart.current) batchStart.current = { value: stateRef.current };
  }, []);

  const endBatch = useCallback(() => {
    const initial = batchStart.current?.value;
    batchStart.current = null;
    if (initial !== undefined && !Object.is(initial, stateRef.current)) {
      past.current = [...past.current.slice(-(HISTORY_LIMIT - 1)), initial];
      future.current = [];
      setRevision(value => value + 1);
    }
  }, []);

  const undo = useCallback(() => {
    const previous = past.current.pop();
    if (previous === undefined) return;
    future.current = [...future.current, stateRef.current].slice(-HISTORY_LIMIT);
    stateRef.current = previous;
    setReactState(previous);
    setRevision(value => value + 1);
  }, []);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (next === undefined) return;
    past.current = [...past.current, stateRef.current].slice(-HISTORY_LIMIT);
    stateRef.current = next;
    setReactState(next);
    setRevision(value => value + 1);
  }, []);

  return {
    state,
    setState,
    replaceState,
    undo,
    redo,
    beginBatch,
    endBatch,
    canUndo: past.current.length > 0 && revision >= 0,
    canRedo: future.current.length > 0 && revision >= 0,
  };
}
