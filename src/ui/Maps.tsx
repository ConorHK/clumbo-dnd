import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../model/db";
import type { Campaign, Character } from "../model/types";
import { KEEP, MAP_MAX_BYTES, type Keep, type MapInfo } from "../model/map";
import { Btn, Card, Confirm, Switch, fieldInput } from "./kit";
import { useToast } from "./toast";
import { deleteMap, updateMap, uploadMap, useMaps } from "./maps";
import { MapViewer } from "./MapViewer";

const HOUR = 3_600_000;

function lifeOf(m: MapInfo, now: number) {
  if (m.expiresAt === null) return "Kept forever";
  const left = m.expiresAt - now;
  if (left < HOUR) return "Deletes within an hour";
  if (left < 48 * HOUR) return `Deletes in ${Math.round(left / HOUR)} hours`;
  return `Deletes in ${Math.round(left / (24 * HOUR))} days`;
}

const sizeOf = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

export function MapsCard({ campaign }: { campaign: Campaign }) {
  const { maps } = useMaps(campaign.id);
  const [keep, setKeep] = useState<Keep>("day");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<MapInfo | null>(null);
  const [deleting, setDeleting] = useState<MapInfo | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const now = Date.now();

  const pick = async (file: File | undefined) => {
    const reset = () => {
      if (input.current) input.current.value = "";
    };
    if (!file) return;
    const problem = !/^image\/(png|jpeg)$/.test(file.type)
      ? "Choose a PNG or JPEG image"
      : file.size > MAP_MAX_BYTES
        ? "Pick a map under 50 MB"
        : null;
    if (problem) {
      reset();
      toast({ text: problem });
      return;
    }
    setBusy(true);
    try {
      const m = await uploadMap(campaign.id, file, keep);
      toast({ text: `Added ${m.name}`, detail: "Turn on Shared to show it to players." });
    } catch (err) {
      toast({ text: "Could not add the map", detail: (err as Error).message });
    } finally {
      reset();
      setBusy(false);
    }
  };
  const change = async (m: MapInfo, patch: Parameters<typeof updateMap>[1], text: string) => {
    try {
      await updateMap(m.id, patch);
      toast({ text });
    } catch (err) {
      toast({ text: "Could not save the map", detail: (err as Error).message });
    }
  };

  return (
    <Card title="Maps" tour="maps">
      <div className="divide-y divide-line">
        {maps === null && <p className="px-3 py-2.5 text-[13px] text-muted">Loading maps...</p>}
        {maps?.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted">Empty</p>}
        {maps?.map((m) => (
          <div key={m.id} className="flex flex-col gap-1.5 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <input
                  key={m.name}
                  defaultValue={m.name}
                  aria-label="Map name"
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    if (!name) e.target.value = m.name;
                    else if (name !== m.name) change(m, { name }, `Renamed to ${name}`);
                  }}
                  className="block w-full border-b border-transparent bg-transparent text-[13px] font-medium outline-none hover:border-line focus:border-accent"
                />
                <span className="block truncate text-[11px] text-faint">
                  {sizeOf(m.bytes)} / {lifeOf(m, now)}
                </span>
              </div>
              <span className="text-[12px] text-muted">Shared</span>
              <Switch
                on={m.shared}
                label={`Share ${m.name}`}
                onChange={(on) => change(m, { shared: on }, on ? `Players can open ${m.name}` : `${m.name} is hidden`)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Btn className="h-7" onClick={() => setOpen(m)}>
                Open
              </Btn>
              <select
                aria-label={`Keep ${m.name}`}
                value=""
                onChange={(e) => e.target.value && change(m, { keep: e.target.value as Keep }, `Keeping ${m.name}`)}
                className="h-7 border border-line bg-bg px-1 text-[12px] outline-none"
              >
                <option value="">Keep for...</option>
                {KEEP.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.id === "forever" ? "Keep forever" : `${k.label} from now`}
                  </option>
                ))}
              </select>
              <Btn variant="ghost" className="ml-auto h-7 text-danger" onClick={() => setDeleting(m)}>
                Delete
              </Btn>
            </div>
          </div>
        ))}
      </div>
      <div data-tour="new-map" className="flex flex-wrap items-center gap-2 border-t border-line p-2">
        <label className="flex items-center gap-2 text-[12px] text-muted">
          Keep for
          <select value={keep} onChange={(e) => setKeep(e.target.value as Keep)} className={`${fieldInput} h-8`}>
            {KEEP.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <Btn variant="accent" className="ml-auto" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading..." : "Upload map"}
        </Btn>
      </div>
      {open && <MapViewer map={open} dm onClose={() => setOpen(null)} />}
      {deleting && (
        <Confirm
          title={`Delete ${deleting.name}?`}
          text="Players lose it too."
          action="Delete map"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await deleteMap(deleting.id).catch(() => {});
            setDeleting(null);
          }}
        />
      )}
    </Card>
  );
}

export function MapBanner({ c }: { c: Character }) {
  const campaign = useLiveQuery(() => db.campaigns.filter((x) => !x.deleted && x.members.includes(c.id)).first(), [c.id]);
  const { maps } = useMaps(campaign?.id);
  const [open, setOpen] = useState<MapInfo | null>(null);
  const shared = (maps ?? []).filter((m) => m.shared);
  if (shared.length === 0) return null;
  return (
    <>
      {shared.map((m) => (
        <div key={m.id} className="mt-3 flex items-center gap-3 border border-accent/40 bg-accent/10 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-[13px]">
            Map: <b className="font-semibold">{m.name}</b>
          </span>
          <Btn variant="accent" onClick={() => setOpen(m)}>
            Open map
          </Btn>
        </div>
      ))}
      {open && <MapViewer map={open} onClose={() => setOpen(null)} />}
    </>
  );
}
