import { useState, type ReactNode } from "react";
import { TEXT_SIZES, applyTextSize, applyTheme, loadTextSize, loadTheme, type Theme } from "./theme";
import { setAppRolls, useAppRolls } from "./dicePref";
import { setTurnHelper, useTurnHelper } from "./turnPref";
import { Btn, Sheet, chipBtn } from "./kit";

function Choices<T extends string | number>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-line">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 border-l border-line px-2 py-1.5 text-[13px] first:border-l-0 ${
            value === o.value ? "bg-accent font-medium text-white" : "hover:bg-raised"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Setting({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-b border-line pb-4 last:border-b-0 last:pb-0">
      <h4 className="text-[13px] font-semibold">{title}</h4>
      <p className="text-[12px] text-muted">{hint}</p>
      {children}
    </section>
  );
}

function SettingsPanel({ onClose }: { onClose: () => void }) {
  const [theme, setTheme] = useState(loadTheme);
  const [size, setSize] = useState(loadTextSize);
  const appRolls = useAppRolls();
  const helper = useTurnHelper();
  return (
    <Sheet open onClose={onClose} title="Settings">
      <div className="flex flex-col gap-4">
        <Setting title="Dice" hint={appRolls ? "Tap a roll button and the app rolls for you, then shows the result." : "Roll your own dice. Roll buttons tell you which dice to roll and what to add."}>
          <Choices
            label="Dice"
            value={appRolls ? "app" : "own"}
            options={[
              { value: "own", label: "I roll my own dice" },
              { value: "app", label: "The app rolls" },
            ]}
            onChange={(v) => setAppRolls(v === "app")}
          />
        </Setting>
        <Setting title="Turn helper" hint="In an encounter, walk me through my options each turn. Off shows only the enemies.">
          <Choices
            label="Turn helper"
            value={helper ? "on" : "off"}
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
            onChange={(v) => setTurnHelper(v === "on")}
          />
        </Setting>
        <Setting title="Text size" hint="Make all text and buttons bigger.">
          <Choices
            label="Text size"
            value={size}
            options={TEXT_SIZES.map((n) => ({ value: n, label: `${n}%` }))}
            onChange={(n) => {
              applyTextSize(n);
              setSize(n);
            }}
          />
        </Setting>
        <Setting title="Theme" hint="Auto matches your device's light or dark mode.">
          <Choices<Theme>
            label="Theme"
            value={theme}
            options={[
              { value: "system", label: "Auto" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={(t) => {
              applyTheme(t);
              setTheme(t);
            }}
          />
        </Setting>
      </div>
      <div className="mt-4 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Sheet>
  );
}

// Chip style matches Edit and Level up on the sheet; the plain style sits in the home page bar.
export function SettingsButton({ chip }: { chip?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          chip
            ? `${chipBtn} inline-flex items-center gap-1`
            : "inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2 text-[12px] font-medium text-muted hover:border-faint hover:text-fg"
        }
      >
        <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <circle cx="10" cy="10" r="2.6" />
          <path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4M4.2 4.2l1.7 1.7M14.1 14.1l1.7 1.7M4.2 15.8l1.7-1.7M14.1 5.9l1.7-1.7" />
        </svg>
        Settings
      </button>
      {open && <SettingsPanel onClose={() => setOpen(false)} />}
    </>
  );
}
