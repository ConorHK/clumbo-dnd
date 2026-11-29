import { useState } from "react";
import { applyTextSize, applyTheme, loadTextSize, loadTheme, nextTextSize, nextTheme } from "./theme";

const themeLabel = { system: "Auto theme", light: "Light", dark: "Dark" };

export function ThemeButton() {
  const [theme, setTheme] = useState(loadTheme);
  return (
    <button
      type="button"
      title="Change theme"
      className="hover:text-fg"
      onClick={() => {
        const t = nextTheme(theme);
        applyTheme(t);
        setTheme(t);
      }}
    >
      {themeLabel[theme]}
    </button>
  );
}

export function TextSizeButton() {
  const [size, setSize] = useState(loadTextSize);
  return (
    <button
      type="button"
      title="Change text size"
      className="hover:text-fg"
      onClick={() => {
        const n = nextTextSize(size);
        applyTextSize(n);
        setSize(n);
      }}
    >
      Text {size}%
    </button>
  );
}
