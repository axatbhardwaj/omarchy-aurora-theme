#!/usr/bin/env node
// Renders T3 v0.1.13's right workspace panel in Chromium for every surface
// kind, inline, maximized and as a narrow-window sheet, and samples pixels.
// Reading surfaces (issues from any tracker, PRs, Markdown files, linked
// items, side chats, loading, error, empty and unknown future surfaces) must
// show the same lake as the conversation. Diff, terminal, browser, device and
// source views keep their own opaque fill; only the tab bar above them shows
// the lake. Markup is T3's (PanelLayoutControls, ThreadRouteView and surface
// chunks); CSS is pinned from main-Bls2-oNF.css. Set T3_CSS=<main-*.css> to
// render with a full T3 stylesheet instead, and CHROMIUM=<binary> if
// `chromium` is not on PATH.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const theme = JSON.parse(readFileSync(process.argv[2] ?? fileURLToPath(new URL("../t3code.json", import.meta.url)), "utf8"));
const c = theme.colors;
const kebab = (role) => role.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
// A white wallpaper makes the lake one known colour: the crest caps it.
const htmlVars = [...Object.entries(c).map(([role, value]) => `--app-theme-${kebab(role)}:${value}`),
  "--theme-background-image:linear-gradient(#fff,#fff)"].join(";");

const t3Css = readFileSync(
  process.env.T3_CSS ?? new URL("./fixtures/t3-panel-0.1.13.css", import.meta.url),
  "utf8",
);


// --- T3 v0.1.13 markup -------------------------------------------------------
const tabbar = (mode) => `<div class="flex h-[var(--workspace-topbar-height)] min-h-[var(--workspace-topbar-height)] shrink-0 items-center gap-1 pl-2 ${mode === "inline" ? "pr-28" : "pr-3"}" data-right-panel-tabbar="" data-probe="tabbar:right"><div class="flex h-full w-max min-w-full items-center gap-1"><button class="cursor-pointer group/tab flex h-6 max-w-36 shrink-0 items-center gap-0.5 rounded-md pr-2 pl-1.5 text-xs" data-active-tab="true">#7</button></div></div>`;
const section = (title, body, probe = "") => `<section aria-label="${title}" data-pull-request-summary-section=""><div class="sticky top-0 z-10 flex w-full items-center bg-background pr-4" data-probe="${probe || "section-header"}:right"><button class="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-3 text-left text-xs font-medium text-muted-foreground hover:text-foreground"><span>${title}</span></button></div><div class="px-4 pb-4" data-probe="section-body:left">${body}</div></section>`;
const markdown = `<div class="chat-markdown w-full min-w-0"><p>Steps</p><p>See <a href="https://example.com/x">docs</a> and <code>t3 theme</code>.</p><p>a</p><p>b</p><p>c</p><p>d</p><p>e</p><p>f</p><p>g</p><p>h</p></div>`;
// Du: long bodies collapse at 240px behind a from-background fade.
const collapsed = `<div class="min-w-0"><div class="relative max-h-[240px] overflow-hidden"><div>${markdown}</div><div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background to-transparent" data-probe="fade:bottom-right"></div></div></div>`;
const composer = (readOnly) => `<div class="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-3"><div data-slot="composer-shell" class="pointer-events-auto"><div data-slot="composer-host" data-composer-probe=""><form class="relative z-10 flex flex-col"><textarea rows="2" class="field-sizing-content max-h-64 min-h-[2lh] w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-base text-foreground outline-none wrap-anywhere placeholder:text-muted-foreground/70 disabled:opacity-64 sm:text-sm" placeholder="${readOnly ? "You cannot comment here." : "Leave a comment"}"${readOnly ? " disabled" : ""}></textarea></form></div></div></div>`;
// Ed: issue detail for every tracker (GitHub, GitLab, Linear, ...).
const issue = (readOnly) => `<div class="relative flex h-full min-h-0 flex-col"><div class="min-h-0 flex-1 overflow-y-auto" data-pull-request-summary-scroll="true"><div class="px-4 pt-2.5"><h2 class="min-w-0 flex-1 text-base font-semibold leading-snug">Title</h2></div>${section("Description", collapsed)}${section("Activity", `<div class="flex flex-col gap-3"><article class="flex flex-col gap-2 rounded-lg border border-border/60 p-3"><h3>c</h3></article></div>`, "activity-header")}</div>${composer(readOnly)}</div>`;
const filePreview = (body) => `<div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"><div data-surface-subheader="" class="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2"><span data-file-breadcrumbs="">docs/a</span></div><div class="flex min-h-0 flex-1 flex-col" data-probe="body:left"><div class="px-6">${body}</div></div></div>`;
const skeleton = (cls) => `<span aria-hidden="true" class="block h-3 rounded bg-muted-foreground/15 ${cls}"></span>`;
const surfaces = {
  // Reading surfaces: the panel lake must show.
  issue: { read: true, html: issue(false) },
  "issue-read-only": { read: true, html: issue(true) },
  "issue-loading": { read: true, html: `<div role="status" class="scrollbar-gutter-both flex h-full min-h-0 flex-col gap-4 overflow-hidden px-4 pt-3 pb-4 motion-safe:animate-skeleton" data-probe="body:left"><div class="flex h-7 items-center gap-2">${skeleton("size-4 rounded-full")}${skeleton("w-12")}</div>${skeleton("h-5 w-3/4")}</div>` },
  // au: issue or PR before the tracker capability is known.
  "capability-loading": { read: true, html: `<div class="flex h-full min-h-0 flex-col overflow-hidden bg-background motion-safe:animate-skeleton" role="status"><div class="@container/pr-header grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 border-b border-border/60"><div class="pl-4 grid h-7 min-w-0 items-center overflow-hidden">${skeleton("w-24")}</div></div><div data-workspace-focus-default="" class="min-h-0 flex-1 overflow-hidden outline-none" data-probe="body:left"><section><div class="sticky top-0 z-10 flex w-full items-center bg-background pr-4" data-probe="pr-header:right"><div class="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-3 text-left text-xs font-medium text-muted-foreground"><span>Summary</span></div></div></section></div></div>` },
  // hd over Empty: tracker errors and unsupported trackers.
  "issue-error": { read: true, html: `<div data-slot="empty" class="flex min-w-0 flex-1 flex-col items-center justify-center gap-6 text-balance p-6 text-center md:p-12 scrollbar-gutter-both min-h-0 justify-center-safe overflow-y-auto [&>*]:shrink-0" data-probe="body:left"><div data-slot="empty-header"><div data-slot="empty-title">Could not load</div></div><div class="flex flex-wrap justify-center gap-2"><button>Retry</button></div></div>` },
  "linked-items": { read: true, html: `<div class="flex h-full min-h-0 flex-col" data-probe="body:left"><div class="min-h-0 flex-1 overscroll-contain p-1.5"><div class="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-sm hover:bg-muted/60">#7</div></div><footer class="flex items-center justify-between border-t border-border/60 px-2 py-1.5 text-2xs text-muted-foreground"><span>1</span></footer></div>` },
  "side-chat": { read: true, html: `<div class="flex h-full min-h-0 flex-col" data-side-chat-pane="t" data-probe="body:left"><div class="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-1 pl-3"><span class="min-w-0 flex-1 truncate text-xs font-medium">Side chat</span></div><p class="p-3 text-xs text-muted-foreground">Ask</p></div>` },
  // No active surface: T3's launcher; and any surface T3 adds later.
  launcher: { read: true, html: `<div class="w-full max-w-xs py-6" data-probe="body:left"><h3 class="mb-3 text-center font-medium text-foreground text-sm">Open</h3></div>` },
  "unknown-surface": { read: true, html: `<div class="flex h-full min-h-0 flex-col" data-probe="body:left"></div>` },
  // ym: pull request detail.
  "pull-request": { read: true, html: `<div class="relative flex h-full min-h-0 w-full flex-col bg-background"><div class="@container/pr-header grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 border-b border-border/60"><div class="pl-4">PR</div></div><div class="min-h-0 flex-1 overflow-y-auto" data-pull-request-summary-scroll="true">${section("Summary", "<p>Body</p>")}</div></div>` },
  // File preview: its viewer root repeats the canvas under the breadcrumbs.
  "markdown-file": { read: true, html: filePreview(markdown) },
  // Surfaces with their own content background keep T3's opaque root.
  diff: { read: false, html: `<div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background" data-probe="body:left"><div class="shrink-0 border-b border-border/70 bg-muted/40 px-3 py-1.5 text-2xs text-muted-foreground">src/a.js</div></div>` },
  terminal: { read: false, html: `<div class="relative flex min-w-0 flex-col overflow-hidden bg-background" style="flex:1" data-probe="body:left"></div>` },
  browser: { read: false, html: `<div class="flex min-h-0 flex-1 flex-col bg-background"><div class="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2" data-probe="body:right">https://example.com</div><iframe title="page" srcdoc="&lt;body style='margin:0;background:#fff'&gt;" style="flex:1;border:0" data-probe="page:left"></iframe></div>` },
  "source-file": { read: false, html: filePreview("<pre>let a = 1</pre>") },
  device: { read: false, html: `<div class="flex min-h-0 flex-col border-border bg-background text-sm" style="flex:1" data-probe="body:left"></div>` },
};

// ec: the panel shell; T3 wraps it in a sheet on narrow windows.
const shell = (mode, html) => {
  const layout = { inline: "shrink-0 border-l border-border", maximized: "flex-1", sheet: "w-full" }[mode];
  return `<div data-workspace-area="panel" data-workspace-order="4" aria-label="Workspace panel" role="region" tabindex="-1" class="relative flex h-full min-h-0 min-w-0 max-w-full flex-col self-stretch bg-background ${layout}"${mode === "inline" ? ' style="width:380px"' : ""} data-preview-panel-mode="${mode === "sheet" ? "sheet" : "inline"}" data-preview-panel-maximized="${mode === "maximized"}"><div class="h-full min-h-0 w-full"><div class="flex h-full min-h-0 min-w-0 flex-col">${tabbar(mode === "sheet" ? "sheet" : "inline")}<div class="flex min-h-0 flex-1 flex-col" data-right-panel-surface-content="">${html}</div></div></div></div>`;
};
const conversation = `<div data-workspace-area="conversation" class="relative flex min-h-0 min-w-0 flex-1 flex-col" data-probe="conversation:left"></div>`;
const tile = (mode, html) => {
  if (mode === "maximized") return shell(mode, html);
  if (mode === "inline") return conversation + shell(mode, html);
  return `${conversation}<div data-slot="sheet-backdrop" class="fixed inset-0 z-(--z-sheet) bg-background/60 backdrop-blur-xs"></div><div data-slot="sheet-viewport" class="fixed inset-0 z-(--z-sheet) flex justify-end"><div data-slot="sheet-popup" class="relative flex max-h-full min-h-0 w-full min-w-0 flex-col bg-popover text-popover-foreground col-start-2 w-[min(42vw,28rem)] min-w-80 max-w-[28rem] border-s">${shell(mode, html)}</div></div>`;
};

const [tileW, tileH, cols] = [760, 440, 4];
const names = Object.keys(surfaces);
const rows = Math.ceil(names.length / cols);
const page = (mode) => `<!doctype html><html data-theme-id="aurora" class="dark" style="${htmlVars}">
<head><meta charset="utf-8"><style>${t3Css}</style><style id="aurora">${theme.css}</style>
<style>body{margin:0}.tile{position:absolute;display:flex;overflow:hidden;transform:translateZ(0);width:${tileW}px;height:${tileH}px}</style></head>
<body>${names.map((name, i) => `<div class="tile" data-tile="${name}" style="left:${(i % cols) * tileW}px;top:${Math.floor(i / cols) * tileH}px">${tile(mode, surfaces[name].html)}</div>`).join("")}
<pre id="result" hidden>pending</pre>
<script>
const probes = [];
for (const el of document.querySelectorAll("[data-probe]")) {
  const tile = el.closest("[data-tile]").dataset.tile;
  const [name, edge] = el.dataset.probe.split(":");
  const r = el.getBoundingClientRect();
  if (r.width < 12 || r.height < 4) { probes.push({ tile, name, error: "collapsed" }); continue; }
  const x = Math.round(edge.includes("left") ? r.left + 6 : r.right - 6);
  const y = Math.round(edge.includes("bottom") ? r.bottom - 1 : r.top + Math.min(r.height / 2, 40));
  probes.push({ tile, name, x, y });
}
const composers = [...document.querySelectorAll("[data-composer-probe]")].map((el) => ({
  tile: el.closest("[data-tile]").dataset.tile,
  background: getComputedStyle(el).backgroundColor,
  disabled: el.querySelector("textarea").disabled,
}));
document.getElementById("result").textContent = JSON.stringify({ probes, composers });
</script></body></html>`;

// Minimal decoder for Chromium's 8-bit, non-interlaced RGB/RGBA screenshots.
function decodePng(buf) {
  let width, height, channels;
  const idat = [];
  for (let at = 8; at < buf.length;) {
    const size = buf.readUInt32BE(at), type = buf.toString("ascii", at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      [width, height, channels] = [body.readUInt32BE(0), body.readUInt32BE(4), { 2: 3, 6: 4 }[body[9]]];
      if (body[8] !== 8 || !channels || body[12] !== 0) throw new Error("unsupported screenshot PNG");
    }
    if (type === "IDAT") idat.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= channels ? data[y * stride + x - channels] : 0, b = y ? data[(y - 1) * stride + x] : 0;
      const d = x >= channels && y ? data[(y - 1) * stride + x - channels] : 0;
      const p = a + b - d, [pa, pb, pd] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - d)];
      data[y * stride + x] = v + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pd ? a : pb <= pd ? b : d][filter];
    }
  }
  return { width, height, at: (x, y) => [0, 1, 2].map((k) => data[y * stride + x * channels + k]) };
}

const modes = ["inline", "maximized", "sheet"];
const dir = await mkdtemp(join(tmpdir(), "aurora-panel-"));
const renders = {};
try {
  const size = `--window-size=${cols * tileW},${rows * tileH}`;
  const chromium = (...args) => execFileSync(process.env.CHROMIUM ?? "chromium", [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-background-networking", "--hide-scrollbars",
    `--user-data-dir=${join(dir, "profile")}`, "--virtual-time-budget=3000", size, ...args,
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60_000 });
  for (const mode of modes) {
    const fixture = join(dir, `${mode}.html`), png = join(dir, `${mode}.png`);
    await writeFile(fixture, page(mode));
    const dom = chromium("--dump-dom", pathToFileURL(fixture).href);
    const result = JSON.parse(dom.match(/<pre id="result" hidden="">([^<]*)<\/pre>/)?.[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"') ?? "{}");
    chromium(`--screenshot=${png}`, pathToFileURL(fixture).href);
    renders[mode] = { ...result, shot: decodePng(readFileSync(png)) };
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}

// Expected lake: the crest caps the white wallpaper, then the pane scrim and
// glass tint (both lake ink) sit over it. Section headers add 30% ink; the
// collapsed-comment fade ends in its own ink.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hexOf = (v) => `#${v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
const ink = [10, 16, 13];
const over = (top, a, under) => top.map((v, i) => a * v + (1 - a) * under[i]);
const css = theme.css.replace(/\/\*[\s\S]*?\*\//g, "");
const crest = css.match(/--aurora-crest:\s*linear-gradient\((#[0-9a-f]{6}),/i)?.[1];
const alpha = (name) => Number(css.match(new RegExp(`--aurora-${name}:\\s*linear-gradient\\(rgb\\(10 16 13 \\/ (\\d+)%\\)`))?.[1]) / 100;
const failures = [];
if (!crest || !(alpha("pane") > 0)) throw new Error("cannot derive the lake from --aurora-crest and --aurora-pane");
const lake = over(ink, alpha("pane"), over(ink, alpha("glass") || 0, hex(crest)));
const canvas = hex(c.canvas);
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

for (const mode of modes) {
  const { probes = [], composers = [], shot } = renders[mode];
  if (probes.length === 0) failures.push(`${mode}: panel fixture did not render`);
  const seen = new Set();
  for (const p of probes) {
    const where = `${mode} ${p.tile} ${p.name}`;
    seen.add(p.tile);
    if (p.error) { failures.push(`${where}: ${p.error}`); continue; }
    const got = shot.at(p.x, p.y);
    if (p.name === "conversation" && mode === "sheet") continue;
    const own = !surfaces[p.tile].read && !["tabbar", "conversation", "page"].includes(p.name);
    const want = p.name === "page" ? [255, 255, 255]
      : own ? canvas
      : ["section-header", "activity-header", "pr-header"].includes(p.name) ? over(ink, 0.3, lake)
      : p.name === "fade" ? null
      : lake;
    if (p.name === "fade") {
      // The fade's last row: lake ink, darker than the lake, never the canvas.
      if (near(got, canvas, 3) || !(got[1] < lake[1] - 4 && got[1] > canvas[1] + 2)) {
        failures.push(`${where}: collapsed-comment fade ends in ${hexOf(got)}, not lake ink over ${hexOf(lake)}`);
      }
    } else if (!near(got, want, 4)) {
      const label = own ? "its own canvas" : p.name === "page" ? "the page" : "the panel lake";
      failures.push(`${where}: ${hexOf(got)} at ${p.x},${p.y} should show ${label} ${hexOf(want)}`);
    }
  }
  for (const name of names) if (!seen.has(name)) failures.push(`${mode} ${name}: no probes rendered`);
  // Read-only and writable comment boxes keep the same Aurora composer glass.
  const fills = new Set(composers.map((x) => x.background));
  if (composers.length !== 2 || !composers.some((x) => x.disabled) || fills.size !== 1 || ![...fills][0].startsWith("rgba(10, 16, 13")) {
    failures.push(`${mode}: issue comment box must keep Aurora's composer glass when read-only (${[...fills].join(", ")})`);
  }
}

if (failures.length > 0) {
  console.error(`t3code.json panel: ${failures.length} failure(s)`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`t3code.json panel: ok (${names.length} surfaces x ${modes.length} layouts)`);
