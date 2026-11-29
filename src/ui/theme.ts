export type Theme = "system" | "light" | "dark";

const KEY = "theme";

export function loadTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    if (t === "light" || t === "dark") return t;
  } catch {}
  return "system";
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === "system") delete root.dataset.theme;
  else root.dataset.theme = t;
  try {
    if (t === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {}
}

export const nextTheme = (t: Theme): Theme => (t === "system" ? "light" : t === "light" ? "dark" : "system");

export const TEXT_SIZES = [100, 115, 130, 150];
const TEXT_KEY = "textSize";

export function loadTextSize() {
  try {
    const n = Number(localStorage.getItem(TEXT_KEY));
    if (TEXT_SIZES.includes(n)) return n;
  } catch {}
  return 100;
}

// Zoom scales the whole layout, so the many fixed pixel sizes grow together.
export function applyTextSize(n: number) {
  const root = document.documentElement.style;
  root.zoom = n === 100 ? "" : String(n / 100);
  // Screen-height units get zoomed too, so pop-ups divide by this to stay on screen.
  root.setProperty("--zoom", String(n / 100));
  try {
    if (n === 100) localStorage.removeItem(TEXT_KEY);
    else localStorage.setItem(TEXT_KEY, String(n));
  } catch {}
}

export const nextTextSize = (n: number) => TEXT_SIZES[(TEXT_SIZES.indexOf(n) + 1) % TEXT_SIZES.length]!;
