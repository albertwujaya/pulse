# Pulse

When do Premier League goals go in? Pulse counts every goal this season by the minute it was scored, for the whole league or one club, and draws each match as a line that spikes at every goal. A live league table sits in between.

It is a static page with no dependencies and no build step.

```sh
npm start   # http://localhost:8000, needs Python 3
npm test    # needs Node 22 or later
```

## How it counts

- Goals are grouped into 18 stretches of five minutes. Stoppage time is counted in the last stretch of its half, so 41–45+ and 86–90+ cover more than five minutes of play.
- An own goal counts for the side that benefits.
- Matches being played are included, so the average per match can move during a game.
- The table is worked out from the scores, with matches being played counted as they stand. It sorts by points, goal difference, then goals scored. It does not know about head-to-head tie-breaks or points deductions.
- Kick-off times are shown in your own time zone.

## Data

Scores come from ESPN's public scoreboard feed, straight from the browser. Today's matches refresh every minute while the page is open. The feed is undocumented and could change without notice.

Not affiliated with the Premier League or ESPN.
