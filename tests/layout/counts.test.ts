import { describe, expect, it } from 'vitest';
import { Counts, later, place } from '../../server/counts';
import { endOf, lastDay, spoken } from '../../src/shared/season';

const MINUTE = 6e4, noon = Date.parse('2027-01-05T12:00:00+09:00');
const use = (who: string, most = 3, within = 10 * MINUTE) => [{ what: 'line', who, most, within }];

describe('counting what comes from one place', () => {
  it('lets so many through, says how long to wait, and has room again after that', () => {
    let now = noon; const counts = new Counts(() => now);
    for (let i = 0; i < 3; i++) { expect(counts.take(use('a')).over).toBeUndefined(); now += MINUTE; }
    const no = counts.take(use('a')); expect(no).toMatchObject({ over: { who: 'a' }, wait: 7 * MINUTE }); expect(counts.take(use('b')).over).toBeUndefined();
    now += 7 * MINUTE - 1; expect(counts.take(use('a')).over).toBeDefined(); now += 1; expect(counts.take(use('a')).over).toBeUndefined();
  });
  it('counts nothing that was refused or undone', () => {
    const counts = new Counts(() => noon), both = [...use('a', 5), ...use('b', 1)];
    counts.take(both).undo!(); counts.take(both); for (let i = 0; i < 9; i++) expect(counts.take(both).over?.who).toBe('b');
    for (let i = 0; i < 4; i++) expect(counts.take(use('a', 5)).over).toBeUndefined(); expect(counts.take(use('a', 5)).over).toBeDefined();
  });
  it('keeps no address, begins anew every midnight in Korea under other names, and forgets what is over', () => {
    let now = Date.parse('2027-01-05T23:58:00+09:00'); const counts = new Counts(() => now), names = () => [...counts.seen.keys()];
    for (let i = 0; i < 3; i++) counts.take(use('203.0.113.7')); const [before] = names(); expect(before).not.toContain('203.0.113.7'); expect(new Counts(() => now).take(use('203.0.113.7'))).toBeDefined();
    expect(counts.take(use('203.0.113.7'))).toMatchObject({ wait: 2 * MINUTE });                       // not longer than until midnight
    now += 2 * MINUTE; counts.tidy(); expect(names()).toEqual([]);
    expect(counts.take(use('203.0.113.7')).over).toBeUndefined(); expect(names()).toHaveLength(1); expect(names()[0]).not.toBe(before);
    now += 11 * MINUTE; counts.tidy(); expect(names()).toEqual([]);
  });
  it('takes a home network with IPv6 as one place, and an IPv4 address in either dress as the same', () => {
    expect(place('2001:db8:1:2:3:4:5:6')).toBe(place('2001:db8:1:2::9')); expect(place('2001:db8:1:2::9')).not.toBe(place('2001:db8:1:3::9'));
    for (const same of ['203.0.113.7', '::ffff:203.0.113.7', '::ffff:cb00:7107']) expect(place(same)).toBe('203.0.113.7');
    expect(place('fe80::1%en0')).toBe('fe80:0:0:0'); expect(place('')).toBe('');
  });
  it('says the time to wait in words', () => { expect([1, 7 * MINUTE, 7 * MINUTE + 1, 60 * MINUTE, 90 * MINUTE].map(later)).toEqual(['1분', '7분', '8분', '1시간', '2시간']); });
});

describe('the last day', () => {
  it('lasts until midnight in Korea', () => {
    expect(endOf('2027-02-07')).toBe(Date.parse('2027-02-08T00:00:00+09:00')); expect(lastDay(endOf('2027-02-07')!)).toBe('2027-02-07'); expect(spoken('2027-02-07')).toBe('2027년 2월 7일');
    for (const none of ['2027-02-30', '2027-2-7', '', '2027-13-01', '2027-02-07T00:00']) expect(endOf(none)).toBeUndefined();
  });
});
