// Renders a page's markdown to HTML. Handles what the content guide promises: `[[path|label]]` links,
// images beside the page, ` ```prompt ` fences, ` ```component:… ` fences and Symbols (./symbols.ts).
import { Marked, type Tokens } from "marked";
import { markedSmartypants } from "marked-smartypants";
import { buttonClasses } from "../components/button";
import { inputClasses } from "../components/input";
import { render as renderDiagram } from "pele";
import { codeToHtml } from "shiki";
import { bodyOf, byPath, fileDir, mediaUrl, type Item } from "./content";
import { readMessages } from "./messages";
import { drawSymbols } from "./symbols";

/** A heading in a page's contents: `depth` 0 is the page's top level of headings, 1 the level under it. */
export type TocEntry = { id: string; text: string; depth: number };
export type Rendered = { html: string; hasSubscribeForm: boolean; toc: TocEntry[] };

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>|&[a-z#0-9]+;/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

async function highlight(code: string, lang: string): Promise<string> {
  const options = { themes: { light: "min-light", dark: "min-dark" }, defaultColor: false } as const;
  try {
    return await codeToHtml(code, { lang: lang || "text", ...options });
  } catch {
    return await codeToHtml(code, { lang: "text", ...options });
  }
}

/** Reads a component fence's payload: `key: value` lines, then an optional body after `---`. */
function parseFence(text: string): { props: Record<string, string>; body: string } {
  const at = text.search(/^---$/m);
  const head = at === -1 ? text : text.slice(0, at);
  const props = Object.fromEntries(
    head
      .split("\n")
      .map((l) => /^(\w+):\s*(.*)$/.exec(l))
      .filter((m) => !!m)
      .map((m) => [m[1]!, m[2]!.replace(/^["']|["']$/g, "")]),
  );
  return { props, body: at === -1 ? "" : text.slice(at + 3).trim() };
}

// The script that submits it is components/subscribe-form-script.astro.
const SUBSCRIBE_FORM = `<form data-subscribe-form data-placement="subscribe_page" class="not-typography mt-6 flex max-w-md flex-col gap-5">
  <label class="flex flex-col gap-1">
    <span class="text-sm">Email</span>
    <input type="email" name="email" required maxlength="254" placeholder="you@example.com" class="${inputClasses("px-2 py-1 rounded")}">
  </label>
  <label class="flex flex-col gap-1">
    <span class="text-sm">Why are you subscribing? What interested you? <span class="text-muted-foreground">(optional)</span></span>
    <textarea name="reason" rows="3" maxlength="200" class="${inputClasses("px-2 py-1 rounded")}"></textarea>
  </label>
  <div class="flex items-center gap-3">
    <button type="submit" class="${buttonClasses("primary")}">Subscribe</button>
    <span data-subscribe-status class="text-sm text-muted-foreground" aria-live="polite"></span>
  </div>
</form>`;

/** A ` ```prompt ` fence: the text exactly as written, wrapped, with a title (`prompt title="…"`) and a
 *  Copy button, which components/prompt-copy-script.astro makes work. */
function promptBlock(info: string, text: string): string {
  const m = /\btitle=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(info);
  const title = m?.[1] ?? m?.[2] ?? m?.[3] ?? "Prompt";
  // A <pre>, so smartypants leaves its quotes straight and the copy matches what was written.
  return `<div class="prompt not-typography">
  <div class="prompt-header"><span class="prompt-title">${escape(title)}</span><button type="button" class="prompt-copy ${buttonClasses("outline", "sm")}">Copy</button></div>
  <pre class="prompt-text">${escape(text)}</pre>
</div>`;
}

/** Page `i`'s body as HTML. */
export async function render(i: Item): Promise<Rendered> {
  const dir = fileDir(i);
  let hasSubscribeForm = false;
  const seen = new Map<string, number>();

  const marked = new Marked(markedSmartypants(), {
    async: true,
    extensions: [
      {
        name: "wikilink",
        level: "inline",
        start: (src: string) => src.indexOf("[["),
        tokenizer(src: string) {
          const m = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(src);
          if (m) return { type: "wikilink", raw: m[0], path: m[1], text: m[2] };
        },
        renderer(token: any) {
          const target = byPath(i.links[token.path] ?? token.path);
          const text = escape(token.text ?? target?.title ?? token.path);
          return target ? `<a href="${target.href}">${text}</a>` : text;
        },
      },
    ],
    async walkTokens(token) {
      if (token.type !== "code") return;
      const code = token as Tokens.Code & { html?: string };
      const lang = (code.lang ?? "").split(/\s/)[0]!;
      if (lang === "prompt") {
        code.html = promptBlock(code.lang ?? "", code.text);
      } else if (lang === "component:alert") {
        const { props, body } = parseFence(code.text);
        const title = props.title ? `<p class="callout-title">${escape(props.title)}</p>` : "";
        const inner = await marked.parse(body);
        code.html = `<aside class="callout callout-${props.variant ?? "default"}">${title}${inner}</aside>`;
      } else if (lang === "component:messages") {
        const groups = await Promise.all(
          readMessages(code.text).map(async (g) => {
            const name = g.sender ? `<p class="message-sender">${escape(g.sender)}</p>` : "";
            const bubbles = await Promise.all(g.messages.map(async (m) => `<div class="message${m.photo ? " message-photo" : ""}">${await marked.parse(m.body)}</div>`));
            return `<div class="message-group message-${g.kind}">${name}${bubbles.join("")}</div>`;
          }),
        );
        code.html = `<div class="messages">${groups.join("")}</div>`;
      } else if (lang === "component:aside") {
        // A side note: in the margin beside where it's written (`side: left` or `right`), with an optional `label`
        const { props, body } = parseFence(code.text);
        const label = props.label ? `<p class="sidenote-label">${escape(props.label)}</p>` : "";
        code.html = `<aside class="sidenote sidenote-${props.side === "left" ? "left" : "right"} not-typography">${label}${await marked.parse(body)}</aside>`;
      } else if (lang === "component:quote") {
        // Someone else's post (a tweet, a toot, a comment), copied here so it outlives its source
        const { props, body } = parseFence(code.text);
        const handle = props.handle ? `<span class="quote-handle">${escape(props.handle)}</span>` : "";
        // Their picture, saved beside the page; without one, a plain grey circle
        const avatar = props.avatar ? `<img class="quote-avatar" src="${/^(https?:)?\//.test(props.avatar) ? escape(props.avatar) : mediaUrl(`${dir}/${props.avatar}`)}" alt="" loading="lazy">` : `<span class="quote-avatar"></span>`;
        const who = props.name || handle ? `<figcaption class="quote-who">${avatar}<span class="quote-name">${escape(props.name ?? "")}</span>${handle}</figcaption>` : "";
        const when = props.date ? new Date(props.date) : null;
        if (when && isNaN(+when)) throw new Error(`${i.path}: a quote's date isn't a date: ${props.date}`);
        const date = when ? `<time datetime="${escape(props.date!)}">${when.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</time>` : "";
        const source = props.url ? `<a href="${escape(props.url)}" target="_blank" rel="noopener noreferrer">${escape(new URL(props.url).hostname.replace(/^www\./, ""))}</a>` : "";
        const foot = date || source ? `<p class="quote-foot">${[date, source].filter(Boolean).join(", ")}</p>` : "";
        // How it did, as counts written by hand (`likes: 42`); each is optional, and shown as written
        const counts = (["likes", "comments", "reposts", "impressions"] as const).filter((k) => props[k]).map((k) => `<span><b>${escape(props[k]!)}</b> ${props[k] === "1" ? k.slice(0, -1) : k}</span>`);
        const stats = counts.length ? `<p class="quote-stats">${counts.join("")}</p>` : "";
        code.html = `<figure class="quote not-typography">${who}<blockquote${props.url ? ` cite="${escape(props.url)}"` : ""}>${await marked.parse(body)}</blockquote>${stats}${foot}</figure>`;
      } else if (lang === "component:gallery") {
        // A strip of pictures to scroll sideways, one `![alt](file)` a line
        const imgs = (await marked.parse(code.text)).replace(/<\/?p>/g, "").replace(/ loading="lazy"/g, "");
        code.html = `<div class="gallery not-typography" data-gallery><div class="gallery-track">${imgs}</div><button type="button" class="gallery-nav gallery-prev" aria-label="Previous pictures">&larr;</button><button type="button" class="gallery-nav gallery-next" aria-label="More pictures">&rarr;</button></div>`;
      } else if (lang === "component:buttons") {
        // Links as buttons, one a line; a line starting `primary:` is the main one
        const lines = code.text.split("\n").map((l) => l.trim()).filter(Boolean);
        const buttons = await Promise.all(
          lines.map(async (l) => {
            const main = /^primary:\s*/.test(l);
            return (await marked.parseInline(l.replace(/^primary:\s*/, ""))).replace("<a ", `<a class="btn${main ? " btn-primary" : ""}" `);
          }),
        );
        code.html = `<div class="actions not-typography">${buttons.join("")}</div>`;
      } else if (lang === "component:mermaid") {
        code.html = `<figure class="diagram">${renderDiagram(parseFence(code.text).body).svg}</figure>`;
      } else if (lang === "component:subscribe-form") {
        hasSubscribeForm = true;
        code.html = SUBSCRIBE_FORM;
      } else if (lang.startsWith("component:")) {
        code.html = ""; // tools render on their own full-page route
      } else {
        code.html = await highlight(code.text, lang);
      }
    },
    renderer: {
      code(token: Tokens.Code & { html?: string }) {
        return token.html ?? `<pre><code>${escape(token.text)}</code></pre>`;
      },
      heading({ tokens, depth }: Tokens.Heading) {
        const html = this.parser.parseInline(tokens);
        const base = slugify(html) || "section";
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        const id = n ? `${base}-${n}` : base;
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      image({ href, text }: Tokens.Image) {
        const src = /^(https?:)?\//.test(href) ? href : mediaUrl(`${dir}/${href}`);
        if (/\.(mp4|mov|webm)$/i.test(href)) return `<video src="${src}" controls muted playsinline preload="metadata"></video>`;
        return `<img src="${src}" alt="${escape(text ?? "")}" loading="lazy">`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        const external = /^https?:/.test(href) ? ` target="_blank" rel="noopener noreferrer"` : "";
        return `<a href="${href}"${title ? ` title="${escape(title)}"` : ""}${external}>${text}</a>`;
      },
    },
  });

  // A picture alone in its paragraph is a figure
  const html = drawSymbols(await marked.parse(bodyOf(i))).replace(/<p>(<img [^>]+>)<\/p>/g, '<p class="fig">$1</p>');

  // The contents: the page's top level of headings and the level under it
  const headings = [...html.matchAll(/<h([2-4]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map((m) => ({ depth: +m[1]!, id: m[2]!, text: m[3]!.replace(/<[^>]+>/g, "").trim() }));
  const top = Math.min(...headings.map((h) => h.depth));
  const toc = headings.filter((h) => h.depth <= top + 1).map((h) => ({ ...h, depth: h.depth - top }));

  return { html, hasSubscribeForm, toc };
}
