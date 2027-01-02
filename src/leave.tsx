import { Component, useEffect, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { askDiscard, loses, useAsking } from './draft';
import { Btn, Confirm, PageTitle } from './ui';

/** Asks before typed work is lost: by a link, the browser's Back button, or closing a window. Put once, in the frame around the pages. */
export function LeaveGuard() {
  const asking = useAsking(), stop = useBlocker(({ currentLocation: a, nextLocation: b }) => loses(a, b));
  useEffect(() => { if (stop.state === 'blocked') askDiscard((yes) => yes ? stop.proceed() : stop.reset()); }, [stop]);
  return asking && <Confirm title="Discard changes?" text="What you typed here is not saved yet, and will be lost." no="Keep editing" action="Discard" danger onClose={() => asking(false)} onYes={() => asking(true)} />;
}

/** A page's file could not be loaded: usually because a newer version was published while this one was open. */
export class MissingFile extends Error { constructor(cause: unknown) { super('A page file could not be loaded', { cause }); this.name = 'MissingFile'; } }
const TRIED = 'reloaded', again = () => { try { return Date.now() - Number(sessionStorage.getItem(TRIED) ?? 0) < 60_000; } catch { return false; } };
/** Only ever by hand, so it cannot loop, and the browser still asks about unsaved work. */
const reload = () => { try { sessionStorage.setItem(TRIED, String(Date.now())); } catch { /* private window */ } location.reload(); };
/** Keeps a page that fails from taking the whole app with it. `at` is the address: going elsewhere tries again. */
export class Boundary extends Component<{ at: string; whole?: boolean; children: ReactNode }, { error: Error | null; at: string }> {
  state = { error: null as Error | null, at: this.props.at };
  static getDerivedStateFromError(error: Error) { return { error }; }
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) { return p.at === s.at ? null : { at: p.at, error: null }; }
  componentDidCatch(e: Error) { console.error(e); }
  render() {
    const { error } = this.state; if (!error) return this.props.children;
    const [title, text] = !(error instanceof MissingFile) ? ['Something went wrong', 'This page could not be shown. Reload it, or go to Home.'] : !navigator.onLine ? ['You are offline', 'This page is not saved on this device yet. Connect to the internet, then reload.']
      : again() ? ['This page is still not loading', 'Check your internet, wait a minute, then reload once more.'] : ['Orbit was updated', 'A newer version came out while this one was open. Reload to carry on.'];
    return <section className={this.props.whole ? 'crash full' : 'crash panel'} role="alert"><PageTitle>{title}</PageTitle><p className="soft">{text}</p><div className="btns"><Btn look="main" onClick={reload}>Reload</Btn><a className="btn plain" href="/">Go to Home</a></div></section>;
  }
}
