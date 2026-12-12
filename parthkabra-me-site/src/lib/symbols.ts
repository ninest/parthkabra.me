// Symbols: small pictures in a line of text, beside the words they go with. Written as an <i> tag naming the
// symbol, with its value inside: <i data-symbol="code" data-color="#ed8b00">OL</i>. The symbols are `circle`
// (a dot of `data-color`), `code` (a short code on `data-color`), `interstate` (a route shield) and `key`
// (a keyboard key).

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Whichever of white and near-black reads better on `hex`. */
const inkOn = (hex: string) => {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&").slice(1) : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0627 ? "#fff" : "#1f2326";
};

const shield = (w: number) => {
  const f = (v: number) => +v.toFixed(2);
  const m = w / 2;
  const out = f(6.2 * (w / 24));
  const [inset, corner, edge] = [2.1, 2, 0.5];
  return [
    `M${f(inset + corner)} 1H${f(w - inset - corner)}`,
    `Q${f(w - inset)} 1 ${f(w - inset)} 3C${f(w - inset)} 6.6 ${f(w - edge)} 7.95 ${f(w - edge)} 12`,
    `C${f(w - edge)} 18.4 ${f(m + out)} 21.7 ${m} 23.2`,
    `C${f(m - out)} 21.7 ${edge} 18.4 ${edge} 12C${edge} 7.95 ${inset} 6.6 ${inset} 3Q${inset} 1 ${f(inset + corner)} 1Z`,
  ].join("");
};
let shields = 0;

const SYMBOLS: Record<string, (value: string, params: Record<string, string>) => { svg: string; label?: string }> = {
  circle: (_v, { color = "#888" }) => ({ svg: `<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="5.5" fill="${color}"/></svg>` }),
  code: (v, { color = "#888" }) => ({ svg: `<b class="sym-tag" style="background:${color};color:${inkOn(color)}">${escape(v)}</b>` }),
  interstate: (v) => {
    const w = [21, 24.5, 31][v.length - 1] ?? 31;
    const outline = shield(w);
    const id = `sym-shield-${shields++}`;
    return {
      label: `Interstate ${v}`,
      svg: `<svg viewBox="0 0 ${w} 24"><defs><clipPath id="${id}"><path d="${outline}"/></clipPath></defs><path d="${outline}" fill="#2c62c0"/><g clip-path="url(#${id})"><rect width="${w}" height="5.3" fill="#e5404a"/><rect y="4.92" width="${w}" height=".75" fill="#fff"/></g><text x="${w / 2}" y="17.8" text-anchor="middle" font-size="11.8" fill="#fff">${escape(v)}</text></svg>`,
    };
  },
  // a keyboard key
  key: (v) => ({ svg: `<b class="sym-cap">${escape(v)}</b>` }),
};

const TAG = /<i\b([^>]*\bdata-symbol\s*=[^>]*)>([\s\S]*?)<\/i>/gi;
const ATTR = /data-([\w-]+)\s*=\s*"([^"]*)"/g;

/** Draws every Symbol written in `html`; one it doesn't know is left as written. */
export function drawSymbols(html: string): string {
  return html.replace(TAG, (written, attrs: string, value: string) => {
    const params = Object.fromEntries([...attrs.matchAll(ATTR)].map((m) => [m[1]!, m[2]!]));
    const draw = SYMBOLS[params.symbol ?? ""];
    if (!draw) return written;
    const { svg, label } = draw(value.trim(), params);
    return `<span class="sym sym-${params.symbol}" aria-hidden="true"${label ? ` title="${escape(label)}"` : ""}>${svg}</span>`;
  });
}
