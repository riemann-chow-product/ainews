import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, grid, moveMonth, summarize, resetPatterns } from '../calendar.js';
import { checkedAt, records } from '../records.js';

test('calendar weeks start on Monday and contain exactly seven days', () => {
  for (const month of ['2024-02', '2025-06', '2026-12', '2027-02', '2027-08']) {
    const days = grid(month);
    assert.equal(days.length % 7, 0);
    assert.equal(new Date(days[0]).getUTCDay(), 1);
    assert.equal(new Date(days.at(-1)).getUTCDay(), 0);
    assert.ok(days.includes(month + '-01'));
    assert.equal(days.filter(d => d.startsWith(month)).length,
      Number(addDays(moveMonth(month + '-01', 1), -1).slice(-2)));
    days.slice(1).forEach((date, i) => assert.equal(date, addDays(days[i], 1)));
  }
});

test('month changes clamp leap days and wrap at the end of a year', () => {
  assert.equal(moveMonth('2024-01-31', 1), '2024-02-29');
  assert.equal(moveMonth('2025-03-31', -1), '2025-02-28');
  assert.equal(moveMonth('2026-12-31', 1), '2027-01-31');
  assert.equal(moveMonth('2027-01-01', -1), '2026-12-01');
});

test('a repeat post, an unknown method and a forecast do not increase the reset count', () => {
  const data = ['reset', 'forecast', 'unknown', 'credit', 'reset'].map(kind => ({
    date: '2026-12-10', time: '10:30', kind
  }));
  assert.deepEqual(summarize(data), { resets: 1, credits: 1, median: null, latest: '2026-12-10' });
});

test('the reporting window includes 90 Beijing dates and measures fractional days', () => {
  const end = checkedAt.slice(0, 10);
  const start = addDays(end, -89);
  const history = records.filter(r => r.date >= start && r.date <= end);
  assert.deepEqual(summarize(history), { resets: 21, credits: 6, median: '2.2', latest: '2026-12-30' });
  assert.equal(summarize(history.filter(r => r.date.startsWith('2026-12'))).resets, 9);
});

test('reset patterns use confirmed civil days and never invent a midnight grant',()=>{
  const rows=[
    {date:'2026-12-01',time:'01:30'},
    {date:'2026-12-21',time:'16:30'},
    {date:'2026-12-21',time:'09:45'},
    {date:'2026-12-22',time:'00:00',precision:'day'},
    {date:'2026-12-23',kind:'credit'},
    {date:'2026-12-24',kind:'forecast'},
    {date:'2026-12-25',time:'',phase:'in_progress'},
    {date:'2026-12-26',time:'00:00',precision:'unknown'},
    {date:'2027-01-02',time:'22:59'}
  ].map(row=>({kind:'reset',precision:'minute',...row}));
  assert.deepEqual(resetPatterns(rows,'2027-01-01',30),{
    intervals:[1,0,1,0,0],hours:[0,0,1,0,0,0],total:3,timed:1
  });
  assert.deepEqual(resetPatterns(rows,'2027-01-01',0).intervals,[1,0,1,0,1]);
});
