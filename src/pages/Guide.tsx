import { X } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../state';
import type { Person } from '../types';
import { Btn, Dialog } from '../ui';

const steps = (me: Person): [string, string][] => me.role === 'management' ? [
  ['Add a brand', 'Choose its services, its platforms and what it gets every month.'],
  ['Choose its manager', 'They get the brand immediately and put their team on it.'],
  ['Watch the month', 'Home shows the brands that need attention. Brands, by month, shows what is done, planned and still missing for all of them.'],
  ['See what goes live', 'Posts lists what every brand publishes each day.'],
  ['Give tasks', 'Open Tasks to see everyone\'s work and give a task to anyone. Press Select tasks to change several at once.'],
] : me.role === 'manager' ? [
  ['Get a brand', 'When management gives you one, a pop-up tells you.'],
  ['Choose your team', 'Add your own people immediately. Ask people from other teams to help.'],
  ['Plan the month', 'Press "Plan the month" to share out the stories, reels, posts and campaigns.'],
  ['Review the work', 'Creative work comes to you first. Approve it, or ask for changes with a note.'],
  ['Meet and report', 'Each brand has meeting notes, and a monthly report made from the finished work.'],
] : [
  ['Work from My tasks', 'It has your work from every brand. Press the circle when you finish one.'],
  ['Send it for review', 'Reels, posts and designs go to the brand\'s manager. They approve, or ask for changes.'],
  ['Post it', 'Posts lists what goes live today. Mark each one and paste its link.'],
  ['Follow the checklist', 'A reel, a story or a campaign comes with its usual steps.'],
  ['Post updates', 'Say what you did and add a link to the file, so everyone can see it.'],
  ['Ask for help', 'On a brand, press "Ask someone" to bring in anyone from the agency.'],
];
function Steps() {
  const { me } = useSession();
  return <ol className="guide">{steps(me).map(([t, d], i) => <li key={t}><span className="num" aria-hidden="true">{i + 1}</span><div><b>{t}</b><p>{d}</p></div></li>)}</ol>;
}
export const GuideDialog = ({ onClose }: { onClose: () => void }) => <Dialog title="How it works" onClose={onClose} wide><div className="body"><Steps /></div><footer><Btn look="main" onClick={onClose}>Close</Btn></footer></Dialog>;
/** Shown on Home until the person closes it. */
export function Welcome() {
  const { me } = useSession(); const key = `welcome:${me.id}`; const [open, setOpen] = useState(() => !localStorage.getItem(key)), [show, setShow] = useState(false);
  if (!open) return null;
  return <section className="welcome" aria-label="How it works"><h2>New to Orbit?</h2><Btn small onClick={() => setShow(true)}>See how it works</Btn><button type="button" className="icon-btn" aria-label="Close this guide" onClick={() => { localStorage.setItem(key, '1'); setOpen(false); }}><X size={20} /></button>{show && <GuideDialog onClose={() => setShow(false)} />}</section>;
}
