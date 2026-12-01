// Compare a released T3 source tree with the scope of the Aurora render tests.
// Pass the last natively verified T3 tree as a second argument to detect
// changed background utilities and theme hooks on existing reading surfaces.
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

const verifiedRoot = process.argv[3];
if (verifiedRoot) {
  // A new opaque wrapper can hide the lake without adding a route or panel.
  // Compare paint-related tokens, including their counts. Changes in text,
  // other props, and formatting do not need another visual qualification.
  // Paths under apps/web/src. SidebarInset hosts and the shells it carries
  // the lake for are here too: a fill added there would hide that lake.
  const components = [
    "components/preview/PreviewPanelShell", "components/RightPanelTabs", "components/WorkspacePageHeader",
    "components/issue/IssueDetailPanel", "components/issue/IssueDetailGhost", "components/issue/IssueCommentComposer", "components/issue/IssuesPage",
    "components/pullRequest/PullRequestsPage", "components/pullRequest/PullRequestSummaryTab", "components/pullRequest/PullRequestCommentBody",
    "components/workflows/WorkflowsPage", "components/workflows/WorkflowPane", "components/workflows/WorkflowReferences",
    "components/ui/sidebar", "components/ThreadRouteView", "components/NoProjectsHero", "components/NoActiveThreadState",
    "components/HostedEmptyState", "components/onboarding/WelcomePage", "components/promptLinks/NewThreadLinkView",
    "components/chat/LinkedThreadPage", "components/chat/LinkedThreadPane",
    "routes/_chat", "routes/_chat.index", "routes/_chat.new",
  ];
  function paintTokens(root, component) {
    const file = join(root, "apps/web/src", component + ".tsx");
    const code = readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    const patterns = [
      /\bbg-[^\s"'`,;<>}]+/g,
      /\b(?:from|via|to)-background[\w./-]*/g,
      /@container\/[\w-]+/g,
      /\bdata-(?:workspace|right-panel|surface|pull-request-summary|preview-panel|file-breadcrumbs|composer)[\w-]*/g,
      /\bbackground(?:Color|Image)?\s*:[^,}\n]+/g,
      // Hooks the lake selectors key on: the inset slot, workspace areas, chat shells.
      /\bdata-slot="sidebar-inset"/g,
      /\bworkspaceAreaProps\(\s*"[\w-]+"/g,
      /\bdata-chat-(?:canvas|header|column)\b/g,
    ];
    const tokens = patterns.flatMap((pattern) => code.match(pattern) ?? []);
    return tokens.map((token) => token.replace(/\s+/g, "")).sort().join("\n");
  }
  for (const component of components) {
    if (paintTokens(sourceRoot, component) !== paintTokens(verifiedRoot, component)) {
      console.error(`T3 changed background styles or theme hooks in ${component}. Re-run its native paint check and update the verified reference.`);
      process.exitCode = 1;
    }
  }
}

if (!process.exitCode) console.log(`T3 surface inventory: ${panels.size} panel kinds, ${routes.size} route families covered.`);
