import type { Campaign, SpellEffect } from "../model/types";

const COLORS = ["#ff4d00", "#ffb000", "#ffe14d", "#ff2a6d", "#4dd2ff", "#7cff6b", "#b388ff", "#ffffff"];
const MS = 5000;

// The one fire spell sound from before effects existed reads as an effect of its own.
const LEGACY = "legacy";

export function effectsOf(c?: Campaign): SpellEffect[] {
  if (!c) return [];
  if (c.effects) return c.effects;
  return c.soundAt ? [{ id: LEGACY, spells: ["Fire Bolt", "Fireball"], confetti: true, soundAt: c.soundAt }] : [];
}

export const soundPath = (c: Campaign, e: SpellEffect) =>
  `/api/campaigns/${encodeURIComponent(c.id)}/sound${e.id === LEGACY ? "" : `/${e.id}`}`;

export function playSound(url: string) {
  new Audio(url).play().catch(() => {});
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  angle: number;
  color: string;
  round: boolean;
}

// Wave after wave of confetti fills the screen for five seconds; the canvas ignores taps.
export function confetti() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "90" });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  const ratio = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  ctx.scale(ratio, ratio);

  let bits: Bit[] = [];
  const add = (x: number, y: number, angleDeg: number, spread: number, speed: number) => {
    const angle = (Math.PI / 180) * (angleDeg + (Math.random() - 0.5) * spread);
    const v = speed * (0.6 + Math.random() * 0.8);
    bits.push({
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: -Math.sin(angle) * v,
      size: 7 + Math.random() * 9,
      spin: (Math.random() - 0.5) * 0.5,
      angle: Math.random() * Math.PI,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      round: Math.random() < 0.3,
    });
  };
  // Cannons from both lower corners and the bottom middle, plus a shower from the top edge.
  const speed = Math.max(16, h / 38);
  const wave = () => {
    for (let i = 0; i < 160; i++) add(0, h, 62, 40, speed);
    for (let i = 0; i < 160; i++) add(w, h, 118, 40, speed);
    for (let i = 0; i < 50; i++) add(w / 2, h, 90, 50, speed * 1.1);
    for (let i = 0; i < 120; i++) add(Math.random() * w, -20, -90, 60, 3);
  };
  const waves = Array.from({ length: 9 }, (_, i) => i * 450);
  let fired = 0;

  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    while (fired < waves.length && t >= waves[fired]!) {
      wave();
      fired++;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t > MS - 1000 ? Math.max(0, (MS - t) / 1000) : 1;
    bits = bits.filter((b) => b.y < h + 40);
    for (const b of bits) {
      b.vy += 0.3;
      b.vx *= 0.985;
      b.x += b.vx + Math.sin(b.angle) * 0.6;
      b.y += b.vy;
      b.angle += b.spin;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      if (b.round) {
        ctx.beginPath();
        ctx.arc(0, 0, b.size / 3, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
    if (t < MS) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export function playEffect(c: Campaign, e: SpellEffect) {
  if (e.soundAt) playSound(`${soundPath(c, e)}?v=${e.soundAt}`);
  if (e.confetti) confetti();
}

// Plays every effect the campaign set up for this spell, confetti once at most.
export function onCast(c: Campaign | undefined, spellName: string) {
  if (!c) return;
  const name = spellName.trim().toLowerCase();
  const hits = effectsOf(c).filter((e) => e.spells.some((s) => s.toLowerCase() === name));
  for (const e of hits) if (e.soundAt) playSound(`${soundPath(c, e)}?v=${e.soundAt}`);
  if (hits.some((e) => e.confetti)) confetti();
}
