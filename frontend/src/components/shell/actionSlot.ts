import { createContext } from 'react';

/**
 * The shell bar's slot for an inner screen's one quiet action (task 4.27, ShellAction.tsx). The shell fills it in
 * once the bar is drawn; until then it is null. A file of its own, so ShellAction.tsx exports only a component (fast
 * refresh).
 */
export const ActionSlot = createContext<HTMLElement | null>(null);
