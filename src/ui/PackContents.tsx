import { useEffect, useState, type ReactNode } from "react";
import { loadPack, type ContentPack } from "../model/content";
import { Btn, Sheet } from "./kit";

const ordinal = (n: number) => (n === 0 ? "Cantrips" : `Level ${n}`);

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      <div className="flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

function Line({ label, names }: { label?: string; names: string[] }) {
  return (
    <p className="text-[13px]">
      {label && <span className="font-medium">{label}: </span>}
      <span className="text-muted">{names.join(", ")}</span>
    </p>
  );
}

const byKey = <T,>(list: T[], key: (x: T) => string | number) => {
  const map = new Map<string | number, T[]>();
  for (const x of list) map.set(key(x), [...(map.get(key(x)) ?? []), x]);
  return [...map].sort((a, b) => (a[0] < b[0] ? -1 : 1));
};

export function PackContents({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [pack, setPack] = useState<ContentPack | null | undefined>(undefined);
  useEffect(() => {
    loadPack(id).then(setPack);
  }, [id]);

  return (
    <Sheet open onClose={onClose} title={name}>
      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto pr-1">
        {pack === undefined && <p className="text-[13px] text-muted">Loading...</p>}
        {pack === null && <p className="text-[13px] text-danger">Could not load this pack.</p>}
        {pack && (
          <>
            {pack.attribution && <p className="text-[11px] text-faint">{pack.attribution}</p>}
            {!!pack.classes?.length && (
              <Group title={`Classes (${pack.classes.length})`}>
                <Line names={pack.classes.map((c) => c.name)} />
              </Group>
            )}
            {!!pack.subclasses?.length && (
              <Group title={`Subclasses (${pack.subclasses.length})`}>
                {byKey(pack.subclasses, (s) => s.className).map(([cls, subs]) => (
                  <Line key={cls} label={String(cls)} names={subs.map((s) => s.name)} />
                ))}
              </Group>
            )}
            {!!pack.spells.length && (
              <Group title={`Spells (${pack.spells.length})`}>
                {byKey(pack.spells, (s) => s.level).map(([level, spells]) => (
                  <Line key={level} label={ordinal(Number(level))} names={spells.map((s) => s.name).sort()} />
                ))}
              </Group>
            )}
            {!!pack.feats?.length && (
              <Group title={`Feats (${pack.feats.length})`}>
                <Line names={pack.feats.map((f) => f.name).sort()} />
              </Group>
            )}
            {!!pack.species?.length && (
              <Group title={`Species (${pack.species.length})`}>
                <Line names={pack.species.map((s) => s.name)} />
              </Group>
            )}
            {!!pack.items?.length && (
              <Group title={`Items (${pack.items.length})`}>
                <Line names={pack.items.map((i) => i.name).sort()} />
              </Group>
            )}
            {!!pack.monsters?.length && (
              <Group title={`Monsters (${pack.monsters.length})`}>
                <Line names={pack.monsters.map((m) => m.name).sort()} />
              </Group>
            )}
            {!!pack.backgrounds?.length && (
              <Group title={`Backgrounds (${pack.backgrounds.length})`}>
                <Line names={pack.backgrounds.map((b) => b.name)} />
              </Group>
            )}
          </>
        )}
      </div>
      <div className="mt-4 flex justify-end">
        <Btn variant="accent" onClick={onClose}>
          Close
        </Btn>
      </div>
    </Sheet>
  );
}
