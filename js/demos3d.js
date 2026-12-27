/**
 * Zero-dependency 3D Perspective Canvas Engine for ShuttleScore Rules Academy.
 * Projects official BWF court coordinates (meters: X 0..6.10, Y 0..13.40, Z height)
 * onto an HTML5 <canvas> with drag-to-orbit, camera presets, shadows, net mesh,
 * 1.15m serve-height plane, realistic shuttle flight, and freeze-frame stamps.
 */

const W = 6.10;
const L = 13.40;
const NET_Y = 6.70;
const NET_POST_H = 1.55;
const NET_MID_H = 1.524;
const SINGLES_INSET = 0.46;
const SHORT_SRV = 1.98;
const DBL_BACK = 0.76;

export const CAMERA_PRESETS = {
  broadcast: { label: 'TV', yaw: 0.34, pitch: 0.42, zoom: 1.0, target: [3.05, 6.7, 0.55] },
  umpire: { label: 'Umpire', yaw: 1.48, pitch: 0.24, zoom: 1.12, target: [3.05, 6.7, 0.9] },
  overhead: { label: 'Overhead', yaw: 0.0, pitch: 1.32, zoom: 0.88, target: [3.05, 6.7, 0.0] },
  net: { label: 'Net Cam', yaw: 1.12, pitch: 0.14, zoom: 1.48, target: [3.05, 6.7, 1.15] },
};

export const CLIPS_3D = [
  {
    id: 'serve-height',
    category: 'Serving',
    title: 'Service Height Rule (1.15 m)',
    defaultCam: 'umpire',
    duration: 4.0,
    freezeAt: 0.24,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'LEGAL SERVE (< 1.15 m)',
        explanation: 'Whole shuttle is struck below the 1.15 m horizontal plane with stationary feet and one forward motion.',
        captions: [
          [0.0, 'Server sets up with feet stationary behind the short service line.'],
          [0.24, 'FREEZE: Shuttle contact at 0.92 m — clearly below the 1.15 m plane!'],
          [0.48, 'Fast launch off the racket, then a steep aerodynamic drop over the net.'],
        ],
        show115: true,
        racketHit: [4.2, 4.45, 0.92],
        path: [
          { t: 0.0, p: [4.2, 4.45, 0.92] },
          { t: 0.24, p: [4.2, 4.45, 0.92] },
          { t: 0.55, p: [3.1, 6.7, 1.88] },
          { t: 1.0, p: [1.9, 9.8, 0.02] },
        ],
        highlight: [4.2, 4.45, 0.92],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'SERVICE FAULT (> 1.15 m)',
        explanation: 'Striking the shuttle above 1.15 m from the floor is a service fault — opponent scores immediately.',
        captions: [
          [0.0, 'Server lifts the shuttle above waist / 1.15 m height...'],
          [0.24, 'FREEZE: Contact at 1.38 m — ABOVE the 1.15 m legal height plane!'],
          [0.52, 'Even when the shuttle lands inside the court, it is a FAULT.'],
        ],
        show115: true,
        racketHit: [4.2, 4.45, 1.38],
        path: [
          { t: 0.0, p: [4.2, 4.45, 1.38] },
          { t: 0.24, p: [4.2, 4.45, 1.38] },
          { t: 0.55, p: [3.1, 6.7, 2.15] },
          { t: 1.0, p: [1.9, 9.6, 0.02] },
        ],
        highlight: [4.2, 4.45, 1.38],
      },
    },
  },
  {
    id: 'service-lines',
    category: 'Court Lines',
    title: 'Doubles Long Service Line',
    defaultCam: 'broadcast',
    duration: 4.0,
    freezeAt: 0.84,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'IN — RALLY / SINGLES',
        explanation: 'The 0.76 m back strip is OUT only on a doubles serve. During rallies (and in singles), the full 13.4 m length is IN.',
        captions: [
          [0.0, 'Deep clear arcs across the court toward the far baseline.'],
          [0.84, 'FREEZE: Lands at 12.95 m — LEGAL in a rally or singles!'],
        ],
        highlightBackStrip: 'legal',
        path: [
          { t: 0.0, p: [4.3, 4.2, 1.0] },
          { t: 0.45, p: [3.2, 8.2, 3.6] },
          { t: 0.84, p: [1.9, 12.95, 0.02] },
          { t: 1.0, p: [1.9, 12.95, 0.02] },
        ],
        highlight: [1.9, 12.95, 0.03],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'OUT — DOUBLES SERVE',
        explanation: 'On a doubles serve, the shuttle must land before the inner back line (12.64 m). Landing in the yellow strip is a FAULT.',
        captions: [
          [0.0, 'Doubles flick serve pushes too deep past the inner back line...'],
          [0.84, 'FREEZE: Lands inside the 0.76 m back strip — FAULT on a doubles serve!'],
        ],
        highlightBackStrip: 'fault',
        path: [
          { t: 0.0, p: [4.3, 4.2, 0.98] },
          { t: 0.45, p: [3.2, 8.4, 3.35] },
          { t: 0.84, p: [1.9, 13.02, 0.02] },
          { t: 1.0, p: [1.9, 13.02, 0.02] },
        ],
        highlight: [1.9, 13.02, 0.03],
      },
    },
  },
  {
    id: 'even-odd',
    category: 'Serving',
    title: 'Even / Odd Diagonal Serve',
    defaultCam: 'overhead',
    duration: 4.0,
    freezeAt: 0.8,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'LEGAL DIAGONAL (0–0)',
        explanation: 'With an even score (0, 2, 4…), serve diagonally from your Right court to your opponent’s Right court.',
        captions: [
          [0.0, 'Score 0–0 (even): Server stands inside the Right service court.'],
          [0.8, 'FREEZE: Shuttle lands diagonally in opponent’s Right court — LEGAL.'],
        ],
        highlightDiagonal: 'legal',
        path: [
          { t: 0.0, p: [4.4, 4.3, 0.96] },
          { t: 0.42, p: [3.05, 6.7, 2.0] },
          { t: 0.8, p: [1.75, 9.9, 0.02] },
          { t: 1.0, p: [1.75, 9.9, 0.02] },
        ],
        highlight: [1.75, 9.9, 0.03],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'WRONG COURT FAULT',
        explanation: 'Serving straight ahead into the opponent’s Left court when your score is even is a service fault.',
        captions: [
          [0.0, 'Score 0–0 (even), yet the serve goes straight ahead...'],
          [0.8, 'FREEZE: Wrong service box — FAULT!'],
        ],
        highlightDiagonal: 'fault',
        path: [
          { t: 0.0, p: [4.4, 4.3, 0.96] },
          { t: 0.42, p: [4.4, 6.7, 2.0] },
          { t: 0.8, p: [4.4, 9.9, 0.02] },
          { t: 1.0, p: [4.4, 9.9, 0.02] },
        ],
        highlight: [4.4, 9.9, 0.03],
      },
    },
  },
  {
    id: 'net-touch',
    category: 'Net & Faults',
    title: 'Net Touch vs. Follow-Through',
    defaultCam: 'net',
    duration: 4.0,
    freezeAt: 0.56,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'CLEAN FOLLOW-THROUGH',
        explanation: 'You may follow through slightly over the net ONLY after hitting the shuttle on your own side without touching the net.',
        captions: [
          [0.0, 'Player hits a tight net kill cleanly on their own side.'],
          [0.56, 'FREEZE: Racket clears the tape with zero net contact — LEGAL!'],
        ],
        racketNet: { pos: [3.05, 6.42, 1.56], touch: false },
        path: [
          { t: 0.0, p: [3.05, 5.9, 1.45] },
          { t: 0.35, p: [3.05, 6.45, 1.62] },
          { t: 0.56, p: [3.05, 6.95, 1.6] },
          { t: 1.0, p: [3.05, 8.8, 0.02] },
        ],
        highlight: [3.05, 6.52, 1.56],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'NET TOUCH FAULT',
        explanation: 'Touching the net or its posts with your racket, body, or clothing while the shuttle is in play is a fault.',
        captions: [
          [0.0, 'Player reaches aggressively right against the top tape...'],
          [0.56, 'FREEZE: Racket contacts the net while shuttle is in play — FAULT!'],
        ],
        racketNet: { pos: [3.05, 6.7, 1.46], touch: true },
        path: [
          { t: 0.0, p: [3.05, 5.9, 1.4] },
          { t: 0.35, p: [3.05, 6.62, 1.56] },
          { t: 0.56, p: [3.05, 6.9, 1.52] },
          { t: 1.0, p: [3.05, 8.6, 0.02] },
        ],
        highlight: [3.05, 6.7, 1.46],
      },
    },
  },
  {
    id: 'net-cord',
    category: 'Lets & Net',
    title: 'Net Cord Drop vs. Stuck in Net',
    defaultCam: 'net',
    duration: 4.0,
    freezeAt: 0.54,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'NET CORD — PLAY ON',
        explanation: 'If a serve or rally shot clips the top net tape and drops into the correct court, play continues!',
        captions: [
          [0.0, 'Shuttle approaches the top golden tape...'],
          [0.54, 'FREEZE: Clips the cord and tumbles over — LEGAL, play on!'],
        ],
        path: [
          { t: 0.0, p: [3.05, 4.3, 0.96] },
          { t: 0.5, p: [3.05, 6.7, 1.53] },
          { t: 0.65, p: [3.05, 7.15, 1.28] },
          { t: 1.0, p: [3.05, 7.55, 0.02] },
        ],
        highlight: [3.05, 6.7, 1.53],
      },
      fault: {
        verdict: 'LET',
        stamp: 'STUCK IN NET — LET (RALLY)',
        explanation: 'During a rally, a shuttle caught on or in the net is a LET (replay). On a serve, the same thing is a FAULT.',
        captions: [
          [0.0, 'During a rally, the shuttle heads into the net cord...'],
          [0.54, 'FREEZE: Caught on top of the net — LET, replay the point!'],
        ],
        path: [
          { t: 0.0, p: [3.05, 4.3, 0.96] },
          { t: 0.5, p: [3.05, 6.68, 1.52] },
          { t: 1.0, p: [3.05, 6.68, 1.51] },
        ],
        highlight: [3.05, 6.68, 1.52],
      },
    },
  },
  {
    id: 'double-hit',
    category: 'Contact Faults',
    title: 'Single Stroke vs. Double Hit',
    defaultCam: 'umpire',
    duration: 4.0,
    freezeAt: 0.5,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'ONE STROKE (FRAME+STRINGS OK)',
        explanation: 'Hitting the frame and strings accidentally in ONE continuous stroke is legal.',
        captions: [
          [0.0, 'Shuttle drops sharply toward the defender...'],
          [0.5, 'FREEZE: One clean continuous stroke returns it over the net — LEGAL!'],
        ],
        path: [
          { t: 0.0, p: [3.0, 9.6, 1.9] },
          { t: 0.42, p: [3.0, 4.8, 1.15] },
          { t: 0.72, p: [3.0, 6.7, 2.25] },
          { t: 1.0, p: [3.0, 10.2, 0.02] },
        ],
        highlight: [3.0, 4.8, 1.15],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'TWO SEPARATE STROKES',
        explanation: 'Two separate strokes before crossing the net (or both partners hitting successively) is a fault.',
        captions: [
          [0.0, 'First hit pops the shuttle up on the same side...'],
          [0.5, 'FREEZE: Second separate stroke before crossing the net — FAULT!'],
        ],
        path: [
          { t: 0.0, p: [3.0, 9.6, 1.9] },
          { t: 0.34, p: [3.0, 4.8, 1.1] },
          { t: 0.5, p: [3.0, 4.35, 1.48] },
          { t: 0.78, p: [3.0, 6.7, 2.1] },
          { t: 1.0, p: [3.0, 9.4, 0.02] },
        ],
        highlight: [3.0, 4.35, 1.48],
      },
    },
  },
  {
    id: 'foot-fault',
    category: 'Serving',
    title: 'Foot Fault on Serve',
    defaultCam: 'umpire',
    duration: 4.0,
    freezeAt: 0.3,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'FEET INSIDE & STILL',
        explanation: 'Both feet must stay stationary in contact with the court, inside the service box, without touching any line.',
        captions: [
          [0.0, 'Server keeps both feet flat behind the short service line.'],
          [0.3, 'FREEZE: Both feet clear of every white boundary line — LEGAL!'],
        ],
        path: [
          { t: 0.0, p: [4.2, 4.35, 0.94] },
          { t: 0.3, p: [4.2, 4.35, 0.94] },
          { t: 0.6, p: [3.05, 6.7, 1.88] },
          { t: 1.0, p: [1.9, 9.7, 0.02] },
        ],
        highlight: [4.2, 4.72, 0.04],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'FOOT FAULT — ON LINE',
        explanation: 'Touching the short service line or centre line before the shuttle is struck is a foot fault.',
        captions: [
          [0.0, 'Server steps forward onto the short service line before contact...'],
          [0.3, 'FREEZE: Front foot touches the line at contact — FOOT FAULT!'],
        ],
        path: [
          { t: 0.0, p: [4.2, 4.72, 0.94] },
          { t: 0.3, p: [4.2, 4.72, 0.94] },
          { t: 0.6, p: [3.05, 6.7, 1.88] },
          { t: 1.0, p: [1.9, 9.7, 0.02] },
        ],
        highlight: [4.2, 4.72, 0.04],
      },
    },
  },
  {
    id: 'ceiling-hit',
    category: 'Faults',
    title: 'Shuttle Hits Ceiling / Obstacle',
    defaultCam: 'broadcast',
    duration: 4.0,
    freezeAt: 0.48,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'CLEAR OF CEILING',
        explanation: 'A high defensive clear that stays below the roof/ceiling and lands inside the court is legal.',
        captions: [
          [0.0, 'Defender plays a tall lift toward the back court...'],
          [0.48, 'FREEZE: Shuttle clears the roof cleanly — LEGAL!'],
        ],
        path: [
          { t: 0.0, p: [3.1, 4.0, 1.1] },
          { t: 0.48, p: [3.1, 7.2, 3.6] },
          { t: 1.0, p: [3.1, 11.8, 0.02] },
        ],
        highlight: [3.1, 7.2, 3.6],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'CEILING CONTACT FAULT',
        explanation: 'If the shuttle touches the ceiling, rafters, lights, or side walls in play, it is an immediate fault.',
        captions: [
          [0.0, 'Lift launches too high toward the hall roof...'],
          [0.48, 'FREEZE: Touches the ceiling obstacle — FAULT immediately!'],
        ],
        path: [
          { t: 0.0, p: [3.1, 4.0, 1.1] },
          { t: 0.48, p: [3.1, 6.8, 4.2] },
          { t: 1.0, p: [3.1, 7.4, 0.02] },
        ],
        highlight: [3.1, 6.8, 4.2],
      },
    },
  },
  {
    id: 'carry-sling',
    category: 'Faults',
    title: 'Carry / Sling vs. Clean Hit',
    defaultCam: 'umpire',
    duration: 4.0,
    freezeAt: 0.45,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'CLEAN REBOUND',
        explanation: 'A crisp, instantaneous rebound off the strings (or frame + strings in one stroke) is legal.',
        captions: [
          [0.0, 'Shuttle drops sharply onto the strings...'],
          [0.45, 'FREEZE: Instant crisp release off the racket — LEGAL!'],
        ],
        path: [
          { t: 0.0, p: [3.0, 9.2, 1.8] },
          { t: 0.45, p: [3.0, 4.6, 1.0] },
          { t: 1.0, p: [3.0, 9.8, 0.02] },
        ],
        highlight: [3.0, 4.6, 1.0],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'CARRY / SLING FAULT',
        explanation: 'Catching and holding the shuttle on the racket strings before throwing/slinging it across is a fault.',
        captions: [
          [0.0, 'Shuttle lands on the racket face...'],
          [0.45, 'FREEZE: Held & dragged across the strings — CARRY FAULT!'],
        ],
        path: [
          { t: 0.0, p: [3.0, 9.2, 1.8] },
          { t: 0.35, p: [3.0, 4.5, 0.95] },
          { t: 0.56, p: [3.0, 5.1, 1.48] },
          { t: 1.0, p: [3.0, 8.8, 0.02] },
        ],
        highlight: [3.0, 4.85, 1.25],
      },
    },
  },
  {
    id: 'reach-over',
    category: 'Net & Faults',
    title: 'Reaching Over Net Early',
    defaultCam: 'net',
    duration: 4.0,
    freezeAt: 0.45,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'HIT ON YOUR SIDE',
        explanation: 'You must wait until the shuttle crosses the vertical plane of the net before striking it.',
        captions: [
          [0.0, 'Shuttle clears the top tape into your court...'],
          [0.45, 'FREEZE: Contact made on YOUR side (y = 6.52 m) — LEGAL!'],
        ],
        racketNet: { pos: [3.05, 6.52, 1.62], touch: false },
        path: [
          { t: 0.0, p: [3.05, 8.8, 1.1] },
          { t: 0.45, p: [3.05, 6.52, 1.62] },
          { t: 1.0, p: [3.05, 9.6, 0.02] },
        ],
        highlight: [3.05, 6.52, 1.62],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'INVASION — HIT EARLY',
        explanation: 'Striking the shuttle on the opponent’s side of the net before it crosses is an invasion fault.',
        captions: [
          [0.0, 'Shuttle is still on the opponent’s side of the net...'],
          [0.45, 'FREEZE: Struck at y = 7.05 m BEFORE crossing — FAULT!'],
        ],
        racketNet: { pos: [3.05, 7.05, 1.62], touch: true },
        path: [
          { t: 0.0, p: [3.05, 8.8, 1.1] },
          { t: 0.45, p: [3.05, 7.05, 1.62] },
          { t: 1.0, p: [3.05, 9.6, 0.02] },
        ],
        highlight: [3.05, 7.05, 1.62],
      },
    },
  },
  {
    id: 'wrong-receiver',
    category: 'Serving',
    title: 'Wrong Doubles Receiver',
    defaultCam: 'overhead',
    duration: 4.0,
    freezeAt: 0.72,
    variants: {
      legal: {
        verdict: 'LEGAL',
        stamp: 'INTENDED RECEIVER',
        explanation: 'Only the diagonally opposite receiver may return the serve in doubles.',
        captions: [
          [0.0, 'Score 0–0: serve heads diagonally to receiver’s Right court.'],
          [0.72, 'FREEZE: Intended receiver returns the serve — LEGAL!'],
        ],
        highlightDiagonal: 'legal',
        path: [
          { t: 0.0, p: [4.4, 4.3, 0.96] },
          { t: 0.72, p: [1.75, 9.6, 0.8] },
          { t: 1.0, p: [2.8, 5.2, 0.02] },
        ],
        highlight: [1.75, 9.6, 0.8],
      },
      fault: {
        verdict: 'FAULT',
        stamp: 'PARTNER HIT SERVE',
        explanation: 'If the receiver’s partner touches or returns the serve, the serving side immediately wins the point.',
        captions: [
          [0.0, 'Serve travels diagonally into the Right service court...'],
          [0.72, 'FREEZE: Wrong partner steps in and strikes the serve — FAULT!'],
        ],
        highlightDiagonal: 'fault',
        path: [
          { t: 0.0, p: [4.4, 4.3, 0.96] },
          { t: 0.72, p: [3.3, 9.2, 0.9] },
          { t: 1.0, p: [3.1, 7.6, 0.02] },
        ],
        highlight: [3.3, 9.2, 0.9],
      },
    },
  },
];

function samplePath(path, p) {
  if (!path || path.length === 0) return [3.05, 6.7, 1.0];
  if (p <= path[0].t) return path[0].p;
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    if (p <= b.t) {
      const local = (p - a.t) / Math.max(1e-5, b.t - a.t);
      // Natural arc feel
      const ease = 1 - Math.pow(1 - local, 1.15);
      return [
        a.p[0] + (b.p[0] - a.p[0]) * ease,
        a.p[1] + (b.p[1] - a.p[1]) * ease,
        a.p[2] + (b.p[2] - a.p[2]) * ease,
      ];
    }
  }
  return path[path.length - 1].p;
}

function getCaption(captions, p) {
  let out = captions[0]?.[1] || '';
  for (const [at, line] of captions) {
    if (p >= at) out = line;
  }
  return out;
}

export function render3DScene(canvas, clip, variantKey, progress, cam, opts = {}) {
  const { hideVerdict = false } = opts;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 640;
  const cssH = canvas.clientHeight || 340;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const v = clip.variants[variantKey] || clip.variants.legal;
  const p = Math.max(0, Math.min(1, progress));

  // Studio arena background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, cssH);
  bgGrad.addColorStop(0, '#0f201a');
  bgGrad.addColorStop(0.58, '#173329');
  bgGrad.addColorStop(1, '#0b1813');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, cssW, cssH);

  // Build 3D camera basis
  const dist = 16.2 / (cam.zoom || 1);
  const tx = cam.target[0];
  const ty = cam.target[1];
  const tz = cam.target[2];
  const cx = tx + dist * Math.cos(cam.pitch) * Math.sin(cam.yaw);
  const cy = ty - dist * Math.cos(cam.pitch) * Math.cos(cam.yaw);
  const cz = tz + dist * Math.sin(cam.pitch);

  const fwd = normalize([tx - cx, ty - cy, tz - cz]);
  const worldUp = [0, 0, 1];
  const right = normalize(cross(fwd, worldUp));
  const up = cross(right, fwd);
  const focal = Math.min(cssW, cssH) * 1.15;

  function project([x, y, z]) {
    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const rz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    if (rz < 0.2) return null;
    const rx = dx * right[0] + dy * right[1] + dz * right[2];
    const ry = dx * up[0] + dy * up[1] + dz * up[2];
    return {
      x: cssW * 0.5 + (rx / rz) * focal,
      y: cssH * 0.52 - (ry / rz) * focal,
      depth: rz,
      scale: focal / rz,
    };
  }

  function poly3D(pts, fill, stroke = null, lw = 1) {
    const proj = pts.map(project);
    if (proj.some((q) => !q)) return;
    ctx.beginPath();
    proj.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }

  function line3D(a, b, stroke, lw = 2, dash = []) {
    const pa = project(a);
    const pb = project(b);
    if (!pa || !pb) return;
    ctx.save();
    ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.restore();
  }

  // Outer court apron
  poly3D(
    [[-1.2, -1.2, 0], [W + 1.2, -1.2, 0], [W + 1.2, L + 1.2, 0], [-1.2, L + 1.2, 0]],
    '#143a2e'
  );
  // Playing mat
  poly3D([[0, 0, 0], [W, 0, 0], [W, L, 0], [0, L, 0]], '#1f7a59', 'rgba(255,255,255,0.2)', 1);

  // Subtle zone highlights
  if (v.highlightBackStrip) {
    const col = v.highlightBackStrip === 'fault' ? 'rgba(239,68,68,0.42)' : 'rgba(52,211,153,0.34)';
    poly3D([[0, L - DBL_BACK, 0.005], [W, L - DBL_BACK, 0.005], [W, L, 0.005], [0, L, 0.005]], col);
  }
  if (v.highlightDiagonal === 'legal') {
    poly3D([[W / 2, 0, 0.005], [W, 0, 0.005], [W, NET_Y - SHORT_SRV, 0.005], [W / 2, NET_Y - SHORT_SRV, 0.005]], 'rgba(52,211,153,0.28)');
    poly3D([[0, NET_Y + SHORT_SRV, 0.005], [W / 2, NET_Y + SHORT_SRV, 0.005], [W / 2, L, 0.005], [0, L, 0.005]], 'rgba(52,211,153,0.28)');
  } else if (v.highlightDiagonal === 'fault') {
    poly3D([[W / 2, NET_Y + SHORT_SRV, 0.005], [W, NET_Y + SHORT_SRV, 0.005], [W, L, 0.005], [W / 2, L, 0.005]], 'rgba(239,68,68,0.36)');
  }

  // Painted white BWF court lines
  const wLine = '#f4f8f6';
  line3D([0, 0, 0], [W, 0, 0], wLine, 2.2);
  line3D([0, L, 0], [W, L, 0], wLine, 2.2);
  line3D([0, 0, 0], [0, L, 0], wLine, 2.2);
  line3D([W, 0, 0], [W, L, 0], wLine, 2.2);
  // Singles sidelines
  line3D([SINGLES_INSET, 0, 0], [SINGLES_INSET, L, 0], wLine, 1.8);
  line3D([W - SINGLES_INSET, 0, 0], [W - SINGLES_INSET, L, 0], wLine, 1.8);
  // Doubles long service lines
  line3D([0, DBL_BACK, 0], [W, DBL_BACK, 0], wLine, 1.6);
  line3D([0, L - DBL_BACK, 0], [W, L - DBL_BACK, 0], wLine, 1.6);
  // Short service lines
  line3D([0, NET_Y - SHORT_SRV, 0], [W, NET_Y - SHORT_SRV, 0], wLine, 2);
  line3D([0, NET_Y + SHORT_SRV, 0], [W, NET_Y + SHORT_SRV, 0], wLine, 2);
  // Center lines
  line3D([W / 2, 0, 0], [W / 2, NET_Y - SHORT_SRV, 0], wLine, 1.8);
  line3D([W / 2, NET_Y + SHORT_SRV, 0], [W / 2, L, 0], wLine, 1.8);

  // 1.15m glass serve-height plane
  if (v.show115) {
    const col = v.verdict === 'FAULT' ? 'rgba(248,113,113,0.16)' : 'rgba(52,211,153,0.16)';
    const edge = v.verdict === 'FAULT' ? '#f87171' : '#34d399';
    poly3D(
      [[0.4, 2.8, 1.15], [W - 0.4, 2.8, 1.15], [W - 0.4, NET_Y - 0.4, 1.15], [0.4, NET_Y - 0.4, 1.15]],
      col,
      edge,
      1.6
    );
    const lblPt = project([1.0, 4.4, 1.22]);
    if (lblPt) {
      ctx.fillStyle = edge;
      ctx.font = 'bold 11px -apple-system, sans-serif';
      ctx.fillText('1.15 m Max Serve Height', lblPt.x, lblPt.y);
    }
  }

  // 3D Net posts & mesh
  const netSteps = 10;
  poly3D(
    [
      [0, NET_Y, 0.78],
      [W, NET_Y, 0.78],
      [W, NET_Y, NET_POST_H],
      [W / 2, NET_Y, NET_MID_H],
      [0, NET_Y, NET_POST_H],
    ],
    'rgba(255,255,255,0.14)'
  );
  for (let i = 0; i <= netSteps; i += 1) {
    const x = (W * i) / netSteps;
    const hTop = NET_POST_H - (NET_POST_H - NET_MID_H) * Math.sin((Math.PI * i) / netSteps);
    line3D([x, NET_Y, 0.78], [x, NET_Y, hTop], 'rgba(255,255,255,0.22)', 1);
  }
  line3D([0, NET_Y, 0], [0, NET_Y, NET_POST_H], '#e2e8f0', 4);
  line3D([W, NET_Y, 0], [W, NET_Y, NET_POST_H], '#e2e8f0', 4);
  // Golden top net tape
  line3D([0, NET_Y, NET_POST_H], [W / 2, NET_Y, NET_MID_H], '#facc15', 3.5);
  line3D([W / 2, NET_Y, NET_MID_H], [W, NET_Y, NET_POST_H], '#facc15', 3.5);

  // Optional 3D racket near the net
  if (v.racketNet) {
    const [rx, ry, rz] = v.racketNet.pos;
    const rp = project([rx, ry, rz]);
    const handle = project([rx, ry - 0.55, rz - 0.45]);
    if (rp && handle) {
      ctx.strokeStyle = v.racketNet.touch && p >= clip.freezeAt - 0.08 ? '#ef4444' : '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handle.x, handle.y);
      ctx.lineTo(rp.x, rp.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, 10, 15, 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Trajectory ribbon preview + progressive trail
  const samples = 36;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= samples; i += 1) {
    const pt = project(samplePath(v.path, i / samples));
    if (!pt) continue;
    if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Active trail
  ctx.beginPath();
  started = false;
  const maxStep = Math.max(1, Math.round(samples * p));
  for (let i = 0; i <= maxStep; i += 1) {
    const pt = project(samplePath(v.path, i / samples));
    if (!pt) continue;
    if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = !hideVerdict && v.verdict === 'FAULT' ? '#fca5a5' : '#6ee7b7';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Floor shadow directly below shuttle
  const sPos = samplePath(v.path, p);
  const shProj = project([sPos[0], sPos[1], 0.01]);
  if (shProj) {
    const rad = Math.max(3, 10 - sPos[2] * 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(shProj.x, shProj.y, rad, rad * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3D shuttlecock cork + skirt
  const sp = project(sPos);
  if (sp) {
    const size = Math.max(5.5, Math.min(13, sp.scale * 0.22));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y);
    ctx.lineTo(sp.x - size * 1.2, sp.y - size * 0.9);
    ctx.lineTo(sp.x - size * 0.35, sp.y - size * 1.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e5c690';
    ctx.strokeStyle = '#7c5320';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, size * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Freeze-frame highlight ring + stamp
  const showStamp = !hideVerdict && Math.abs(p - clip.freezeAt) < 0.2;
  if (showStamp && v.highlight) {
    const hp = project(v.highlight);
    const col = v.verdict === 'LEGAL' ? '#34d399' : v.verdict === 'LET' ? '#f59e0b' : '#f87171';
    if (hp) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    const bw = 250;
    const bh = 32;
    ctx.fillStyle = col;
    roundRect(ctx, (cssW - bw) / 2, 16, bw, bh, 999);
    ctx.fill();
    ctx.fillStyle = '#0c1f17';
    ctx.font = '800 12.5px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(v.stamp, cssW / 2, 32);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  return {
    caption: hideVerdict ? 'Drag to orbit 3D view — is this LEGAL, FAULT, or LET?' : getCaption(v.captions, p),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v) {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
}
