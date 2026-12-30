// babies.js: the sneaky babies themselves. Everything is drawn with code, so there are no picture files.
// Want a new baby? Copy a line in BABIES and change the colors.
import { INK, BL, C, PI2, V, R, E, SVG, ell, line, curve, heart, shade, dots, within, headPath } from './cozy.js';

export const BABIES = {
  leader:   { skin: '#ffe0c6', hair: '#c9793f', suit: '#ec7180', curl: 1 },
  follower: { skin: '#f0c49c', hair: '#5a3a30', suit: '#5b9fd6', curl: 2 },
  stuck:    { skin: '#ffe0c6', hair: '#e8b84e', suit: '#fbd97c', curl: 1, bow: '#f6a9ba' },
  midnight: { skin: '#c08a63', hair: '#3f2a26', suit: '#8fd0b4', curl: 3 },
};

// A baby's whole head. w = half width. look = -1..1 turns the face.
function babyHead(c, x, y, w, o, mood = 'happy', look = 0) {
  const h = w * .86, k = w / 34, fx = x + look * w * .24, t = performance.now() / 1000;
  for (const s of [-1, 1]) if (look * s < .5) V(c, E(x + s * w * .96, y + h * .2, 6 * k, 7 * k), o.skin, 4.6 * k);
  const hp = headPath(x, y, w, h);
  V(c, hp, o.skin, 5.4 * k, { matte: 1, sh: .8, pat: c => {   // soft hair cap
    c.fillStyle = o.hair; c.beginPath(); c.ellipse(x - look * w * .3, y - h * .98, w * .98, h * .56, 0, 0, PI2); c.fill();
  } });
  // curls on top
  if (o.curl === 1) curve(c, `M${x - 2 * k} ${y - h}C${x - 12 * k} ${y - h - 16 * k} ${x + 12 * k} ${y - h - 20 * k} ${x + 9 * k} ${y - h - 8 * k}C${x + 7 * k} ${y - h - 3 * k} ${x + 1 * k} ${y - h - 7 * k} ${x + 4 * k} ${y - h - 11 * k}`, 6.4 * k, shade(o.hair));
  if (o.curl === 2) for (const d of [-9, 0, 9]) curve(c, `M${x + d * .5 * k} ${y - h + 2}Q${x + d * k} ${y - h - 8 * k} ${x + d * 1.5 * k} ${y - h - 11 * k}`, 6 * k, o.hair);
  if (o.curl === 3) for (const [a, b] of [[-20, 7], [-10, 0], [1, -3], [12, 0], [22, 7]]) V(c, E(x + a * k, y - h + b * k, 8 * k, 7.4 * k), o.hair, 4 * k);
  if (o.bow) { const bx = x + 12 * k, by = y - h - 1 * k; for (const s of [-1, 1]) V(c, E(bx + s * 7 * k, by, 7 * k, 5 * k, s * .3), o.bow, 4 * k); V(c, E(bx, by, 3 * k, 3 * k), C.coral, 3 * k); }
  // rosy cheeks, big shiny eyes, a button nose
  const ey = y + h * .14, ex = w * .42;
  c.save(); c.clip(hp); for (const s of [-1, 1]) ell(c, fx + s * w * .66, y + h * .5, 6.6 * k, 5.2 * k, BL, 0); c.restore();
  const blink = (t + x * .01) % 4.2 < .13;
  for (const s of [-1, 1]) {
    const px = fx + s * ex;
    if (mood === 'sleep' || blink) curve(c, `M${px - 5 * k} ${ey}Q${px} ${ey + 5 * k} ${px + 5 * k} ${ey}`, 4 * k);
    else { ell(c, px, ey, 4.7 * k, 5.8 * k, '#35161c', 0); ell(c, px + 1.5 * k, ey - 2 * k, 1.9 * k, 1.9 * k, '#fff', 0); ell(c, px - 1.4 * k, ey + 2.2 * k, k, k, '#fff', 0); }
  }
  ell(c, fx, y + h * .33, 2.6 * k, 2 * k, shade(o.skin, 1.3), 0);
  const my = y + h * .52;
  if (mood === 'sad') curve(c, `M${fx - 5 * k} ${my + 4 * k}Q${fx} ${my - 1 * k} ${fx + 5 * k} ${my + 4 * k}`, 3.4 * k);
  else if (mood === 'sleep') ell(c, fx, my + k, 2.6 * k, 2.2 * k, '#d9556a', 2 * k);
  else { V(c, SVG(`M${fx - 7 * k} ${my - k}Q${fx} ${my + 1.4 * k} ${fx + 7 * k} ${my - k}Q${fx + 5 * k} ${my + 8 * k} ${fx} ${my + 8 * k}Q${fx - 5 * k} ${my + 8 * k} ${fx - 7 * k} ${my - k}Z`, 5), '#d9556a', 3 * k); c.fillStyle = '#fff'; c.fillRect(fx - 1.8 * k, my + .6 * k, 3.6 * k, 2.4 * k); }   // one tiny tooth
}
const suitDots = (x, y, w, h) => within(x, y, w, h, dots('rgba(255,255,255,.7)', 11, 1.7));

// facing you, sitting on the floor. Origin at the floor.
export function babySit(c, x, y, s, o, mood = 'happy') {
  c.save(); c.translate(x, y); c.scale(s, s);
  ell(c, 0, 1, 36, 6, 'rgba(110,60,90,.2)', 0);
  V(c, SVG('M-18 -40C-30 -28 -32 0 -20 0L20 0C32 0 30 -28 18 -40Z', 40), o.suit, 5, { pat: suitDots(-34, -42, 68, 44) });
  V(c, SVG('M-25 -12Q0 -5 25 -12Q28 0 18 0L-18 0Q-28 0 -25 -12Z', 12), C.white, 4.4);   // diaper
  for (const m of [-1, 1]) { V(c, E(m * 19, -5, 12, 7.5, m * .15), o.skin, 4.4, { matte: 1 }); V(c, E(m * 26, -7, 7, 8), o.skin, 4.2, { matte: 1 }); ell(c, m * 26, -6, 3, 3.4, BL, 0); V(c, E(m * 22, -27, 6, 9, m * -.5), o.suit, 4.2); V(c, E(m * 25, -19, 5, 5), o.skin, 4, { matte: 1 }); }
  heart(c, 0, -25, 6, '#fff', 0);
  babyHead(c, 0, -60, 34, o, mood); c.restore();
}

// from the side. pose: 'stand' (on hands and knees), 'walk' (crawling), 'crouch' (flat on the tummy), 'jump'
export function babyCrawl(c, x, y, s, o, dir = 1, pose = 'stand', ph = 0) {
  c.save(); c.translate(x, y); c.scale(s * dir, s);
  const low = pose === 'crouch', jump = pose === 'jump', walk = pose === 'walk', t = performance.now() / 1000;
  if (!jump) ell(c, -2, 1, 38, 5, 'rgba(110,60,90,.22)', 0);
  if (jump) { c.translate(0, -6); c.rotate(-.22); }
  const k = walk ? Math.sin(ph) : 0, bob = walk ? Math.abs(k) * 2 : Math.sin(t * 2.4) * .5;
  const by = (low ? -13 : -27) - bob, L = -by;
  const limb = (pts, w, col) => { const p = new Path2D(); pts.forEach(([a, b], i) => i ? p.lineTo(a, b) : p.moveTo(a, b)); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = w + 6; c.stroke(p); c.strokeStyle = col; c.lineWidth = w; c.stroke(p); };
  const leg = (q, far) => { const col = far ? shade(o.skin) : o.skin;
    if (low) limb([[-24, by + 3], [-40, -7 + q * 2]], 9, col);
    else if (jump) limb([[-22, by + 6], [-36, by + 18], [-50, by + 12]], 9, col);
    else limb([[-20, by + 8], [-10 + q * 8, -6], [-32 + q * 8, -6]], 10, col); };
  const arm = (q, far) => { const col = far ? shade(o.skin) : o.skin, sl = far ? shade(o.suit) : o.suit;
    if (low) { limb([[14, by + 3], [34 + q * 5, -6]], 8, col); limb([[12, by + 2], [22 + q * 3, by + 5]], 10, sl); }
    else if (jump) { limb([[14, by + 2], [38, by - 4]], 8, col); limb([[12, by + 2], [26, by - 1]], 10, sl); }
    else { limb([[13, by + 4], [15 + q * 10, -6]], 8, col); limb([[12, by + 2], [14 + q * 5, by + 13]], 10, sl); } };
  leg(-k, 1); arm(k, 1);
  const wig = walk || low ? Math.sin(ph) * 1.5 : 0;
  V(c, SVG(`M-34 ${by + 2}C-34 ${by - 17} -12 ${by - 15} 4 ${by - 12}C20 ${by - 12} 26 ${by - 4} 24 ${by + 4}C22 ${by + 13} 6 ${by + 12} -6 ${by + 12}C-22 ${by + 14} -34 ${by + 12} -34 ${by + 2}Z`, 26), o.suit, 5, { pat: suitDots(-38, by - 20, 70, 40) });
  V(c, E(-23, by + 1 + wig * .6, 16, low ? 12 : 15), C.white, 4.8);   // the famous diaper bottom
  ell(c, -13, by - 2 + wig * .6, 2.4, 2.4, C.butter, 2.4);
  leg(k); arm(-k);
  babyHead(c, 23, by - (low ? 12 : 21) - (walk ? Math.sin(ph * 2) : 0), low ? 22 : 24, o, 'happy', .7);
  c.restore();
}
// just the top of a head, peeking out of a basket
export function babyPeek(c, x, y, o) { c.save(); c.beginPath(); c.rect(x - 40, y - 60, 80, 68); c.clip(); babyHead(c, x, y - 4, 19, o, 'happy'); c.restore(); }
