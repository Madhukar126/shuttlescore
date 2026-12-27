/**
 * Data-driven SVG rule & error animation engine.
 * Features realistic shuttle flight (fast off racket, steep drop),
 * freeze-frame highlight ring + stamp, compare toggle, and "Spot the Fault" quiz data.
 */

export const DEMO_CLIPS = [
  {
    id: 'serve-height',
    category: 'Serving',
    title: 'Service Height Rule (1.15 m)',
    view: 'side',
    duration: 4.0,
    freezeAt: 0.24,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'LEGAL SERVE',
        explanation: 'The entire shuttle is struck below 1.15 m with stationary feet and one continuous forward swing.',
        captions: [
          [0.0, 'Server sets up stationary with the shuttle below the 1.15 m line.'],
          [0.24, 'FREEZE: Contact point is clearly below 1.15 m — Legal!'],
          [0.45, 'Fast off the racket, then a steep aerodynamic drop over the net.'],
        ],
        shuttle: { p0: [188, 178], p1: [295, 58], p2: [490, 224], steep: true },
        highlight: [188, 178],
        racketY: 178,
        show115: true,
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'SERVICE FAULT',
        explanation: 'Striking the shuttle above the 1.15 m fixed height line is a service fault.',
        captions: [
          [0.0, 'Server raises the shuttle too high before striking...'],
          [0.24, 'FREEZE: Contact is ABOVE the 1.15 m line — Fault!'],
          [0.5, 'Even if the serve lands inside, the opponent wins the rally.'],
        ],
        shuttle: { p0: [188, 120], p1: [320, 48], p2: [490, 220], steep: true },
        highlight: [188, 120],
        racketY: 120,
        show115: true,
      },
    },
  },
  {
    id: 'service-lines',
    category: 'Court Lines',
    title: 'Doubles Long Service Line',
    view: 'top',
    duration: 4.0,
    freezeAt: 0.82,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'IN — RALLY / SINGLES',
        explanation: 'The doubles long service line applies ONLY to the serve. During a rally (or in singles), the back tramline is IN.',
        captions: [
          [0.0, 'Shuttle accelerates quickly deep toward the baseline.'],
          [0.82, 'FREEZE: Inside the back boundary — LEGAL in singles or during a rally.'],
        ],
        shuttle: { p0: [175, 204], p1: [365, 118], p2: [560, 96], steep: false },
        highlight: [560, 96],
        zone: 'doubles-back',
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'OUT — DOUBLES SERVE',
        explanation: 'On a doubles serve, the shuttle must land short of the inner back line (0.76 m inside the baseline).',
        captions: [
          [0.0, 'Doubles serve travels too deep past the inner long service line...'],
          [0.82, 'FREEZE: Lands in the 0.76 m back strip — FAULT on a doubles serve!'],
        ],
        shuttle: { p0: [175, 204], p1: [365, 118], p2: [564, 96], steep: false },
        highlight: [564, 96],
        zone: 'doubles-back-fault',
      },
    },
  },
  {
    id: 'even-odd',
    category: 'Serving',
    title: 'Even / Odd Diagonal Court',
    view: 'top',
    duration: 4.0,
    freezeAt: 0.78,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'LEGAL DIAGONAL',
        explanation: 'With an even score (0, 2, 4…), serve diagonally from your Right service court to the opponent’s Right court.',
        captions: [
          [0.0, 'Score is 0–0 (even). Server stands in the Right service court.'],
          [0.78, 'FREEZE: Shuttle lands diagonally in opponent’s Right court — LEGAL.'],
        ],
        shuttle: { p0: [182, 208], p1: [320, 152], p2: [466, 98], steep: false },
        highlight: [466, 98],
        zone: 'diagonal-right',
        scoreBanner: '0 – 0 (Even)',
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'WRONG COURT',
        explanation: 'Serving straight ahead into the opposite Left court when your score is even is a service fault.',
        captions: [
          [0.0, 'Score is 0–0 (even), yet the server aims straight ahead...'],
          [0.78, 'FREEZE: Wrong service court — FAULT!'],
        ],
        shuttle: { p0: [182, 208], p1: [320, 208], p2: [466, 208], steep: false },
        highlight: [466, 208],
        zone: 'wrong-court',
        scoreBanner: '0 – 0 (Even)',
      },
    },
  },
  {
    id: 'net-touch',
    category: 'Net & Faults',
    title: 'Net Touch vs. Follow-Through',
    view: 'side',
    duration: 4.0,
    freezeAt: 0.56,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'CLEAN FOLLOW-THROUGH',
        explanation: 'After hitting the shuttle on your own side, your racket may follow through slightly over the net without touching it.',
        captions: [
          [0.0, 'Player strikes the shuttle cleanly on their own side of the net.'],
          [0.56, 'FREEZE: No contact with the net tape — LEGAL play.'],
        ],
        shuttle: { p0: [288, 118], p1: [380, 96], p2: [478, 224], steep: true },
        highlight: [300, 128],
        racketNetTouch: false,
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'NET TOUCH FAULT',
        explanation: 'Touching the net or its supports with your racket, body, or clothing while the shuttle is in play is a fault.',
        captions: [
          [0.0, 'Player lunges tightly at the net...'],
          [0.56, 'FREEZE: Racket touches the net while shuttle is in play — FAULT!'],
        ],
        shuttle: { p0: [312, 118], p1: [380, 102], p2: [472, 224], steep: true },
        highlight: [320, 130],
        racketNetTouch: true,
      },
    },
  },
  {
    id: 'net-cord',
    category: 'Lets & Net',
    title: 'Net Cord Drop vs. Stuck in Net',
    view: 'side',
    duration: 4.0,
    freezeAt: 0.55,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'NET CORD — PLAY ON',
        explanation: 'A serve or rally shot that clips the top net tape and drops into the correct court is LEGAL.',
        captions: [
          [0.0, 'Shuttle clips the top tape of the net...'],
          [0.55, 'FREEZE: Tumbles over into the opponent’s court — LEGAL, play on!'],
        ],
        shuttle: { p0: [135, 192], p1: [255, 86], p2: [320, 112], dropTo: [388, 228], netCord: true },
        highlight: [320, 112],
      },
      fault: {
        verdict: 'LET',
        stamp: 'STUCK IN NET — LET (RALLY)',
        explanation: 'In a rally, a shuttle caught on top of or stuck in the net is a LET (replay). On a serve, the same thing is a FAULT.',
        captions: [
          [0.0, 'During a rally, the shuttle strikes the net cord...'],
          [0.55, 'FREEZE: Caught on the net during a rally — LET, replay the point!'],
        ],
        shuttle: { p0: [135, 192], p1: [255, 88], p2: [318, 112], stuck: true },
        highlight: [318, 112],
      },
    },
  },
  {
    id: 'double-hit',
    category: 'Contact Faults',
    title: 'Single Stroke vs. Double Hit',
    view: 'side',
    duration: 4.0,
    freezeAt: 0.52,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'ONE STROKE (FRAME + STRINGS OK)',
        explanation: 'Hitting the frame and strings accidentally during ONE continuous stroke is legal.',
        captions: [
          [0.0, 'Shuttle arrives quickly toward the defender...'],
          [0.52, 'FREEZE: Single continuous stroke sends it back over — LEGAL!'],
        ],
        shuttle: { p0: [470, 128], p1: [330, 96], p2: [212, 168], returnTo: [470, 200] },
        highlight: [212, 168],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'TWO SEPARATE STROKES',
        explanation: 'Striking the shuttle twice in succession (or both partners hitting it consecutively) is a fault.',
        captions: [
          [0.0, 'First hit pops the shuttle up on the same side...'],
          [0.52, 'FREEZE: Second separate stroke before crossing net — FAULT!'],
        ],
        shuttle: { p0: [470, 128], p1: [330, 96], p2: [212, 168], doubleHit: true },
        highlight: [194, 156],
      },
    },
  },
];

// Fast off the racket, then steeper deceleration/drop
function shuttleEase(t) {
  return 1 - Math.pow(1 - t, 1.85);
}

function quadBezier(p0, p1, p2, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * p0[0] + 2 * inv * t * p1[0] + t * t * p2[0],
    y: inv * inv * p0[1] + 2 * inv * t * p1[1] + t * t * p2[1],
  };
}

function drawShuttle(x, y, angle = 0, tint = '#ffffff') {
  return `
    <g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${angle.toFixed(1)})">
      <polygon points="0,0 -17,-7.5 -17,7.5" fill="${tint}" opacity="0.94" stroke="#1e293b" stroke-width="1"/>
      <circle cx="2" cy="0" r="5.2" fill="#e5c690" stroke="#7c5320" stroke-width="1"/>
    </g>`;
}

function drawSideCourt() {
  return `
    <rect x="0" y="0" width="640" height="310" fill="#173a2d"/>
    <rect x="0" y="232" width="640" height="78" fill="#235c45"/>
    <line x1="20" y1="232" x2="620" y2="232" stroke="#f4f7f5" stroke-width="3"/>
    <line x1="320" y1="112" x2="320" y2="232" stroke="#f4f7f5" stroke-width="4" stroke-dasharray="5 4"/>
    <line x1="315" y1="112" x2="325" y2="112" stroke="#facc15" stroke-width="5"/>
    <text x="320" y="102" text-anchor="middle" fill="#fde68a" font-size="11" font-weight="700">NET (1.55m posts / 1.524m centre)</text>`;
}

function drawTopCourt() {
  return `
    <rect x="0" y="0" width="640" height="310" fill="#173a2d"/>
    <rect x="60" y="42" width="520" height="226" fill="#236e54" stroke="#f4f7f5" stroke-width="3"/>
    <rect x="60" y="42" width="32" height="226" fill="rgba(250,204,21,0.16)"/>
    <rect x="548" y="42" width="32" height="226" fill="rgba(250,204,21,0.16)"/>
    <line x1="92" y1="42" x2="92" y2="268" stroke="#f4f7f5" stroke-width="1.8"/>
    <line x1="548" y1="42" x2="548" y2="268" stroke="#f4f7f5" stroke-width="1.8"/>
    <line x1="60" y1="62" x2="580" y2="62" stroke="#f4f7f5" stroke-width="1.8"/>
    <line x1="60" y1="248" x2="580" y2="248" stroke="#f4f7f5" stroke-width="1.8"/>
    <line x1="245" y1="42" x2="245" y2="268" stroke="#f4f7f5" stroke-width="2"/>
    <line x1="395" y1="42" x2="395" y2="268" stroke="#f4f7f5" stroke-width="2"/>
    <line x1="60" y1="155" x2="245" y2="155" stroke="#f4f7f5" stroke-width="2"/>
    <line x1="395" y1="155" x2="580" y2="155" stroke="#f4f7f5" stroke-width="2"/>
    <line x1="320" y1="32" x2="320" y2="278" stroke="#facc15" stroke-width="4" stroke-dasharray="6 4"/>`;
}

function activeCaption(captions, progress) {
  let text = captions[0]?.[1] || '';
  for (const [at, line] of captions) {
    if (progress >= at) text = line;
  }
  return text;
}

/**
 * Render one SVG frame for a clip variant at normalized progress 0..1.
 * Returns { svg, caption }.
 */
export function renderDemoSvg(clip, variantKey, progress, options = {}) {
  const { hideVerdict = false } = options;
  const v = clip.variants[variantKey] || clip.variants.legal;
  const p = Math.max(0, Math.min(1, progress));
  let svg = clip.view === 'top' ? drawTopCourt() : drawSideCourt();

  // Optional 1.15m serve height line
  if (v.show115) {
    const color = v.verdict === 'FAULT' ? '#f87171' : '#86efac';
    svg += `
      <line x1="40" y1="148" x2="290" y2="148" stroke="${color}" stroke-width="2" stroke-dasharray="6 5"/>
      <text x="48" y="140" fill="${color}" font-size="11" font-weight="700">1.15m Max Serve Height</text>
      <circle cx="140" cy="118" r="13" fill="#f3d2b3"/>
      <line x1="140" y1="131" x2="140" y2="190" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
      <line x1="140" y1="190" x2="128" y2="232" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
      <line x1="140" y1="190" x2="155" y2="232" stroke="#e2e8f0" stroke-width="5" stroke-linecap="round"/>
      <g transform="translate(174, ${v.racketY}) rotate(${(-24 + (1 - p) * 28).toFixed(1)})">
        <line x1="-26" y1="0" x2="4" y2="0" stroke="#facc15" stroke-width="3"/>
        <ellipse cx="14" cy="0" rx="12" ry="8.5" fill="none" stroke="#facc15" stroke-width="2.5"/>
      </g>`;
  }

  // Optional top-down zone highlight
  if (v.zone === 'doubles-back-fault') {
    svg += `<rect x="548" y="42" width="32" height="226" fill="rgba(239,68,68,0.34)"/>`;
  } else if (v.zone === 'diagonal-right') {
    svg += `<rect x="60" y="155" width="185" height="113" fill="rgba(52,211,153,0.18)" stroke="#6ee7b7" stroke-width="1.5"/>`;
    svg += `<rect x="395" y="42" width="185" height="113" fill="rgba(52,211,153,0.18)" stroke="#6ee7b7" stroke-width="1.5"/>`;
  } else if (v.zone === 'wrong-court') {
    svg += `<rect x="60" y="155" width="185" height="113" fill="rgba(250,204,21,0.14)"/>`;
    svg += `<rect x="395" y="155" width="185" height="113" fill="rgba(239,68,68,0.28)" stroke="#f87171" stroke-width="1.5"/>`;
  }
  if (v.scoreBanner) {
    svg += `<rect x="268" y="8" width="104" height="24" rx="6" fill="rgba(15,34,26,0.92)" stroke="#facc15"/><text x="320" y="24" text-anchor="middle" fill="#fef08a" font-size="11" font-weight="700">${v.scoreBanner}</text>`;
  }

  // Optional net touch racket
  if (typeof v.racketNetTouch === 'boolean') {
    const rx = v.racketNetTouch ? 318 : 298;
    const strokeCol = v.racketNetTouch && p >= clip.freezeAt - 0.08 ? '#ef4444' : '#facc15';
    svg += `<g transform="translate(${rx}, 128)"><line x1="-42" y1="54" x2="-4" y2="8" stroke="#facc15" stroke-width="3"/><ellipse cx="2" cy="0" rx="12" ry="18" fill="none" stroke="${strokeCol}" stroke-width="3"/></g>`;
  }

  // Compute realistic shuttle trajectory
  const s = v.shuttle;
  let pos;
  let angle = -16;
  if (s.netCord) {
    if (p < 0.5) {
      pos = quadBezier(s.p0, s.p1, s.p2, shuttleEase(p / 0.5));
      angle = -22;
    } else {
      const t2 = (p - 0.5) / 0.5;
      pos = quadBezier(s.p2, [344, 118], s.dropTo, t2 * t2 * 0.4 + t2 * 0.6);
      angle = 72;
    }
  } else if (s.stuck) {
    if (p < 0.52) {
      pos = quadBezier(s.p0, s.p1, s.p2, shuttleEase(p / 0.52));
      angle = -18;
    } else {
      pos = { x: s.p2[0], y: s.p2[1] + Math.sin(p * 36) * 1.5 };
      angle = 40;
    }
  } else if (s.doubleHit) {
    if (p < 0.34) {
      pos = quadBezier(s.p0, s.p1, s.p2, p / 0.34);
      angle = 190;
    } else if (p < 0.56) {
      pos = quadBezier(s.p2, [204, 122], [194, 156], (p - 0.34) / 0.22);
      angle = 165;
    } else {
      pos = quadBezier([194, 156], [305, 84], [430, 178], shuttleEase((p - 0.56) / 0.44));
      angle = 18;
    }
  } else if (s.returnTo) {
    if (p < 0.38) {
      pos = quadBezier(s.p0, s.p1, s.p2, p / 0.38);
      angle = 188;
    } else {
      pos = quadBezier(s.p2, [330, 74], s.returnTo, shuttleEase((p - 0.38) / 0.62));
      angle = 14;
    }
  } else {
    const t = s.steep ? shuttleEase(Math.max(0, Math.min(1, p))) : p;
    pos = quadBezier(s.p0, s.p1, s.p2, t);
    angle = s.steep ? -20 + t * 88 : -18;
  }

  // Faint flight arc preview
  svg += `<path d="M ${s.p0[0]} ${s.p0[1]} Q ${s.p1[0]} ${s.p1[1]} ${s.p2[0]} ${s.p2[1]}" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="2" stroke-dasharray="5 5"/>`;

  // Shuttle sprite
  const shuttleTint = !hideVerdict && v.verdict === 'FAULT' && p >= clip.freezeAt ? '#fecaca' : '#ffffff';
  svg += drawShuttle(pos.x, pos.y, angle, shuttleTint);

  // Freeze-frame highlight ring + stamp
  const showStamp = !hideVerdict && Math.abs(p - clip.freezeAt) < 0.22;
  if (showStamp && v.highlight) {
    const ringColor = v.verdict === 'LEGAL' ? '#34d399' : v.verdict === 'LET' ? '#f59e0b' : '#f87171';
    svg += `<circle cx="${v.highlight[0]}" cy="${v.highlight[1]}" r="24" fill="none" stroke="${ringColor}" stroke-width="3.5" stroke-dasharray="6 4"/>`;
    svg += `<rect x="200" y="38" width="240" height="32" rx="8" fill="${ringColor}" opacity="0.96"/>`;
    svg += `<text x="320" y="59" text-anchor="middle" fill="#0f221a" font-size="13" font-weight="900" letter-spacing="0.06em">${v.stamp}</text>`;
  }

  return {
    svg,
    caption: hideVerdict ? 'Watch carefully — is this LEGAL, FAULT, or LET?' : activeCaption(v.captions, p),
  };
}
