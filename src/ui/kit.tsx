import type { ReactNode } from "react";

export function Dice({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`inline-block size-3 shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 2 21 7v10l-9 5-9-5V7z" />
      <path d="M12 8 7 16h10zM12 2v6M3 7l4 9M21 7l-4 9M3 17l4-1M21 17l-4-1M12 22l-5-6M12 22l5-6" />
    </svg>
  );
}

export function Card({ title, right, children, className = "" }: {
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

const variants = {
  ghost: "text-muted hover:bg-raised hover:text-fg",
  solid: "bg-raised text-fg border border-line hover:border-faint",
  accent: "bg-accent text-white hover:brightness-110",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
  ok: "bg-ok/15 text-ok hover:bg-ok/25",
};

export function Btn({ children, onClick, variant = "solid", disabled, className = "", title }: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof variants;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Pips({ total, used, onUse, onRestore, color = "bg-accent" }: {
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

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "accent" | "warn" }) {
  const tones = {
    muted: "bg-raised text-muted",
    accent: "bg-accent/15 text-accent",
    warn: "bg-warn/15 text-warn",
  };
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${tones[tone]}`}>{children}</span>;
}

export function Sheet({ open, onClose, title, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-2xl border border-line bg-panel p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 text-sm font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}
