import type { ContentPack } from "./content";
import type { Feature } from "./types";

export type SwapRule = "short" | "long";

export function swapRule(text: string): SwapRule | undefined {
  if (/finish a Short or Long Rest[^.]*\b(replace|change)\b/i.test(text)) return "short";
  if (/finish a Long Rest[^.]*\b(replace|change)\b/i.test(text)) return "long";
  return undefined;
}

export function withOptions(f: Feature, packs: ContentPack[]): Feature {
  const split = f.name.match(/^(.+?):\s*(.+)$/);
  if (!split || f.choice) return f;
  const [, name, picked] = split as unknown as [string, string, string];
  const full = packs.flatMap((p) => p.features ?? []).find((x) => x.name.toLowerCase() === name.toLowerCase());
  const option = full && featureOptions(full.text).options.find((o) => o.name.toLowerCase() === picked.toLowerCase());
  return full && option ? { name: full.name, source: f.source, text: full.text, choice: option.name } : f;
}

export interface FeatureOption {
  name: string;
  text: string;
}

const OPTION = /^([A-Z][^.]{1,40})\.\s+(.+)$/s;

export function featureOptions(text: string): { intro: string; options: FeatureOption[]; after: string } {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const at = paras.findIndex((p) => /one of the following[^.]*of your choice/i.test(p));
  if (at < 0) return { intro: text, options: [], after: "" };
  const options: FeatureOption[] = [];
  let i = at + 1;
  for (; i < paras.length; i++) {
    const m = paras[i]!.match(OPTION);
    if (!m) break;
    options.push({ name: m[1]!.trim(), text: m[2]!.trim() });
  }
  if (options.length < 2) return { intro: text, options: [], after: "" };
  return { intro: paras.slice(0, at + 1).join("\n\n"), options, after: paras.slice(i).join("\n\n") };
}
