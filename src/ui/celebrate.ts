import type { Campaign } from "../model/types";

const FIRE_SPELLS = /^(fire bolt|fireball)$/i;
const COLORS = ["#ff4d00", "#ff9500", "#ffd000", "#ff2a6d", "#ffffff", "#ffb347"];
const MS = 5000;

export const isFireSpell = (name: string) => FIRE_SPELLS.test(name.trim());

export const soundUrl = (c: Campaign) => `/api/campaigns/${encodeURIComponent(c.id)}/sound?v=${c.soundAt}`;

export function playSound(url: string) {
  const audio = new Audio(url);
  audio.play().catch(() => {});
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
}

// Confetti bursts from both lower corners and falls for five seconds; the canvas ignores taps.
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

  const bits: Bit[] = [];
  const burst = (fromX: number, dir: number) => {
    for (let i = 0; i < 90; i++) {
      const speed = 9 + Math.random() * 11;
      const angle = (Math.PI / 180) * (dir > 0 ? 50 + Math.random() * 30 : 100 + Math.random() * 30);
      bits.push({
        x: fromX,
        y: h,
        vx: Math.cos(angle) * speed,
        vy: -Math.sin(angle) * speed,
        size: 5 + Math.random() * 6,
        spin: (Math.random() - 0.5) * 0.4,
        angle: Math.random() * Math.PI,
        color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      });
    }
  };
  // Three waves keep confetti on screen for the full five seconds.
  const waves = [0, 1300, 2600];
  let fired = 0;

  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    while (fired < waves.length && t >= waves[fired]!) {
      burst(0, 1);
      burst(w, -1);
      fired++;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t > MS - 800 ? Math.max(0, (MS - t) / 800) : 1;
    for (const b of bits) {
      b.vy += 0.25;
      b.vx *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.angle += b.spin;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
    if (t < MS) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export function celebrate(campaign?: Campaign) {
  if (campaign?.soundAt) playSound(soundUrl(campaign));
  confetti();
}
