import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface Toast {
  id: number;
  text: string;
  detail?: string;
  undo?: () => void;
}

type Show = (t: Omit<Toast, "id">) => void;

const Ctx = createContext<Show>(() => {});

export const useToast = () => useContext(Ctx);

let next = 0;

export function ToastHost({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);

  const show = useCallback<Show>((t) => {
    const id = ++next;
    setList((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4000);
  }, []);

  const dismiss = (id: number) => setList((l) => l.filter((x) => x.id !== id));

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex flex-col items-center gap-2 px-4 lg:bottom-6">
        {list.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2 text-[13px] shadow-2xl shadow-black/50"
          >
            <div className="min-w-0 flex-1">
              <div className="font-medium">{t.text}</div>
              {t.detail && <div className="truncate text-xs text-muted">{t.detail}</div>}
            </div>
            {t.undo && (
              <button
                type="button"
                className="rounded px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10"
                onClick={() => {
                  t.undo?.();
                  dismiss(t.id);
                }}
              >
                Undo
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
