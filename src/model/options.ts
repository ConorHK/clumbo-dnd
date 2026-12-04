export interface FeatureOption {
  name: string;
  text: string;
}

const OPTION = /^(?:-\s*)?([A-Z][^.]{1,40})\.\s+(.+)$/s;
const TRIGGER = /one of the following[^.]*of your choice|choose one of the following/i;

function optionsIn(parts: string[]) {
  const at = parts.findIndex((p) => TRIGGER.test(p));
  if (at < 0) return null;
  const options: FeatureOption[] = [];
  let i = at + 1;
  for (; i < parts.length; i++) {
    const m = parts[i]!.match(OPTION);
    if (!m) break;
    options.push({ name: m[1]!.trim(), text: m[2]!.trim() });
  }
  return options.length < 2 ? null : { at, end: i, options };
}

export function featureOptions(text: string): { intro: string; options: FeatureOption[]; after: string } {
  const split = (re: RegExp) =>
    text
      .split(re)
      .map((p) => p.trim())
      .filter(Boolean);
  for (const [re, join] of [
    [/\n\s*\n/, "\n\n"],
    [/\n/, "\n"],
  ] as const) {
    const parts = split(re);
    const found = optionsIn(parts);
    if (found) return { intro: parts.slice(0, found.at + 1).join(join), options: found.options, after: parts.slice(found.end).join(join) };
  }
  return { intro: text, options: [], after: "" };
}
