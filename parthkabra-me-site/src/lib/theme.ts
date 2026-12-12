// A page's optional `theme` property: the only per-page customization there is, and it works on any
// page. Three parts, each optional:
//
//   theme:
//     accent: "#712199"    # the page's accent: its links, buttons and the logo in the bar
//     logo:
//       src: wayfair.svg   # an image beside the page, shown after the title
//       size: 40           # its height in px; default: a little under the title's
//     title:
//       tracking: 0.06     # letter spacing in em; positive is wider
//       size: 48           # px
//       case: lowercase    # or uppercase
//       color: "#712199"   # default: the page's accent when it has one
//
// A typo fails the build rather than silently rendering the default look.
import { fileDir, mediaUrl, type Item } from "./content";

export type PageTheme = {
  accent?: string;
  logo?: { src: string; size?: number };
  /** The title's inline style */
  title?: string;
};

const KEYS: Record<string, string[]> = { logo: ["src", "size"], title: ["tracking", "size", "case", "color"] };

/** Reads and checks `theme` from a page's frontmatter. */
export function pageTheme(i: Item): PageTheme {
  const raw = i.frontmatter.theme;
  if (raw === undefined) return {};
  const fail = (why: string): never => {
    throw new Error(`[theme] ${i.path}: ${why}`);
  };
  if (typeof raw !== "object") fail(`theme must be an object, got "${raw}"`);
  const { accent, logo, title, ...unknown } = raw;
  for (const part of Object.keys(unknown)) fail(`unknown part "${part}"; use accent, ${Object.keys(KEYS).join(", ")}`);
  if (accent !== undefined && typeof accent !== "string") fail("accent must be a colour");
  for (const [part, value] of Object.entries<Record<string, unknown> | undefined>({ logo, title }))
    for (const key of Object.keys(value ?? {})) if (!KEYS[part]!.includes(key)) fail(`unknown ${part}.${key}`);
  if (logo && !logo.src) fail("logo needs a src");
  const tracking = title?.tracking;
  if (tracking !== undefined && (typeof tracking !== "number" || tracking < -0.2 || tracking > 0.5)) fail("title.tracking must be a number from -0.2 to 0.5");
  if (title?.case && !["lowercase", "uppercase"].includes(title.case)) fail(`unknown case "${title.case}"`);

  const styles = [
    tracking !== undefined && `letter-spacing: ${tracking}em`,
    title?.size && `font-size: ${title.size}px; line-height: 1`,
    title?.case && `text-transform: ${title.case}`,
    (title?.color || accent) && `color: ${title?.color ?? "var(--primary)"}`,
  ].filter(Boolean);

  return {
    accent,
    logo: logo && { src: mediaUrl(`${fileDir(i)}/${logo.src}`), size: logo.size },
    title: styles.join("; ") || undefined,
  };
}
