import type { ReactNode } from "react";

export function Card({
  title,
  right,
  children,
  className = "",
  find,
  tour,
}: {
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  find?: string;
  tour?: string;
}) {
  return (
    <section data-find={find} data-tour={tour} className={`border border-line bg-panel ${className}`}>
      {title && (
        <header className="flex h-10 items-center justify-between gap-2 border-b border-line px-3">
          <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <div
      data-tour="page"
      className={`mx-auto flex ${narrow ? "max-w-2xl" : "max-w-5xl"} flex-col gap-4 px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]`}
    >
      {children}
    </div>
  );
}

export function HpBar({ hp, max }: { hp: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((hp / max) * 100))) : 0;
  const tone = pct > 50 ? "bg-ok" : pct > 25 ? "bg-warn" : "bg-danger";
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-raised">
      <div className={`h-full ${tone} transition-all duration-300`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export const fieldInput = "h-8 min-w-0 border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent";

export const chipBtn = "whitespace-nowrap border border-line bg-raised px-2 py-0.5 text-[12px] font-medium text-accent hover:border-faint";

const variants = {
  ghost: "text-muted hover:bg-raised hover:text-fg",
  solid: "bg-raised text-fg border border-line hover:border-faint",
  accent: "bg-accent text-on-accent hover:brightness-110",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
  ok: "bg-ok/15 text-ok hover:bg-ok/25",
};

export function Btn({
  children,
  onClick,
  variant = "solid",
  disabled,
  className = "",
  title,
  find,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof variants;
  disabled?: boolean;
  className?: string;
  title?: string;
  find?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      data-find={find}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 items-center justify-center gap-1.5 px-3 text-[13px] font-medium transition-colors active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Pips({
  total,
  used,
  onUse,
  onRestore,
  color = "bg-accent",
}: {
  total: number;
  used: number;
  onUse: () => void;
  onRestore: () => void;
  color?: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const available = i < total - used;
        return (
          <button
            key={i}
            type="button"
            aria-label={available ? "Use" : "Restore"}
            onClick={available ? onUse : onRestore}
            className={`size-5 rounded-full border transition-colors ${
              available ? `${color} border-transparent` : "border-faint bg-transparent hover:border-muted"
            }`}
          />
        );
      })}
    </div>
  );
}

const badgeTones = {
  muted: "bg-raised text-muted",
  accent: "bg-accent/15 text-accent",
  warn: "bg-warn/15 text-warn",
  ok: "bg-ok/15 text-ok",
  danger: "bg-danger/15 text-danger",
};

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: keyof typeof badgeTones }) {
  return <span className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold uppercase ${badgeTones[tone]}`}>{children}</span>;
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-accent" : "bg-raised ring-1 ring-line"}`}
    >
      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

export function Confirm({
  title,
  text,
  action,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={title}>
      <p className="text-[13px] text-muted">{text}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn
          variant="danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {action}
        </Btn>
      </div>
    </Sheet>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  wide,
  right,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  right?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div data-modal className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        className={`max-h-[calc(92dvh/var(--zoom,1))] w-full overflow-y-auto border border-line bg-panel px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${
          wide ? "max-w-2xl" : "max-w-md"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center gap-3 bg-panel px-4 pb-2 pt-4">
          <h3 className="min-w-0 flex-1 text-sm font-semibold">{title}</h3>
          {right}
        </div>
        {children}
      </div>
    </div>
  );
}

export function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden
      className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted ${className}`}
    >
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="M12.5 12.5 17 17" />
    </svg>
  );
}
