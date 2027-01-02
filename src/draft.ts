// Typed work that is not saved yet. While there is any, leaving asks first: see `Dialog` in ui.tsx and `LeaveGuard` in leave.tsx.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
/** `page`: typed on the page itself. Opening a task over it does not lose it. `window`: typed in a window over the page. */
type Where = 'page' | 'window';
const drafts = new Map<object, Where>(), hold = (e: BeforeUnloadEvent) => e.preventDefault();
const sync = () => drafts.size ? addEventListener('beforeunload', hold) : removeEventListener('beforeunload', hold);
/** Marks something typed as unsaved while `dirty`. Call what it returns just before leaving on purpose, such as after saving. */
export function useDraft(dirty: boolean, where: Where = 'page') {
  const key = useRef({}), drop = useCallback(() => { drafts.delete(key.current); sync(); }, []);
  useEffect(() => { if (!dirty) return; drafts.set(key.current, where); sync(); return drop; }, [dirty, where, drop]);
  return drop;
}
interface Place { pathname: string; search: string }
/** Whether going from one address to another would lose typed work. */
export function loses(from: Place, to: Place) {
  if (!drafts.size) return false; if (from.pathname !== to.pathname) return true; if (from.search === to.search) return false;
  const rest = (s: string) => { const q = new URLSearchParams(s); q.delete('task'); return q.toString(); };
  return [...drafts.values()].includes('window') || rest(from.search) !== rest(to.search);
}
let asking: ((yes: boolean) => void) | null = null; const users = new Set<() => void>(), tell = () => users.forEach((f) => f());
/** Shows "Discard changes?". `then` hears the answer. Only one question at a time. */
export function askDiscard(then: (yes: boolean) => void) { if (asking) return; asking = (yes) => { asking = null; tell(); then(yes); }; tell(); }
export const useAsking = () => useSyncExternalStore((f) => { users.add(f); return () => { users.delete(f); }; }, () => asking);
