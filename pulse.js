// The season runs August to May, so from July on it is named after the current year.
export const seasonOf = date => date.getFullYear() - (date.getMonth() < 6 ? 1 : 0);

export const parseMatches = (feed, season) => feed.events
  .filter(event => event.season.year === season)
  .map(event => {
    const { competitors, details = [] } = event.competitions[0];
    const { state, completed } = event.status.type;
    const side = where => {
      const { score, team } = competitors.find(c => c.homeAway === where);
      return { id: team.id, name: team.displayName, short: team.shortDisplayName, score };
    };
    return {
      id: event.id,
      date: event.date,
      live: state === 'in',
      started: state === 'in' || completed,
      upcoming: state === 'pre',
      clock: event.status.type.shortDetail,
      home: side('home'),
      away: side('away'),
      goals: details.filter(d => d.scoringPlay && !d.shootout).map(d => {
        const [minute, extra = 0] = d.clock.displayValue.match(/\d+/g).map(Number);
        return {
          minute, extra,
          team: d.team.id, // for an own goal the feed gives the side that benefits
          scorer: d.athletesInvolved?.[0]?.shortName ?? 'Unknown',
          note: d.ownGoal ? ' (og)' : d.penaltyKick ? ' (pen)' : '',
        };
      }),
    };
  });

// 18 five-minute stretches. Stoppage time belongs to the last stretch of its half.
export function countByStretch(goals) {
  const stretches = Array.from({ length: 18 }, (_, i) => ({
    label: `${i * 5 + 1}–${i * 5 + 5}${i === 8 || i === 17 ? '+' : ''}`, goals: 0, stoppage: 0,
  }));
  for (const { minute, extra } of goals) {
    const stretch = stretches[Math.min(17, Math.floor((Math.max(minute, 1) - 1) / 5))];
    stretch.goals++;
    if (extra) stretch.stoppage++;
  }
  return stretches;
}

// Matches being played count as if they ended now, so the table moves with every goal.
// shortcut: no head-to-head tie-break or points deductions, add them if a season needs one.
export function standings(matches) {
  const clubs = new Map();
  for (const { home, away, started, live } of matches) {
    for (const [team, rival] of [[home, away], [away, home]]) {
      if (!clubs.has(team.id)) clubs.set(team.id, { id: team.id, name: team.name, live: false, played: 0, won: 0, drawn: 0, lost: 0, scored: 0, conceded: 0, points: 0 });
      if (!started) continue;
      const club = clubs.get(team.id);
      const [scored, conceded] = [Number(team.score), Number(rival.score)];
      club.live ||= live;
      club.played++;
      club.scored += scored;
      club.conceded += conceded;
      club[scored > conceded ? 'won' : scored < conceded ? 'lost' : 'drawn']++;
      club.points += scored > conceded ? 3 : scored < conceded ? 0 : 1;
    }
  }
  return [...clubs.values()].sort((a, b) => b.points - a.points
    || (b.scored - b.conceded) - (a.scored - a.conceded) || b.scored - a.scored || a.name.localeCompare(b.name));
}

// A flat line across a 100 x 40 box that spikes up for home goals and down for away goals.
export const pulsePath = ({ goals, home }) => 'M0 20' + goals
  .map(({ minute, extra, team }) => ({ x: Math.min(98, minute < 90 ? minute : minute + extra), y: team === home.id ? 3 : 37 }))
  .sort((a, b) => a.x - b.x)
  .map(({ x, y }) => `H${x - 0.8}L${x} ${y}L${x + 0.8} 20`)
  .join('') + 'H100';
