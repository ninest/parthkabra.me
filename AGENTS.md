# parthkabra.me
My personal website, at https://parthkabra.me

## Codebases
- parthkabra-me-site: the website, in Astro. Builds from an export of the miscfs instance (`scripts/content.mjs`); `npm run dev` serves it at http://hel:2102
  - Hosted on Cloudflare as the Worker `me` (custom domains parthkabra.me and www), deployed with the `cf` CLI from `cloudflare.config.ts`: the static build plus `worker/index.ts`, which handles the subscribe form with D1. Needs Node 24 (`.node-version`). `cf build` can't build this project (it hands off to plain `astro build`), so `npm run cf:build` builds Astro and then Wrangler, and the scripts upload with `--prebuilt`
  - `npm run cf:dev` runs it locally at http://hel:2104 with a local D1 (`npm run migrate` first; put `NTFY_TOPIC=` in `.dev.vars` so tests don't notify). `npm run cf:preview` uploads a version without sending it traffic; it prints the version ID, and the preview is at `https://<first 8 chars of version ID>-me.ninest.workers.dev`. `npm run cf:deploy` deploys
  - Fonts: the site's text is Inter, self-hosted from `@fontsource-variable/inter` (`src/styles/fonts.css`). Only the wordmark is Allo: a cut of just its letters, made by `npm run fonts` (`scripts/fonts.py`, run with uv) and committed to `src/assets/fonts/`. Read that script's header before changing the wordmark's text or style: the cut and the wordmark must stay in step
  - Layout: every page but a tool's is `src/layouts/Site.astro` (the bar, then one centred column), styled by `src/styles/site.css`. Lists are rows shaped once in `src/lib/rows.ts`. Markdown blocks (`component:buttons`, `component:gallery`, `component:quote`, `component:aside`, Symbols) are rendered in `src/lib/markdown.ts` and described for authors in the content guide
- Archives: old designs live on year subdomains (2020–2023 and 2023a on Vercel; 2025 = the me-6 Vercel project; 2026 = the me-2026 repo as the Cloudflare Worker `me-2026`, deployed from a clone with no D1 or secrets). Every subdomain is proxied through Cloudflare, and the zone's response-header Transform Rule sends `X-Robots-Tag: noindex` on any host but parthkabra.me and www, so only the main site is indexed. When the design changes again, archive the old one on a new year subdomain the same way
- content: the miscfs instance `parthkabra-me` (config and actions tracked here), served at https://mecms.hel.misc.page (tailnet only, also http://hel:8003) by the systemd user service `miscfs@parthkabra-me`. Its content root, `content/miscfs-content/`, is its own git repo (https://github.com/ninest/parthkabra.me-content, private) and is ignored by this one; miscfs commits every save there, and the `git-push` action pushes it
- miscfs source: `../miscfs` (https://github.com/ninest/miscfs) — read its AGENTS.md, GLOSSARY.md and docs/ for how miscfs works
## Agents
- Prefix all commits with the agent's name and model, for example "codex(GPT-6.1-sol): ..." or "claude(opus-5.5): ..."
- Story: if the work involves a story to review, post a link to it when you start and finish working so that it is easier to track work
- Commit after finishing a ticket / unit of work
- Links: give every URL served from this machine as `http://hel:<port>/...` (its Tailscale name), so the user can open it from their phone or laptop. Dev servers use ports 2000–2999; 8000+ is reserved for applications.
