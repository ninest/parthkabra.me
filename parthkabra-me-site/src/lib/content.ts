// The site's view of the content: the miscfs export in .export/ (see scripts/content.mjs), turned
// into items a page can show. Each page's Type comes from the Manifest; the type definitions in the
// content's _types/ say what each Type is and the URL it's published at.
import { readFileSync } from "node:fs";
import { categorySlugs, pathInLink } from "../../scripts/content.mjs";
import { basename, dirname, join } from "node:path";
import {
  getCategoryUrl,
  getCollectionUrl,
  getMicroblogUrl,
  getPageUrl,
  getPostUrl,
  getProjectUrl,
  getToolUrl,
  getWorkUrl,
} from "../utils/links";

const ROOT = join(process.cwd(), ".export");

/** The Types the site publishes; every other page (an Any, such as a guide) is left out. */
const KINDS = ["post", "micro", "project", "work", "tool", "collection", "page", "category"] as const;
export type Kind = (typeof KINDS)[number];
const isKind = (type: string): type is Kind => (KINDS as readonly string[]).includes(type);

type ManifestEntry = {
  path: string;
  file: string;
  /** The page's Type: one of Kind, or `any` for a page the site doesn't publish. */
  type: string;
  title?: string;
  frontmatter: Record<string, any>;
  cover?: string;
  links: Record<string, string>;
};

export type Item = {
  path: string;
  file: string;
  kind: Kind;
  slug: string;
  title: string;
  description?: string;
  href: string;
  external: boolean;
  date: string;
  updated?: string;
  categories: string[];
  frontmatter: Record<string, any>;
  cover?: string;
  links: Record<string, string>;
};

/** The first picture written anywhere in a page, as a path from the content root. */
function firstPicture(file: string): string | undefined {
  const name = /!\[[^\]]*\]\(([^)\s]+\.(?:png|jpe?g|webp|gif|avif))\)/i.exec(readFileSync(join(ROOT, file), "utf8"))?.[1];
  return name && !/^(https?:)?\//.test(name) ? join(dirname(file), name) : undefined;
}

/** The URL an entry is published at; a post's comes from its first category. */
function hrefOf(kind: Kind, path: string, slug: string, fm: Record<string, any>, categories: string[]): string {
  switch (kind) {
    case "post":
      return fm.externalUrl ?? getPostUrl(categories[0]!, slug);
    case "micro":
      return getMicroblogUrl(path.replace(/^micro\//, ""));
    case "project":
      return getProjectUrl(slug);
    case "work":
      return getWorkUrl(slug);
    case "tool":
      return getToolUrl(slug);
    case "collection":
      return getCollectionUrl(slug);
    case "page":
      return getPageUrl(slug);
    case "category":
      return getCategoryUrl(slug);
  }
}

let manifest: ManifestEntry[] | undefined;
const entries = () =>
  (manifest ??= JSON.parse(readFileSync(join(ROOT, "_miscfs/pages.json"), "utf8")).pages as ManifestEntry[]);

let cached: Item[] | undefined;

/** Every item with its own page, drafts included: pages of no Type the site knows (an Any, such as a guide) are left out. */
export function allItems(): Item[] {
  return (cached ??= entries().flatMap((e) => {
    const kind = e.type;
    if (!isKind(kind)) return [];
    const name = basename(e.path);
    const fm = e.frontmatter;
    const categories: string[] = categorySlugs(fm);
    const created = String(fm.createdAt ?? fm.startDate ?? "");
    const updated = fm.updatedAt && String(fm.updatedAt) !== created ? String(fm.updatedAt) : undefined;
    return [
      {
        path: e.path,
        file: e.file,
        kind,
        slug: name,
        title: e.title ?? name,
        description: fm.description,
        href: hrefOf(kind, e.path, name, fm, categories),
        external: Boolean(fm.externalUrl),
        date: created,
        updated,
        categories,
        frontmatter: fm,
        // The first picture written, which a gallery that opens the page makes its first; miscfs's own cover
        // doesn't look inside a gallery
        cover: firstPicture(e.file) ?? e.cover,
        links: e.links,
      },
    ];
  }));
}

let published: Item[] | undefined;

/** Every item to list anywhere. Drafts are left out: they have a page, reachable only by its URL. */
export const items = () => (published ??= allItems().filter((i) => !i.frontmatter.draft));

const newestFirst = (a: Item, b: Item) => b.date.localeCompare(a.date);

export const ofKind = (kind: Kind) => items().filter((i) => i.kind === kind).sort(newestFirst);
export const byPath = (path: string) => allItems().find((i) => i.path === path);
export const hasPage = (i: Item) => !i.external && i.kind !== "tool";

/** The site-wide settings from `site.md`: the status line, the profile links, and the email and phone to copy. */
export function site() {
  const fm = entries().find((e) => e.path === "site")!.frontmatter;
  const [, since, now] = /^(\d{4}\/\d{2})?\s*(.*)$/.exec(String(fm.status ?? ""))!;
  return {
    now: now!,
    nowSince: since,
    links: fm.links as { title: string; url: string }[],
    email: fm.email as string | undefined,
    phone: fm.phone as string | undefined,
  };
}

/** A page's markdown with its frontmatter removed. */
export const bodyOf = (i: Pick<Item, "file">) =>
  readFileSync(join(ROOT, i.file), "utf8").replace(/^---\n[\s\S]*?\n---\n?/, "");

export const mediaUrl = (path: string) => "/media/" + path;
export const fileDir = (i: Pick<Item, "file">) => dirname(i.file);

/**
 * The first note of the thread a note belongs to. Only `thread` joins a thread: a note with no `thread`
 * is its own root, even when its `inReplyTo` names a note elsewhere.
 */
export function threadRoot(i: Item): Item {
  const parent = byPath(pathInLink(i.frontmatter.thread));
  return parent && parent !== i ? threadRoot(parent) : i;
}

/** The note `i` replies to when that note is in another thread, shown as a link above `i`. */
export function replyElsewhere(i: Item): Item | undefined {
  const parent = byPath(pathInLink(i.frontmatter.inReplyTo));
  return parent && parent !== i && threadRoot(parent) !== threadRoot(i) ? parent : undefined;
}

/**
 * The Context line for a micro post listed outside its thread: the thread's first post when it continues a
 * thread, else the post it replies to in another thread, else nothing. Never more than one, never the chain.
 */
export function contextLine(i: Item): string | undefined {
  const root = threadRoot(i);
  if (root !== i) return `Thread: ${root.title}`;
  const repliesTo = replyElsewhere(i);
  return repliesTo && `Reply to: ${repliesTo.title}`;
}

/** The notes in other threads that reply to a note in `notes` (one thread), oldest first. */
export function repliesTo(notes: Item[]): Item[] {
  return ofKind("micro")
    .filter((m) => notes.includes(replyElsewhere(m)!))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Every note in `i`'s thread, oldest first. Only the root when `i` isn't threaded. */
export function thread(i: Item): Item[] {
  const root = threadRoot(i);
  return ofKind("micro")
    .filter((m) => threadRoot(m) === root)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Page `i`'s body as plain text, for search and excerpts. */
export function plainText(i: Pick<Item, "file">): string {
  return bodyOf(i)
    .replace(/(`{3,})[\s\S]*?\n\1/g, "")
    .replace(/^(Links|Related):.*$/gm, "")
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Plain-text opening of a page, cut to a sentence or two. */
export function excerpt(i: Item, max = 190): string {
  const text = plainText(i).replace(/'/g, "’");
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = cut.search(/[.!?](?=[^.!?]*$)/);
  return sentence > 60 ? cut.slice(0, sentence + 1) : cut.replace(/\s+\S*$/, "") + "…";
}

/** The URL of an image in a page's folder, as named by its markdown or properties. */
export const assetUrl = (i: Pick<Item, "file">, name: string) =>
  /^(https?:)?\//.test(name) ? name : mediaUrl(`${fileDir(i)}/${name}`);

/** Work, most recent first. */
export const workByOrder = () =>
  ofKind("work").sort((a, b) => (b.frontmatter.order ?? 0) - (a.frontmatter.order ?? 0));

/** Each microblog thread as its notes (oldest first), the most recently active thread first. */
export function microThreads(): Item[][] {
  return ofKind("micro")
    .filter((m) => threadRoot(m) === m)
    .map(thread)
    .sort((a, b) => b.at(-1)!.date.localeCompare(a.at(-1)!.date));
}

/** Formats an ISO date: long is "April 20, 2026", short is "Apr 20". */
export function formatDate(date: string, style: "long" | "short" | "month" = "long"): string {
  const d = new Date(date.slice(0, 10) + "T12:00:00");
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { month: "long", day: "numeric", year: "numeric" }
      : style === "short"
        ? { month: "short", day: "numeric" }
        : { month: "long", year: "numeric" };
  return d.toLocaleDateString("en-US", options);
}
