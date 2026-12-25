// The site's lists are rows: one for a post, a project, a job, a tool, or a whole microblog thread. A Row is an
// item shaped for a list, so every list (the index of everything, the cards, search) draws the same things.
import { assetUrl, byPath, contextLine, excerpt, items, mediaUrl, microThreads, ofKind, workByOrder, type Item, type Kind } from "./content";
import { pageTheme } from "./theme";

/** Bold grounds for cards; the ink on them is always near black, in light and dark alike. */
const PALETTE = ["#cbb8f5", "#ffbe85", "#ffd84d", "#7fd6dc", "#8fd9ae", "#f5a893", "#9dbdff", "#f7aecb"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** A card colour that stays the same for the same key. */
export const colorOf = (key: string) => PALETTE[hash(key) % PALETTE.length]!;

export type Row = {
  title: string;
  href: string;
  external: boolean;
  /** A post that lives on Overexplained, whose logo goes before its title */
  overexplained: boolean;
  kind: Kind;
  date: string;
  year: string;
  /** "Dec 2026" */
  when: string;
  desc?: string;
  /** A thread's size ("3 notes"), a search result's line of kind, date and categories */
  meta?: string;
  /** A job's logo */
  icon?: string;
  /** A project's picture */
  image?: string;
  /** A card's ground */
  color: string;
  featured: boolean;
  /** A job's first day */
  start?: string;
};
export type Group = { label: string; rows: Row[] };

const day = (date: string) => new Date(date.slice(0, 10) + "T12:00:00");
const when = (date: string) => (date ? day(date).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "");
export const categoryTitle = (slug: string) => byPath(`categories/${slug}`)?.title ?? slug;

export function rowOf(i: Item): Row {
  const fm = i.frontmatter;
  const row: Row = {
    title: i.title,
    href: i.href,
    external: i.external,
    overexplained: i.external && new URL(i.href).hostname === "overexplained.net",
    kind: i.kind,
    date: i.date,
    year: i.date.slice(0, 4),
    when: when(i.date),
    desc: i.description,
    featured: Boolean(fm.featured),
    color: colorOf(i.slug),
  };
  if (i.kind === "work") return { ...row, start: String(fm.startDate ?? ""), icon: pageTheme(i).logo?.src ?? (fm.icon && assetUrl(i, fm.icon)) };
  if (i.kind === "project") return { ...row, image: i.cover && !/\.(mp4|mov|webm|svg)$/i.test(i.cover) ? mediaUrl(i.cover) : undefined };
  return row;
}

/** A microblog thread as one row: its first note's title, how many notes, when it was last added to. */
export function threadRow(notes: Item[]): Row {
  const [root, last] = [notes[0]!, notes.at(-1)!];
  return {
    ...rowOf(root),
    date: last.date,
    year: last.date.slice(0, 4),
    when: when(last.date),
    meta: notes.length > 1 ? `${notes.length} notes` : undefined,
  };
}

/** Rows under the year each belongs to, in the order given. */
export function byYear(rows: Row[]): Group[] {
  const groups: Group[] = [];
  for (const r of rows) {
    if (groups.at(-1)?.label !== r.year) groups.push({ label: r.year, rows: [] });
    groups.at(-1)!.rows.push(r);
  }
  return groups;
}

const newestFirst = (a: Row, b: Row) => b.date.localeCompare(a.date);

/** Everything but the tools, newest first, by year: posts, projects, work and microblog threads. */
export const timeline = () =>
  byYear([...ofKind("post").map(rowOf), ...ofKind("project").map(rowOf), ...workByOrder().map(rowOf), ...microThreads().map(threadRow)].sort(newestFirst));

/** The tools, each with a colour of its own so that no two cards match. */
export const toolRows = () => ofKind("tool").map((t, n) => ({ ...rowOf(t), color: PALETTE[(n * 3) % PALETTE.length]! }));

const KIND_NAME: Partial<Record<Kind, string>> = { post: "Post", project: "Project", work: "Work", micro: "Note", tool: "Tool", category: "Category" };

/** Everything search can find, one row each. A note is its own row here, since the words matched are its own.
 *  `meta` is the line under the description: its kind, then "December 2026 in Blog, AI", a job's dates, a thread's name. */
export function searchRows(): Row[] {
  const found: Kind[] = ["post", "project", "work", "micro", "tool", "category"];
  return items()
    .filter((i) => found.includes(i.kind))
    .map((i) => {
      const row = rowOf(i);
      const month = i.date ? day(i.date).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "";
      const filed = i.categories.map(categoryTitle).join(", ");
      const about =
        i.kind === "work" ? [String(i.frontmatter.dateline ?? month)]
        : i.kind === "micro" ? [month, contextLine(i)]
        : [month + (filed && i.kind !== "category" ? ` in ${filed}` : "")];
      const meta = [KIND_NAME[i.kind], ...about].filter(Boolean).join(", ");
      return { ...row, desc: i.kind === "micro" ? excerpt(i, 170) : row.desc, meta };
    });
}
