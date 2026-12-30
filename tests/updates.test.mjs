import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExchange, fetchExchange } from '../service/exchange.js';
import { claimed, nextCycle } from '../lib/cost.js';
import { validUpdate } from '../lib/sync.js';
import { timeline, milestones } from '../lib/milestones.js';

const xml = `<Cube time='2026-12-30'>
  <Cube currency="USD" rate="1.2"/>
  <Cube currency='CNY' rate='8.46'/>
</Cube>`;

test('derive CNY per USD from the same ECB quote and reject invalid or older data', async () => {
  assert.equal(parseExchange(xml).rate, 7.05);
  assert.throws(() => parseExchange(xml.replace('USD', 'CHF')));
  assert.throws(() => parseExchange(xml.replace('1.2', '0')));
  assert.throws(() => parseExchange(xml.replace('12-30', '02-30')));
  await assert.rejects(fetchExchange(async () => new Response(xml.replace('2026', '2020'))), /Stale/);
  await assert.rejects(fetchExchange(async () => new Response('', { status: 503 })), /503/);
});

test('weekly credits reset on Monday, with or without a specified UTC hour', () => {
  const beijing = { cycle:'weekly' };
  const timed = { ...beijing, resetUtc:'05:30' };
  const change = Date.parse('2027-01-03T16:00:00Z');
  assert.equal(nextCycle(beijing, change - 1), change);
  assert(claimed(beijing, '2026-12-29', change - 1));
  assert(!claimed(beijing, '2026-12-29', change));
  assert(claimed(timed, '2026-12-29', change));
  assert.equal(nextCycle(timed, change), Date.parse('2027-01-04T05:30:00Z'));
  assert(!claimed(timed, '2027-01-03', Date.parse('2027-01-04T05:30:00Z')));
  const edit = { category:'claims', item:'napkin', changed:123, value:'2027-02-30' };
  assert(!validUpdate(edit));
  assert(!validUpdate({ ...edit, value:1 }));
  assert(validUpdate({ ...edit, value:null }));
});

test('topic timeline sorts by day and collapses duplicate source URLs', () => {
  const first = milestones('openai')[0];
  const item = { ...first, id:'new', url:first.url.replace(/\/$/, '') + '/' };
  const entries = timeline([{...item, tags:['other']}, item], 'openai');
  assert.equal(entries.length, milestones('openai').length);
  assert.equal(entries.filter(i => i.id === 'new').length, 1);
  assert(entries.every((r,i) => !i || entries[i-1].day >= r.day));
});
