import { useState } from "react";
import { applyTextSize, applyTheme, loadTextSize, loadTheme, nextTextSize, nextTheme } from "./theme";
import { setAppRolls, useAppRolls } from "./dicePref";

const themeLabel = { system: "Auto theme", light: "Light", dark: "Dark" };

export function ThemeButton() {
  const [theme, setTheme] = useState(loadTheme);
  return (
    <button
      type="button"
      title="Change theme"
      className="whitespace-nowrap hover:text-fg"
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

export function DiceButton() {
  const appRolls = useAppRolls();
  return (
    <button type="button" title="Choose who rolls the dice" className="whitespace-nowrap hover:text-fg" onClick={() => setAppRolls(!appRolls)}>
      {appRolls ? "App rolls dice" : "You roll dice"}
    </button>
  );
}

export function TextSizeButton() {
  const [size, setSize] = useState(loadTextSize);
  return (
    <button
      type="button"
      title="Change text size"
      className="whitespace-nowrap hover:text-fg"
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
