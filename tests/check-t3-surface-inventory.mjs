// Compare the render fixtures' scope with a released T3 source tree.
// A new panel kind or route family needs a paint check before it joins the inventory.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const sourceRoot = process.argv[2];
if (!sourceRoot) throw new Error("Pass the root of a T3 source checkout.");
const web = join(sourceRoot, "apps/web/src");

// Reading panes inherit the workspace lake. Tools which render their own
// content (e.g. terminals, browser pages and source files) still own that fill.
const reviewedPanels = new Set([
  "issue", "pull-request", "pull-requests", "thread", "linked-thread",
  "file", "files", "diff", "terminal", "device", "preview",
]);
const reviewedRoutes = new Set([
  "index", "draft", "new", "linked",                 // conversation
  "settings", "usage",                              // app route modal
  "issues", "pull-requests", "workflows",            // standalone pages
]);

const renderer = readFileSync(join(web, "components/chat/RightPanelSurfaceContent.tsx"), "utf8");
const panelCases = renderer.matchAll(/^\s*case\s+["']([^"']+)["']\s*:/gm);
const panels = new Set(Array.from(panelCases, (match) => match[1]));

const routes = new Set();
for (const name of readdirSync(join(web, "routes"))) {
  // T3's flat file router encodes child routes in dot-separated names.
  // Environment/thread parameter routes share the chat renderer.
  const match = /^_chat\.([^.]+)(?:\.[^.]+)*\.tsx$/.exec(name);
  if (match && !match[1].startsWith("$")) routes.add(match[1]);
}

function check(label, observed, reviewed) {
  if (observed.size === 0) throw new Error(`Could not discover any T3 ${label}. Check the source layout.`);
  const added = [...observed].filter((name) => !reviewed.has(name)).sort();
  if (added.length) {
    console.error(`Unreviewed T3 ${label}: ${added.join(", ")}. Exercise their backgrounds in the render tests.`);
    process.exitCode = 1;
  }
}
check("panel kinds", panels, reviewedPanels);
check("route families", routes, reviewedRoutes);
if (!process.exitCode) console.log(`T3 surface inventory: ${panels.size} panel kinds, ${routes.size} route families covered.`);
