export interface FeatureOption {
  name: string;
  text: string;
}

const OPTION = /^([A-Z][^.]{1,40})\.\s+(.+)$/s;

// Lasting choices follow an intro like "one of the following options of your choice"; per-use effects do not say "of your choice".
export function featureOptions(text: string): { intro: string; options: FeatureOption[]; after: string } {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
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
