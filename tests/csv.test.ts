import { describe, expect, test } from 'vitest';
import { COLUMNS, MOST, copies, readCalendar, readCsv, readDay, readPasted, copySheet, findSheet, template } from '../src/csv';
import type { Person, Task } from '../src/types';
const person = (id: string, name: string) => ({ id, name, email: `${id}@x.test` }) as Person;
const staff = [person('a', 'Zoya Ali'), person('b', 'Harsh Patel'), person('c', 'Harsh Rao')], p = { platforms: ['Instagram'], monthly: { 'own:Podcast': 2 } };
const head = COLUMNS.join(','), read = (body: string, there: Task[] = []) => readCalendar(`${head}\n${body}`, p, staff, staff[0], there), one = (body: string, there?: Task[]) => read(body, there).lines[0];
describe('content calendar file', () => {
  test('reads commas, semicolons, tabs, quotes and line breaks', () => {
    expect(readCsv('\uFEFFa,"b, ""c""\nd"\r\n\r\n,,\n1,2')).toEqual([['a', 'b, "c"\nd'], ['1', '2']]); expect(readCsv('a;"x;y"\n1;2')).toEqual([['a', 'x;y'], ['1', '2']]); expect(readCsv('a\tb')).toEqual([['a', 'b']]);
  });
  test('reads dates however Excel writes them, and refuses ones that do not exist', () => {
    for (const d of ['2027-01-05', '05-01-2027', '5/1/2027', '5-Jan-27', '5 January 2027', '5th Jan 2027', 'Jan 5, 2027', '5.1.27', 'Tuesday, 5 January 2027']) expect(readDay(d), d).toBe('2027-01-05');
    for (const d of ['31-02-2027', '2027-13-01', 'soon', '', '5 Foo 2027']) expect(readDay(d), d).toBe(''); expect(readDay('1/5/2027', true)).toBe('2027-01-05');
  });
  test('reads the person\'s own columns', () => {
    expect(one('1,15-Jan-2027,New menu,Reels,https://x.test/a,In progress,zoya ali,"Short, fun"')).toMatchObject({ title: 'New menu', due: '2027-01-15', kind: 'reel', platform: 'Instagram', who: ['a'], doing: true, skip: '', notes: [], details: 'Short, fun\n\nReference: https://x.test/a' });
    expect(readCalendar('My calendar\nDate,Title,Assigned to Details\n5-Jan-27,Hello,Zoya', p, staff, staff[0], []).lines[0]).toMatchObject({ title: 'Hello', who: ['a'] });
  });
  test('several people in one cell', () => {
    for (const w of ['"Zoya, Harsh Patel"', 'Zoya & Harsh Patel', 'zoya ali and harsh patel', 'Zoya/Harsh Patel/Zoya']) expect(one(`1,5-Jan-27,Hi,Reel,,,${w},`), w).toMatchObject({ who: ['a', 'b'], notes: [] });
    const l = one('1,5-Jan-27,Hi,Reel,,,Zoya / Nobody,'); expect(l.who).toEqual(['a']); expect(l.notes).toEqual([expect.stringMatching(/^"Nobody" is not on this brand/)]);
  });
  test('a shared deliverable counts once, other work is copied as it is', () => {
    const nameOf = (id: string) => staff.find((x) => x.id === id)!.name, x = { kind: 'reel', details: 'Short', who: ['b', 'a'] };
    expect(copies(x, nameOf)).toEqual([{ who: 'b', kind: 'reel', details: 'Short' }, { who: 'a', kind: '', details: 'Reel, shared with Harsh Patel, who has the main task.\n\nShort' }]);
    expect(copies({ ...x, who: ['a'], first: 'b' }, nameOf)[0].kind).toBe(''); expect(copies({ ...x, kind: 'captions' }, nameOf).map((c) => c.kind)).toEqual(['captions', 'captions']); expect(copies({ ...x, kind: '' }, nameOf)[1]).toMatchObject({ kind: '', details: 'Short' });
  });
  test('month first is used for the whole file when one date can only be that', () => { expect(read('1,1/5/2027,One,,,,Zoya,\n2,1/15/2027,Two,,,,Zoya,').lines.map((l) => l.due)).toEqual(['2027-01-05', '2027-01-15']); });
  test('says what it could not understand', () => {
    const l = one('1,soon,Hello,Hologram,,Waiting,Harsh,'); expect(l).toMatchObject({ due: '', who: [], kind: '' }); expect(l.notes).toHaveLength(4); expect(one('1,5-Jan-27,Hi,Podcast,,,Harsh Rao,')).toMatchObject({ kind: 'own:Podcast', who: ['c'] });
    expect(one('1,5-Jan-27,,Reel,,,Zoya,')).toMatchObject({ dead: true }); expect(read('').problem).toMatch(/no tasks/); expect(readCalendar('a,b\n1,2', p, staff, staff[0], []).problem).toMatch(/Due Date/); expect(read('1,5-Jan-27,Hi,,,,Zoya,\n'.repeat(MOST + 1)).problem).toMatch(/Upload up to/);
  });
  test('leaves out examples, and switches off finished and repeated work', () => {
    expect(readCalendar(template(['Zoya Ali'], '2027-02'), p, staff, staff[0], []).problem).toMatch(/Example/); expect(one('1,5-Jan-27,Hi,Post,,Posted,Zoya,').skip).toMatch(/finished/);
    expect(one('1,5-Jan-27,Hi,Post,,,Zoya,', [{ title: 'hi', dueDate: '2027-01-05', kind: 'post' } as Task]).skip).toMatch(/Already/); expect(read('1,5-Jan-27,Hi,Post,,,Zoya,\n2,5-Jan-27,Hi,Post,,,Zoya,').lines.map((l) => !!l.skip)).toEqual([false, true]);
  });
  test('the Google Sheet is named after the brand, and can be found again', () => { expect(copySheet('A & B')).toMatch(/copy\?title=A%20%26%20B%20calendar$/); expect(findSheet('A & B')).toMatch(/owner%3Ame%20A%20%26%20B%20calendar$/); });
  test('rows pasted from a sheet, with or without the first row or column', () => {
    const t = (...r: string[][]) => readPasted(r.map((x) => x.join('\t')).join('\n'), p, staff, staff[0], []), want = { title: 'Menu, new', due: '2027-01-05', kind: 'reel', who: ['a'] }, row = ['5-Jan-2027', 'Menu, new', 'Reel', '', 'To do', 'Zoya Ali', 'a, b, c, d'];
    expect(t(['1', ...row]).lines[0]).toMatchObject(want); expect(t(row).lines[0]).toMatchObject(want); expect(t(COLUMNS, ['1', ...row]).lines[0]).toMatchObject({ ...want, details: 'a, b, c, d' });
    expect(t(['One thing'], ['Another']).lines.map((l) => [l.title, l.due])).toEqual([['One thing', ''], ['Another', '']]); expect(t(['x', 'y'], ['z', 'w']).problem).toMatch(/not understood/);
  });
  test('a long purpose is kept in full in the details', () => { const t = 'word '.repeat(50).trim(), l = one(`1,5-Jan-27,${t},,,,Zoya,`); expect(l.title.length).toBe(160); expect(l.details).toBe(t); });
});
