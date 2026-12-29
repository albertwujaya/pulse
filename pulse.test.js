import assert from 'node:assert/strict';
import test from 'node:test';
import { countByStretch, parseMatches, pulsePath, seasonOf, standings } from './pulse.js';

const goal = (displayValue, team, extra) => ({ scoringPlay: true, clock: { displayValue }, team: { id: team }, ...extra });
const event = (year, details) => ({
  id: '1', date: '2026-12-27T19:00Z', season: { year },
  status: { type: { state: 'post', completed: true, shortDetail: 'FT' } },
  competitions: [{
    details,
    competitors: ['away', 'home'].map(homeAway => ({ homeAway, score: '1', team: { id: homeAway, displayName: homeAway, shortDisplayName: homeAway } })),
  }],
});

test('season changes in July', () => {
  assert.equal(seasonOf(new Date(2027, 4, 30)), 2026);
  assert.equal(seasonOf(new Date(2027, 6, 1)), 2027);
});

test('keeps this season and only the goals', () => {
  const card = { scoringPlay: false, clock: { displayValue: "12'" }, team: { id: 'home' } };
  const matches = parseMatches({ events: [event(2025, []), event(2026, [card, goal("45'+2'", 'home', { ownGoal: true })])] }, 2026);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].home.name, 'home');
  assert.deepEqual(matches[0].goals, [{ minute: 45, extra: 2, team: 'home', scorer: 'Unknown', note: ' (og)' }]);
});

test('stretch edges and stoppage time', () => {
  const at = (minute, extra = 0) => ({ minute, extra });
  const stretches = countByStretch([at(1), at(5), at(6), at(45, 3), at(46), at(90), at(90, 7)]);
  assert.deepEqual(stretches.map(s => s.goals), [2, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 2]);
  assert.equal(stretches[8].stoppage, 1);
  assert.equal(stretches[17].stoppage, 1);
  assert.equal(stretches[17].label, '86–90+');
});

test('table counts live matches and sorts by points, goal difference, goals scored', () => {
  const match = (home, away, h, a, extra) => ({ started: true, live: false, home: { id: home, name: home, score: h }, away: { id: away, name: away, score: a }, ...extra });
  const table = standings([
    match('A', 'B', '1', '0'),
    match('C', 'D', '10', '2', { live: true }),
    match('E', 'F', '3', '2'),
    match('B', 'F', '0', '0', { started: false }),
  ]);
  assert.deepEqual(table.map(c => c.id), ['C', 'E', 'A', 'F', 'B', 'D']);
  assert.deepEqual(table.map(c => c.points), [3, 3, 3, 0, 0, 0]);
  assert.deepEqual(table.filter(c => c.live).map(c => c.id), ['C', 'D']);
  assert.equal(table.find(c => c.id === 'B').played, 1);
});

test('home goals go up, away goals go down, in time order', () => {
  const home = { id: 'h' };
  assert.equal(pulsePath({ home, goals: [] }), 'M0 20H100');
  assert.equal(
    pulsePath({ home, goals: [{ minute: 60, extra: 0, team: 'a' }, { minute: 10, extra: 0, team: 'h' }] }),
    'M0 20H9.2L10 3L10.8 20H59.2L60 37L60.8 20H100',
  );
});
