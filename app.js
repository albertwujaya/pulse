import { countByStretch, parseMatches, pulsePath, seasonOf, standings } from './pulse.js?v=2';

// shortcut: this ESPN feed is public but undocumented, move to a keyed API if it changes or closes.
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard';
const MINUTE = 60_000;
const $ = id => document.getElementById(id);
const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};
const when = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const plural = (n, word) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;

let season;
let matches = new Map();
let seasonLoadedAt = 0;

const bars = countByStretch([]).map(() => {
  const bar = el('button', '', el('b', ''), el('span', 'tip'));
  bar.type = 'button';
  return bar;
});
$('bars').append(...bars);

async function get(query) {
  const response = await fetch(FEED + query, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Scores feed answered ${response.status}`);
  return parseMatches(await response.json(), season);
}

async function refresh() {
  try {
    if (Date.now() - seasonLoadedAt > 60 * MINUTE) {
      season = seasonOf(new Date());
      const years = await Promise.all([season, season + 1].map(year => get(`?dates=${year}&limit=500`)));
      matches = new Map(years.flat().map(match => [match.id, match]));
      seasonLoadedAt = Date.now();
      fillClubs();
    } else {
      for (const match of await get('')) matches.set(match.id, match); // today's matches only, a far smaller download
    }
    render();
  } catch (error) {
    console.error(error);
    $('status').textContent = matches.size ? 'Scores may be out of date. Trying again in a minute.' : 'Could not load scores. Trying again in a minute.';
  }
}

function fillClubs() {
  const select = $('club');
  const chosen = select.value;
  const clubs = new Map([...matches.values()].map(({ home }) => [home.id, home.name]));
  const options = [...clubs].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => new Option(name, id));
  select.replaceChildren(new Option('All clubs', ''), ...options);
  select.value = clubs.has(chosen) ? chosen : '';
}

function render() {
  const club = $('club').value;
  const shown = [...matches.values()]
    .filter(({ home, away }) => !club || home.id === club || away.id === club)
    .sort((a, b) => a.date.localeCompare(b.date));
  const played = shown.filter(match => match.started);
  const goals = played.flatMap(match => match.goals).filter(goal => !club || goal.team === club);

  const name = club ? $('club').selectedOptions[0].text : 'Premier League';
  $('title').textContent = `${name} goals, ${season}/${String(season + 1).slice(2)}`;
  $('total').textContent = goals.length.toLocaleString('en-GB');
  $('status').textContent = statusText(shown);
  renderStretches(countByStretch(goals), goals.length, played.length);

  $('standings').replaceChildren(...standings(matches.values()).map((row, i) => clubRow(row, i + 1, row.id === club)));

  const latest = played.toReversed().sort((a, b) => b.live - a.live).slice(0, 10);
  $('matches').replaceChildren(...latest.map(matchRow));
}

function statusText(shown) {
  const live = shown.filter(match => match.live).length;
  if (live) return `${live} ${live === 1 ? 'match' : 'matches'} live now`;
  const next = shown.find(match => match.upcoming);
  return next ? `Next: ${next.home.short} v ${next.away.short}, ${when.format(new Date(next.date))}` : 'No matches scheduled';
}

function renderStretches(stretches, total, played) {
  const max = Math.max(...stretches.map(s => s.goals));
  const peaks = stretches.filter(s => max && s.goals === max);
  $('finding').textContent = !total ? 'No goals yet this season.'
    : `${(total / played).toFixed(1)} per match. `
      + (peaks.length === 1 ? `Minutes ${peaks[0].label} bring the most: ${max}${peaks[0].stoppage ? `, including ${peaks[0].stoppage} in stoppage time` : ''}.` : '');

  const step = [1, 2, 5, 10, 20, 50, 100, 200].find(n => max / n <= 4);
  $('grid').replaceChildren(...Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => {
    const line = el('i', '', String(i * step));
    line.style.bottom = `${i * step / (max || 1) * 100}%`;
    return line;
  }));

  stretches.forEach(({ label, goals, stoppage }, i) => {
    const [value, tip] = bars[i].children;
    const peak = max > 0 && goals === max;
    bars[i].style.setProperty('--h', `${goals / (max || 1) * 100}%`);
    bars[i].classList.toggle('peak', peak);
    value.textContent = peak ? goals : '';
    tip.replaceChildren(el('strong', '', plural(goals, 'goal')), `Minutes ${label}`, ...(stoppage ? [el('br', ''), `${stoppage} in stoppage time`] : []));
    bars[i].ariaLabel = `Minutes ${label}: ${plural(goals, 'goal')}${stoppage ? `, ${stoppage} in stoppage time` : ''}`;
  });
  $('rows').replaceChildren(...stretches.map(({ label, goals, stoppage }) =>
    el('tr', '', el('td', '', label), el('td', '', String(stoppage)), el('td', '', String(goals)))));
}

function clubRow(row, position, chosen) {
  const { name, live, played, won, drawn, lost, scored, conceded, points } = row;
  const difference = scored - conceded;
  const club = el('th', '', name, ...(live ? [' ', el('small', '', 'Live')] : []));
  club.scope = 'row';
  const cells = [won, drawn, lost, scored, conceded].map(n => el('td', 'wide', String(n)));
  return el('tr', chosen ? 'chosen' : '', el('td', '', String(position)), club, el('td', '', String(played)), ...cells,
    el('td', '', difference > 0 ? `+${difference}` : String(difference).replace('-', '−')), el('td', '', el('strong', '', String(points))));
}

function matchRow(match) {
  const { home, away, goals } = match;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 40');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', pulsePath(match));
  svg.append(path);

  const scorers = team => goals.filter(goal => goal.team === team.id)
    .map(({ scorer, minute, extra, note }) => `${scorer} ${minute}${extra ? `+${extra}` : ''}'${note}`).join(', ');
  const side = team => el('div', 'side', el('span', '', team.short), el('strong', '', team.score), el('small', '', scorers(team)));
  return el('li', match.live ? 'live' : '',
    el('small', 'clock', match.live ? `Live, ${match.clock}` : day.format(new Date(match.date))),
    el('div', 'sides', side(home), side(away)), svg);
}

$('club').addEventListener('change', () => matches.size && render());
document.addEventListener('visibilitychange', () => document.hidden || refresh());
setInterval(() => document.hidden || refresh(), MINUTE);
refresh();
