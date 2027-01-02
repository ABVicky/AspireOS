// What the agency does. Change services, platforms, types of work and ready plans here.
// firestore.rules keeps the same lists of platforms, types and outputs. Change both together.
/** The services offered when a brand is added. Management can also type any other service there. */
export const SERVICES = ['Social media handling', 'Content creation', 'Performance marketing', 'SEO', 'Website development and management', 'Brand shoots'];
/** A few words beside a service, where its name does not say everything. */
export const SERVICE_NOTE: Record<string, string> = { 'Performance marketing': 'Google Ads and Meta Ads' };
export const PLATFORMS = ['Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'Google', 'Website'];
/** The brand's own page on each platform: what to call it, an example, the web addresses it can have, and how to turn "@name" into one. */
export const PAGES: Record<string, { label: string; eg: string; hosts: RegExp | null; at?: string }> = {
  Instagram: { label: 'Instagram page', eg: 'instagram.com/brandname', hosts: /(^|\.)(instagram\.com|instagr\.am)$/, at: 'https://www.instagram.com/' },
  Facebook: { label: 'Facebook page', eg: 'facebook.com/brandname', hosts: /(^|\.)(facebook\.com|fb\.com|fb\.me)$/, at: 'https://www.facebook.com/' },
  YouTube: { label: 'YouTube channel', eg: 'youtube.com/@brandname', hosts: /(^|\.)(youtube\.com|youtu\.be)$/, at: 'https://www.youtube.com/@' },
  LinkedIn: { label: 'LinkedIn page', eg: 'linkedin.com/company/brandname', hosts: /(^|\.)(linkedin\.com|lnkd\.in)$/, at: 'https://www.linkedin.com/company/' },
  Google: { label: 'Google Business Profile', eg: 'Paste the link from Google Maps', hosts: /(^|\.)(google(\.[a-z]{2,3}){1,2}|goo\.gl|g\.page|g\.co|share\.google)$/ },
  Website: { label: 'Website', eg: 'brandname.com', hosts: null },
};
/** A full link from what someone typed: "@name", "instagram.com/name" or a whole address. */
export function pageLink(on: string, typed: string) {
  const s = typed.trim(), p = PAGES[on]; if (!s) return '';
  if (s[0] === '@' && p.at) return p.at + s.slice(1);
  return /^https?:\/\//i.test(s) ? s.replace(/^https?/i, (x) => x.toLowerCase()) : `https://${s.replace(/^\/+/, '')}`;
}
/** What is wrong with a link, or nothing. */
export function pageProblem(on: string, typed: string) {
  const s = pageLink(on, typed); if (!s) return ''; let u: URL;
  try { u = new URL(s); } catch { return 'This link does not look right.'; }
  if (/\s/.test(s) || !/^[^.]+(\.[^.]+)+$/.test(u.hostname) || u.username || s.length > 300) return 'This link does not look right.';
  return PAGES[on].hosts && !PAGES[on].hosts!.test(u.hostname.toLowerCase()) ? `This is not ${/^[AEIOU]/.test(on) ? 'an' : 'a'} ${on} link.` : '';
}
export interface Work { id: string; label: string; group: string; on?: string; steps: string[] }
/** Each type brings its usual checklist. `on` is the platform it is normally for. */
export const WORK: Work[] = [
  { id: 'reel', label: 'Reel', group: 'Social media', on: 'Instagram', steps: ['Write the script', 'Shoot', 'Edit', 'Cover and caption', 'Client approval', 'Publish'] },
  { id: 'post', label: 'Post', group: 'Social media', on: 'Instagram', steps: ['Write the copy', 'Design', 'Client approval', 'Publish'] },
  { id: 'carousel', label: 'Carousel', group: 'Social media', on: 'Instagram', steps: ['Write each slide', 'Design', 'Caption and hashtags', 'Client approval', 'Publish'] },
  { id: 'story', label: 'Story', group: 'Social media', on: 'Instagram', steps: ['Design', 'Add the link or sticker', 'Publish'] },
  { id: 'video', label: 'Video', group: 'Social media', on: 'YouTube', steps: ['Write the script', 'Shoot', 'Edit', 'Thumbnail', 'Title, description and tags', 'Client approval', 'Publish'] },
  { id: 'captions', label: 'Captions', group: 'Social media', steps: ['Write', 'Add hashtags', 'Check spelling and brand tone'] },
  { id: 'calendar', label: 'Content calendar', group: 'Social media', steps: ['Check important dates', 'List the ideas', 'Choose a format for each', 'Client approval'] },
  { id: 'replies', label: 'Comments and messages', group: 'Social media', steps: ['Reply to comments', 'Reply to messages', 'Pass enquiries to the client'] },
  { id: 'campaign', label: 'Ad campaign', group: 'Ads and leads', on: 'Facebook', steps: ['Choose the goal and audience', 'Add the creatives and copy', 'Check tracking', 'Client approval', 'Launch', 'Check after 24 hours'] },
  { id: 'creative', label: 'Ad creative', group: 'Ads and leads', on: 'Facebook', steps: ['Write the hook and copy', 'Design or edit', 'Make every size', 'Client approval'] },
  { id: 'adcheck', label: 'Ad check and changes', group: 'Ads and leads', steps: ['Check the results', 'Pause weak ads', 'Test something new', 'Write down what changed'] },
  { id: 'landing', label: 'Landing page', group: 'Website', on: 'Website', steps: ['Write the copy', 'Design', 'Build', 'Test the form on a phone', 'Client approval', 'Go live'] },
  { id: 'leads', label: 'Lead form and follow-up', group: 'Ads and leads', on: 'Facebook', steps: ['Set up the form', 'Send a test lead', 'Share new leads with the client', 'Ask which leads were good'] },
  { id: 'keywords', label: 'Keyword research', group: 'SEO', on: 'Google', steps: ['List the topics', 'Check searches and competition', 'Choose a page for each keyword'] },
  { id: 'blog', label: 'Blog article', group: 'SEO', on: 'Website', steps: ['Outline', 'Write', 'Add images and links', 'Client approval', 'Publish'] },
  { id: 'onpage', label: 'Page improvements', group: 'SEO', on: 'Website', steps: ['Titles and descriptions', 'Headings and text', 'Links between pages', 'Ask Google to check the page again'] },
  { id: 'technical', label: 'Website check', group: 'SEO', on: 'Website', steps: ['Speed', 'Phone view', 'Broken links', 'Pages missing from Google'] },
  { id: 'backlinks', label: 'Backlinks', group: 'SEO', on: 'Website', steps: ['Find good websites', 'Contact them', 'Record the links gained'] },
  { id: 'listing', label: 'Google Business Profile', group: 'SEO', on: 'Google', steps: ['Check the details', 'Add photos', 'Publish a post', 'Reply to reviews'] },
  { id: 'webpage', label: 'Website page', group: 'Website', on: 'Website', steps: ['Write the copy', 'Design', 'Build', 'Check it on a phone', 'Client approval', 'Go live'] },
  { id: 'webcare', label: 'Website update', group: 'Website', on: 'Website', steps: ['Back up the website', 'Make the changes', 'Test the forms and links', 'Check it on a phone'] },
  { id: 'shoot', label: 'Shoot', group: 'Brand shoots', steps: ['Agree a date and place', 'Make the shot list', 'Shoot', 'Upload the files'] },
  { id: 'edit', label: 'Photo and clip editing', group: 'Brand shoots', steps: ['Pick the best ones', 'Edit', 'Client approval', 'Share the final files'] },
  { id: 'design', label: 'Design', group: 'Any service', steps: ['First version', 'Changes', 'Client approval', 'Share the final files'] },
  { id: 'report', label: 'Report', group: 'Any service', steps: ['Collect the numbers', 'Say what worked', 'Say what is next', 'Send to the client'] },
];
/** What a brand gets every month, and the types of work that count. `make` is the type, platform and department for a new one. */
export interface Output { id: string; label: string; one: string; kinds: string[]; make: [kind: string, on: string, dept: string] }
export const OUTPUTS: Output[] = [
  { id: 'stories', label: 'Stories', one: 'Story', kinds: ['story'], make: ['story', 'Instagram', 'social'] },
  { id: 'reels', label: 'Reels and videos', one: 'Reel', kinds: ['reel', 'video'], make: ['reel', 'Instagram', 'social'] },
  { id: 'posts', label: 'Posts', one: 'Post', kinds: ['post', 'carousel'], make: ['post', 'Instagram', 'social'] },
  { id: 'designs', label: 'Designs', one: 'Design', kinds: ['design', 'creative'], make: ['design', '', 'design'] },
  { id: 'campaigns', label: 'Campaigns', one: 'Campaign', kinds: ['campaign'], make: ['campaign', 'Facebook', 'performance'] },
  { id: 'seo', label: 'SEO work', one: 'Blog article', kinds: ['blog', 'keywords', 'onpage', 'technical', 'backlinks', 'listing'], make: ['blog', 'Website', 'seo'] },
  { id: 'website', label: 'Website work', one: 'Website update', kinds: ['webpage', 'webcare', 'landing'], make: ['webcare', 'Website', 'web'] },
  { id: 'shoots', label: 'Shoots', one: 'Shoot', kinds: ['shoot'], make: ['shoot', '', 'social'] },
];
/** Deliverables typed in for one brand. The name is part of the id, and tasks for it use the same id as their type of work. */
export const OWN = 'own:';
export const isOwn = (id: string) => id.startsWith(OWN);
export const ownOutput = (id: string): Output => ({ id, label: id.slice(OWN.length), one: id.slice(OWN.length), kinds: [id], make: [id, '', ''] });
/** The usual deliverables, then the typed ones among these ids. */
export const outputsIn = (ids: string[]) => [...OUTPUTS, ...[...new Set(ids.filter(isOwn))].sort((a, b) => a.localeCompare(b)).map(ownOutput)];
/** A usual month for each service. The brand form starts from these. */
export const USUAL: Record<string, Record<string, number>> = {
  'Social media handling': { stories: 12, reels: 8, posts: 12, designs: 4 },
  'Content creation': { reels: 8, designs: 12 },
  'Performance marketing': { designs: 6, campaigns: 3 },
  SEO: { seo: 8 },
  'Website development and management': { website: 4 },
  'Brand shoots': { shoots: 2 },
};
/** Creative and client-facing work. The brand's manager checks it before it counts as completed. */
export const CHECKED = ['reel', 'post', 'carousel', 'story', 'video', 'captions', 'calendar', 'campaign', 'creative', 'landing', 'webpage', 'blog', 'edit', 'design', 'report'];
/** Whether a manager checks this type of work. Typed deliverables go to the client, so they are checked too. */
export const needsCheck = (kind: string) => CHECKED.includes(kind) || isOwn(kind);
/** Work that goes live on its due date, so it appears under Posts. */
export const POSTS = ['reel', 'post', 'carousel', 'story', 'video', 'blog'];
/** Results people can type into the monthly report, by where they come from. */
export const RESULTS: Record<string, string[]> = {
  Instagram: ['Followers', 'People reached', 'Likes and comments'], Facebook: ['Followers', 'People reached', 'Likes and comments'], YouTube: ['Subscribers', 'Views'],
  LinkedIn: ['Followers', 'Views'], Google: ['Search clicks', 'Search views'], Website: ['Visitors'], Ads: ['People reached', 'Leads'],
};
export const resultKey = (from: string, what: string) => `${from}: ${what}`;
export const workOf = (id: string | undefined): Work | undefined => id && isOwn(id) ? { id, label: id.slice(OWN.length), group: 'Only this brand', steps: [] } : WORK.find((w) => w.id === id);

/** One task in a ready plan: what, type, platform, days after the start, and the department that usually does it. */
export type PlanTask = [title: string, kind: string, on: string, day: number, dept: string];
export const PLANS: Record<string, PlanTask[]> = {
  'Social media handling': [
    ['Plan the month\'s content', 'calendar', '', 1, 'social'], ['Shoot photos and clips for the month', 'shoot', '', 4, 'social'], ['Design the first set of posts', 'post', 'Instagram', 7, 'design'],
    ['Make the first reel', 'reel', 'Instagram', 9, 'social'], ['Schedule the Facebook posts', 'post', 'Facebook', 10, 'social'], ['Publish the YouTube video', 'video', 'YouTube', 14, 'social'],
    ['Make the second reel', 'reel', 'Instagram', 18, 'social'], ['Reply to comments and messages', 'replies', 'Instagram', 21, 'social'], ['Send the monthly report', 'report', '', 29, 'social'],
  ],
  'Content creation': [
    ['Plan the ideas for the month', 'calendar', '', 1, 'social'], ['Write the captions', 'captions', '', 4, 'social'], ['Design the first set of creatives', 'design', '', 6, 'design'], ['Make the first reel', 'reel', 'Instagram', 9, 'design'],
    ['Make the YouTube video', 'video', 'YouTube', 14, 'design'], ['Make the second reel', 'reel', 'Instagram', 18, 'design'], ['Design the second set of creatives', 'design', '', 20, 'design'], ['Send the monthly report', 'report', '', 29, 'social'],
  ],
  'Performance marketing': [
    ['Set up tracking', 'technical', 'Website', 2, 'performance'], ['Make the ad creatives', 'creative', 'Facebook', 4, 'design'], ['Launch the Facebook and Instagram ads', 'campaign', 'Facebook', 6, 'performance'],
    ['Launch the Google ads', 'campaign', 'Google', 7, 'performance'], ['Set up the lead form', 'leads', 'Facebook', 8, 'performance'], ['First ad check and changes', 'adcheck', '', 11, 'performance'], ['Second ad check and changes', 'adcheck', '', 20, 'performance'], ['Send the monthly ads report', 'report', '', 29, 'performance'],
  ],
  SEO: [
    ['Check the website', 'technical', 'Website', 3, 'seo'], ['Research keywords', 'keywords', 'Google', 5, 'seo'], ['Improve the main pages', 'onpage', 'Website', 10, 'seo'], ['Update the Google Business Profile', 'listing', 'Google', 12, 'seo'],
    ['Write the first blog article', 'blog', 'Website', 15, 'seo'], ['Write the second blog article', 'blog', 'Website', 22, 'seo'], ['Get new backlinks', 'backlinks', 'Website', 25, 'seo'], ['Send the monthly SEO report', 'report', '', 29, 'seo'],
  ],
  'Website development and management': [
    ['Check speed, links and forms', 'webcare', 'Website', 2, 'web'], ['Design and build the home page', 'webpage', 'Website', 9, 'web'], ['Build the other main pages', 'webpage', 'Website', 16, 'web'],
    ['Make the changes the client asked for', 'webcare', 'Website', 21, 'web'], ['Test the whole website on phones', 'webcare', 'Website', 25, 'web'], ['Send the monthly website report', 'report', '', 29, 'web'],
  ],
  'Brand shoots': [
    ['Shoot the brand and its products', 'shoot', '', 6, 'social'], ['Edit the photos and clips', 'edit', '', 10, 'design'], ['Second shoot for reels', 'shoot', '', 16, 'social'], ['Edit the second set', 'edit', '', 20, 'design'],
  ],
};
/** The deliverables typed in for one brand, as types of work. */
export const ownKinds = (p: { monthly?: Record<string, number> } | null) => outputsIn(Object.keys(p?.monthly ?? {})).map((o) => o.id).filter(isOwn);
