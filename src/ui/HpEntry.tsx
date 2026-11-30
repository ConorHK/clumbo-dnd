import { useState } from "react";
import { Btn } from "./kit";

export type HpKind = "damage" | "heal" | "temp";

const KINDS: { kind: HpKind; label: string; short: string; hint: string; variant: "danger" | "ok" | "solid" }[] = [
  { kind: "damage", label: "Damage", short: "Damage", hint: "Damage taken", variant: "danger" },
  { kind: "heal", label: "Heal", short: "Healing", hint: "Hit points healed", variant: "ok" },
  { kind: "temp", label: "Temp HP", short: "Temp HP", hint: "Temporary hit points", variant: "solid" },
];

// Damage and Heal open a number box in place; the buttons then become Confirm and Cancel.
export function HpEntry({ onApply, temp, wide }: { onApply: (kind: HpKind, n: number) => void; temp?: boolean; wide?: boolean }) {
  const [kind, setKind] = useState<HpKind | null>(null);
  const [value, setValue] = useState("");
  const n = Number(value);
  const close = () => {
    setKind(null);
    setValue("");
  };
  const confirm = () => {
    if (!kind || !(n > 0)) return;
    onApply(kind, n);
    close();
  };
  const kinds = KINDS.filter((k) => temp || k.kind !== "temp");
  const open = KINDS.find((k) => k.kind === kind);

  if (!open) {
    return (
      <div className={wide ? "grid grid-cols-3 gap-2" : "flex shrink-0 gap-2"}>
        {kinds.map((k) => (
          <Btn key={k.kind} variant={k.variant} onClick={() => setKind(k.kind)}>
            {k.label}
          </Btn>
        ))}
      </div>
    );
  }
  return (
    <div className={`flex gap-2 ${wide ? "" : "shrink-0"}`}>
      <input
        autoFocus
        inputMode="numeric"
        aria-label={open.hint}
        placeholder={open.short}
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirm();
          if (e.key === "Escape") close();
        }}
        className={`h-8 min-w-0 border border-line bg-bg px-2 text-[13px] tabular-nums outline-none focus:border-accent ${wide ? "flex-1" : "w-24"}`}
      />
      <Btn variant={open.variant} disabled={!(n > 0)} onClick={confirm}>
        Confirm
      </Btn>
      <Btn variant="ghost" onClick={close}>
        Cancel
      </Btn>
    </div>
  );
}
