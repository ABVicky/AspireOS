// What the agency does. Change services, platforms, types of work and ready plans here.
// firestore.rules keeps the same lists of services, platforms, types and outputs. Change both together.
export const SERVICES = ['Social media marketing', 'Performance marketing', 'Lead generation', 'SEO', 'Digital marketing'];
export const PLATFORMS = ['Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'Google', 'Website'];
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
  { id: 'landing', label: 'Landing page', group: 'Ads and leads', on: 'Website', steps: ['Write the copy', 'Design', 'Build', 'Test the form on a phone', 'Client approval', 'Go live'] },
  { id: 'leads', label: 'Lead form and follow-up', group: 'Ads and leads', on: 'Facebook', steps: ['Set up the form', 'Send a test lead', 'Share new leads with the client', 'Ask which leads were good'] },
  { id: 'keywords', label: 'Keyword research', group: 'SEO', on: 'Google', steps: ['List the topics', 'Check searches and competition', 'Choose a page for each keyword'] },
  { id: 'blog', label: 'Blog article', group: 'SEO', on: 'Website', steps: ['Outline', 'Write', 'Add images and links', 'Client approval', 'Publish'] },
  { id: 'onpage', label: 'Page improvements', group: 'SEO', on: 'Website', steps: ['Titles and descriptions', 'Headings and text', 'Links between pages', 'Ask Google to check the page again'] },
  { id: 'technical', label: 'Website check', group: 'SEO', on: 'Website', steps: ['Speed', 'Phone view', 'Broken links', 'Pages missing from Google'] },
  { id: 'backlinks', label: 'Backlinks', group: 'SEO', on: 'Website', steps: ['Find good websites', 'Contact them', 'Record the links gained'] },
  { id: 'listing', label: 'Google Business Profile', group: 'SEO', on: 'Google', steps: ['Check the details', 'Add photos', 'Publish a post', 'Reply to reviews'] },
  { id: 'shoot', label: 'Shoot', group: 'Any service', steps: ['Agree a date and place', 'Make the shot list', 'Shoot', 'Upload the files'] },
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
];
/** A usual month for each service. The brand form starts from these. */
export const USUAL: Record<string, Record<string, number>> = {
  'Social media marketing': { stories: 12, reels: 8, posts: 12, designs: 4 },
  'Performance marketing': { designs: 6, campaigns: 3 },
  'Lead generation': { designs: 4, campaigns: 2 },
  SEO: { seo: 8 },
  'Digital marketing': { stories: 8, reels: 4, posts: 8, designs: 4, campaigns: 1, seo: 4 },
};
/** Creative and client-facing work. The brand's manager checks it before it counts as completed. */
export const CHECKED = ['reel', 'post', 'carousel', 'story', 'video', 'captions', 'calendar', 'campaign', 'creative', 'landing', 'blog', 'design', 'report'];
/** Work that goes live on its due date, so it appears under Posts. */
export const POSTS = ['reel', 'post', 'carousel', 'story', 'video', 'blog'];
/** Results people can type into the monthly report, by where they come from. */
export const RESULTS: Record<string, string[]> = {
  Instagram: ['Followers', 'People reached', 'Likes and comments'], Facebook: ['Followers', 'People reached', 'Likes and comments'], YouTube: ['Subscribers', 'Views'],
  LinkedIn: ['Followers', 'Views'], Google: ['Search clicks', 'Search views'], Website: ['Visitors'], Ads: ['People reached', 'Leads'],
};
export const resultKey = (from: string, what: string) => `${from}: ${what}`;
export const workOf = (id: string | undefined) => WORK.find((w) => w.id === id);
export const WORK_GROUPS = [...new Set(WORK.map((w) => w.group))];

/** One task in a ready plan: what, type, platform, days after the start, and the department that usually does it. */
export type PlanTask = [title: string, kind: string, on: string, day: number, dept: string];
export const PLANS: Record<string, PlanTask[]> = {
  'Social media marketing': [
    ['Plan the month\'s content', 'calendar', '', 1, 'social'], ['Shoot photos and clips for the month', 'shoot', '', 4, 'social'], ['Design the first set of posts', 'post', 'Instagram', 7, 'design'],
    ['Make the first reel', 'reel', 'Instagram', 9, 'social'], ['Schedule the Facebook posts', 'post', 'Facebook', 10, 'social'], ['Publish the YouTube video', 'video', 'YouTube', 14, 'social'],
    ['Make the second reel', 'reel', 'Instagram', 18, 'social'], ['Reply to comments and messages', 'replies', 'Instagram', 21, 'social'], ['Send the monthly report', 'report', '', 29, 'social'],
  ],
  'Performance marketing': [
    ['Set up tracking', 'technical', 'Website', 2, 'performance'], ['Make the ad creatives', 'creative', 'Facebook', 4, 'design'], ['Launch the Facebook and Instagram ads', 'campaign', 'Facebook', 6, 'performance'],
    ['Launch the Google ads', 'campaign', 'Google', 7, 'performance'], ['First ad check and changes', 'adcheck', '', 11, 'performance'], ['Second ad check and changes', 'adcheck', '', 20, 'performance'], ['Send the monthly ads report', 'report', '', 29, 'performance'],
  ],
  'Lead generation': [
    ['Build the landing page', 'landing', 'Website', 5, 'web'], ['Set up the lead form', 'leads', 'Facebook', 5, 'performance'], ['Make the lead ad creatives', 'creative', 'Facebook', 6, 'design'],
    ['Launch the lead ads', 'campaign', 'Facebook', 8, 'performance'], ['Check lead quality with the client', 'leads', 'Facebook', 14, 'performance'], ['Improve the ads that bring good leads', 'adcheck', 'Facebook', 16, 'performance'], ['Send the monthly leads report', 'report', '', 29, 'performance'],
  ],
  SEO: [
    ['Check the website', 'technical', 'Website', 3, 'seo'], ['Research keywords', 'keywords', 'Google', 5, 'seo'], ['Improve the main pages', 'onpage', 'Website', 10, 'seo'], ['Update the Google Business Profile', 'listing', 'Google', 12, 'seo'],
    ['Write the first blog article', 'blog', 'Website', 15, 'seo'], ['Write the second blog article', 'blog', 'Website', 22, 'seo'], ['Get new backlinks', 'backlinks', 'Website', 25, 'seo'], ['Send the monthly SEO report', 'report', '', 29, 'seo'],
  ],
  'Digital marketing': [
    ['Plan the first month', 'calendar', '', 2, 'social'], ['Check the website', 'technical', 'Website', 4, 'seo'], ['Design the first set of posts', 'post', 'Instagram', 7, 'design'], ['Make the first reel', 'reel', 'Instagram', 10, 'social'],
    ['Launch the first ads', 'campaign', 'Facebook', 12, 'performance'], ['Update the Google Business Profile', 'listing', 'Google', 14, 'seo'], ['Write the first blog article', 'blog', 'Website', 18, 'seo'], ['Send the monthly report', 'report', '', 29, 'social'],
  ],
};
