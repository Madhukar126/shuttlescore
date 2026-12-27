/**
 * Plain-language BWF Badminton Rules Guide data.
 * Includes explicit tags for rules effective from 4 January 2027.
 */

export const RULE_CATEGORIES = [
  'All',
  'Scoring',
  'Court & Equipment',
  'Serving',
  'Faults',
  'Lets',
  'Intervals & Conduct',
];

export const RULES_DATA = [
  {
    category: 'Scoring',
    title: 'Best of 3 to 15 (New 2027 System)',
    is2027: true,
    demoId: 'even-odd',
    items: [
      'Starting 4 January 2027, the standard BWF scoring system is best of 3 games to 15 points (rally point).',
      'Every rally scores 1 point, regardless of who served.',
      'From 14–14, a side must lead by 2 points to win (e.g. 16–14, 19–17).',
      'At 20–20, the next point wins immediately — 21 is the sudden-death cap.',
    ],
  },
  {
    category: 'Scoring',
    title: 'Classic 3 × 21 Scoring (Legacy & Casual)',
    items: [
      'In the classic 3 × 21 format, the first side to 21 points wins the game with a 2-point lead.',
      'At 20–20, play continues until one side leads by 2 points.',
      'At 29–29, the 30th point wins the game immediately (30–29 cap).',
      'Casual formats in ShuttleScore also include 1 × 21, 3 × 11 (cap 15), and 5 × 21.',
    ],
  },
  {
    category: 'Court & Equipment',
    title: 'Official Court Dimensions',
    demoId: 'service-lines',
    items: [
      'Length is 13.4 m for both singles and doubles.',
      'Width is 6.1 m for doubles and 5.18 m for singles (inner side lines).',
      'The short service line sits 1.98 m from the net on each side.',
      'The doubles long service line sits 0.76 m inside the back boundary line — and applies ONLY to the serve.',
      'Lines are 40 mm wide and count as IN if touched by the shuttle.',
    ],
  },
  {
    category: 'Court & Equipment',
    title: 'Net, Shuttlecock & Racket',
    demoId: 'net-cord',
    items: [
      'Net height is 1.55 m at the posts and 1.524 m at the centre.',
      'A feathered shuttlecock has 16 feathers in a cork base and weighs 4.74–5.50 g.',
      'The racket frame may not exceed 680 mm long or 230 mm wide.',
    ],
  },
  {
    category: 'Serving',
    title: '1.15 m Fixed Serve Height Rule',
    demoId: 'serve-height',
    items: [
      'The whole shuttle must be below 1.15 m from the court surface when struck by the server’s racket.',
      'The server’s racket shaft must move continuously forward during the serve, hitting the base first.',
      'Both the server’s and receiver’s feet must stay inside their diagonally opposite service courts without touching any lines until the shuttle is hit.',
    ],
  },
  {
    category: 'Serving',
    title: 'Even / Odd Courts & Doubles Rotation',
    demoId: 'even-odd',
    items: [
      'Server’s score EVEN (0, 2, 4…) → serve from the right service court to the opponent’s right court.',
      'Server’s score ODD (1, 3, 5…) → serve from the left service court to the opponent’s left court.',
      'Doubles: partners swap courts ONLY after winning a point on their own serve.',
      'On “service over” (receiving side wins the rally), nobody moves; the player standing in the court matching their new score serves.',
      'The game winner serves first in the next game; in doubles, each side may pick its starting server/receiver for each new game.',
    ],
  },
  {
    category: 'Faults',
    title: 'Net Cord Serve vs. Stuck in the Net',
    demoId: 'net-cord',
    items: [
      'A serve that clips the top net tape and lands inside the correct service court IS LEGAL — play continues.',
      'If a shuttle gets caught on top of or stuck in the net on a SERVE, it is a FAULT.',
      'If a shuttle gets caught on top of or stuck in the net during a RALLY (after the serve is returned), it is a LET and the rally is replayed.',
    ],
  },
  {
    category: 'Faults',
    title: 'Double Hit vs. Frame & Strings',
    demoId: 'double-hit',
    items: [
      'Hitting the shuttle with two separate strokes by the same player (or by a player and their partner successively) is a FAULT.',
      'Catching and holding the shuttle on the strings before slinging it (carry/sling) is a FAULT.',
      'Accidentally hitting the shuttle with the frame AND strings in ONE continuous stroke is LEGAL.',
    ],
  },
  {
    category: 'Faults',
    title: 'Net Touch & Invasion',
    demoId: 'net-touch',
    items: [
      'Touching the net or its posts with your racket, body, or clothing while the shuttle is in play is a FAULT.',
      'Reaching over the net to strike a shuttle before it crosses to your side is a FAULT.',
      'Following through slightly over the net AFTER striking the shuttle on your own side is LEGAL, as long as you do not touch the net.',
    ],
  },
  {
    category: 'Faults',
    title: 'Service Boundaries & Receiver Faults',
    demoId: 'service-lines',
    items: [
      'The doubles long service line (0.76 m inside the back line) applies ONLY to the serve; after the return, the full court length is in play.',
      'A serve landing short of the short service line, wide, or in the wrong diagonal court is a FAULT.',
      'Only the intended receiver may return the serve; if their partner hits it, the serving side wins the point.',
    ],
  },
  {
    category: 'Lets',
    title: 'When Play Stops for a Let',
    demoId: 'net-cord',
    items: [
      'During a rally (not on a serve), the shuttle gets caught on top of the net or trapped in the net.',
      'The server serves before the receiver is ready.',
      'The shuttle disintegrates during play (cork separates from skirt/feathers).',
      'An unforeseen hindrance occurs, or a line judge is unsighted and the umpire cannot call in/out.',
    ],
  },
  {
    category: 'Intervals & Conduct',
    title: 'Intervals & Change of Ends',
    is2027: true,
    items: [
      'Under the 2027 3 × 15 format: a 60-second interval is called ONLY for the first side to reach 8 points in each game (at 11 in classic 3 × 21).',
      'Between games, players get a 120-second (2-minute) interval.',
      'Players change ends after every game, and once the first side reaches 8 (or 11 in 3 × 21) in the deciding game.',
    ],
  },
  {
    category: 'Intervals & Conduct',
    title: 'Misconduct Cards (Yellow, Red, Black)',
    items: [
      'Yellow Card — Warning: issued for delaying play, coaching outside intervals, or unsporting behaviour.',
      'Red Card — Fault penalty: issued for a repeat or serious offence; awards a point to the opponent.',
      'Black Card — Disqualification: issued by the Referee for flagrant or repeated misconduct; ends the match immediately.',
    ],
  },
];

const STOP_WORDS = new Set(['the', 'is', 'a', 'an', 'on', 'in', 'to', 'of', 'my', 'it', 'and', 'or', 'if', 'what', 'when', 'can', 'i', 'do', 'does', 'that', 'this', 'are', 'for', 'with']);

/**
 * Lightweight offline fuzzy scenario matcher over RULES_DATA.
 * Returns top matching rule objects with a positive relevance score.
 */
export function searchRulesByScenario(query, limit = 3) {
  const tokens = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  if (tokens.length === 0) return [];

  const scored = RULES_DATA.map((rule) => {
    const titleTxt = rule.title.toLowerCase();
    const catTxt = rule.category.toLowerCase();
    const bodyTxt = rule.items.join(' ').toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (titleTxt.includes(tok)) score += 4;
      if (catTxt.includes(tok)) score += 2;
      if (bodyTxt.includes(tok)) score += 2;
      // Prefix stem check (e.g. "touch" matches "touched"/"touching")
      if (tok.length >= 4 && bodyTxt.includes(tok.slice(0, 4))) score += 1;
    }
    return { rule, score };
  }).filter((item) => item.score > 0);

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.rule);
}
