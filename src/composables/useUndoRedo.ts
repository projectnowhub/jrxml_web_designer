import { shallowRef } from 'vue';

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function useUndoRedo<State>(options: {
  maxHistorySize: number;
  getState: () => State;
  applyState: (state: State) => void;
  onAfterRestore?: () => void;
}) {
  const historyStack = shallowRef<State[]>([]);
  const redoStack = shallowRef<State[]>([]);

  function saveStateToHistory() {
    const snapshot = deepClone(options.getState());
    historyStack.value.push(snapshot);
    if (historyStack.value.length > options.maxHistorySize) {
      historyStack.value.shift();
    }
    redoStack.value = [];
  }

  // Steps recorded for an action that then changed nothing (a click on a
  // handle without moving, the report's first state) are skipped, so every
  // undo / redo changes something
  function dropUnchanged(stack: State[], current: string) {
    while (stack.length && JSON.stringify(stack[stack.length - 1]) === current) stack.pop();
  }

  // Whether there was a step to undo
  function undo(): boolean {
    const current = JSON.stringify(options.getState());
    dropUnchanged(historyStack.value, current);
    if (historyStack.value.length === 0) return false;
    redoStack.value.push(JSON.parse(current) as State);
    const previousState = historyStack.value.pop() as State;
    options.applyState(previousState);
    options.onAfterRestore?.();
    return true;
  }

  // Whether there was a step to redo
  function redo(): boolean {
    const current = JSON.stringify(options.getState());
    dropUnchanged(redoStack.value, current);
    if (redoStack.value.length === 0) return false;
    historyStack.value.push(JSON.parse(current) as State);
    const nextState = redoStack.value.pop() as State;
    options.applyState(nextState);
    options.onAfterRestore?.();
    return true;
  }

  // Whether undo / redo would change something (the header greys its button
  // out otherwise): a step that differs from the report as it is now. Steps
  // equal to it are the ones undo / redo skip
  function hasStep(stack: State[]): boolean {
    if (!stack.length) return false;
    const current = JSON.stringify(options.getState());
    for (let i = stack.length - 1; i >= 0; i--) {
      if (JSON.stringify(stack[i]) !== current) return true;
    }
    return false;
  }
  const canUndo = () => hasStep(historyStack.value);
  const canRedo = () => hasStep(redoStack.value);

  // The state as a step would record it, and putting one back without a
  // step (the report store's read-only safety net)
  function snapshot(): State {
    return deepClone(options.getState());
  }
  function restore(state: State) {
    options.applyState(state);
    options.onAfterRestore?.();
  }

  // Every step as it is, and putting steps back (the browser's working copy
  // of the open template, brought back after a refresh)
  function stacks(): { undo: State[]; redo: State[] } {
    return { undo: [...historyStack.value], redo: [...redoStack.value] };
  }
  function setStacks(undo: State[], redo: State[]) {
    historyStack.value = undo.slice(-options.maxHistorySize);
    redoStack.value = redo.slice(-options.maxHistorySize);
  }

  // Forget every step (a fresh designer)
  function clear() {
    historyStack.value = [];
    redoStack.value = [];
  }

  return {
    historyStack,
    redoStack,
    saveStateToHistory,
    undo,
    redo,
    canUndo,
    canRedo,
    snapshot,
    restore,
    stacks,
    setStacks,
    clear
  };
}
