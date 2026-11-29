import { useRef, useState } from "react";
import type { Campaign } from "../model/types";
import type { PackInfo } from "../server/packs";
import { saveCampaign } from "../model/db";
import { scheduleSync } from "../model/sync";
import { SRD_ID, forgetPack } from "../model/content";
import { PackContents } from "./PackContents";
import { Btn, Card, Switch } from "./kit";
import { usePlayerList } from "./players";
import { useToast } from "./toast";

const LABELS: Record<string, [string, string]> = {
  spells: ["spell", "spells"],
  classes: ["class", "classes"],
  subclasses: ["subclass", "subclasses"],
  features: ["feature", "features"],
  species: ["species", "species"],
  backgrounds: ["background", "backgrounds"],
  feats: ["feat", "feats"],
  monsters: ["monster", "monsters"],
  items: ["item", "items"],
};

const SRD_NAME = "System Reference Document 5.2";

const summary = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([k, n]) => `${n} ${LABELS[k]?.[n === 1 ? 0 : 1] ?? k}`)
    .join(", ");

export function Expansions({ campaign }: { campaign: Campaign }) {
  const toast = useToast();
  const { list, reload } = usePlayerList<PackInfo>("/api/packs");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null);
  const on = campaign.packs ?? [];

  const toggle = (p: PackInfo, next: boolean) =>
    saveCampaign({ ...campaign, packs: next ? [...on, p.id] : on.filter((x) => x !== p.id) }).then(() => {
      scheduleSync();
      toast({ text: next ? `${p.name} is on for ${campaign.name}` : `${p.name} is off for ${campaign.name}` });
    });

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const res = await fetch("/api/packs", { method: "POST", headers: { "content-type": "application/json" }, body: await file.text() });
      const body = await res.json().catch(() => ({ error: "Could not reach the server." }));
      if (!res.ok) toast({ text: "Upload failed", detail: body.error });
      else {
        forgetPack(body.id);
        const skipped = Object.values((body.skipped ?? {}) as Record<string, string[]>).flat();
        toast({
          text: `Uploaded ${body.name}`,
          detail: skipped.length ? `Skipped ${skipped.length} already in other packs: ${skipped.join(", ")}` : undefined,
          ms: skipped.length ? 10000 : 4000,
        });
        reload();
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <Card
      title="Expansions"
      right={
        <Btn variant="ghost" className="h-7 text-accent" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading..." : "Upload pack"}
        </Btn>
      }
    >
      <input ref={input} type="file" accept="application/json,.json" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
      <div className="divide-y divide-line">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <button type="button" onClick={() => setViewing({ id: SRD_ID, name: SRD_NAME })} className="min-w-0 flex-1 text-left text-[13px] font-medium hover:text-accent">
            {SRD_NAME}
          </button>
          <Switch on disabled label={SRD_NAME} onChange={() => {}} />
        </div>
        {list === null && <p className="px-3 py-2.5 text-[13px] text-muted">Loading packs...</p>}
        {list?.map((p) => (
          <div key={p.id} className="flex items-center gap-3 px-3 py-2.5">
            <button type="button" onClick={() => setViewing({ id: p.id, name: p.name })} className="min-w-0 flex-1 text-left">
              <div className="truncate text-[13px] font-medium hover:text-accent">{p.name}</div>
              <div className="truncate text-[11px] text-faint">{summary(p.counts) || "Empty"}</div>
            </button>
            <Switch on={on.includes(p.id)} label={p.name} onChange={(next) => toggle(p, next)} />
          </div>
        ))}
      </div>
      {viewing && <PackContents id={viewing.id} name={viewing.name} onClose={() => setViewing(null)} />}
      <a href="/packs/template.json" download className="block border-t border-line px-3 py-2 text-[12px] text-accent hover:bg-raised">
        Download a pack template
      </a>
    </Card>
  );
}
