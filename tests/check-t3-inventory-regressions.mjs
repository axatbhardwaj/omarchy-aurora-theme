// Verify that the daily check detects selector changes even if the same set
// of paint utilities and hooks still occurs somewhere in each component.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const release = process.argv[2];
if (!release) throw new Error("Pass the root of the verified T3 source tree.");
const checker = fileURLToPath(new URL("./check-t3-surface-inventory.mjs", import.meta.url));
const changes = [
  {
    component: "pullRequest/PullRequestSummaryTab",
    before: '<section data-pull-request-summary-section=""><div className="sticky bg-background" /></section>',
    after: '<section><div data-pull-request-summary-section="" className="sticky bg-background" /></section>',
  },
  {
    component: "issue/IssuesPage",
    before: '<SidebarInset><div><div className="bg-background"><header /></div></div></SidebarInset>',
    after: '<SidebarInset><div className="contents"><div><div className="bg-background"><header /></div></div></div></SidebarInset>',
  },
  {
    component: "pullRequest/PullRequestDetailPanel",
    before: '<div className="bg-background"><header className="@container/pr-header" /></div>',
    after: '<div className="bg-card"><header className="@container/pr-header" /></div>',
  },
  {
    component: "pullRequest/PullRequestsPage",
    before: '<div className="flex bg-background"><header /></div>',
    after: '<div className="flex md:bg-background"><header /></div>',
  },
  {
    component: "workflows/WorkflowReferences",
    before: '<div className="sticky bg-background" />',
    after: '<div className="md:sticky bg-background" />',
  },
  {
    component: "issue/IssueDetailPanel",
    before: '(() => { const fade = "from-background"; return <div className={fade} />; })()',
    after: '(() => { const fade = "hover:from-background"; return <div className={fade} />; })()',
  },
];
const copyEdit = {
  component: "WorkspacePageHeader",
  before: '<header className="bg-background">Issues</header>',
  after: "<header title='Tracker' className='bg-background'>Project issues</header>",
};

const scratch = mkdtempSync(join(tmpdir(), "aurora-inventory-"));
try {
  for (const version of ["before", "after"]) {
    const web = join(scratch, version, "apps/web/src");
    cpSync(join(release, "apps/web/src"), web, { recursive: true });
    for (const fixture of [...changes, copyEdit]) {
      writeFileSync(join(web, "components", fixture.component + ".tsx"),
        `export default function Fixture() { return (${fixture[version]}); }\n`);
    }
  }
  const result = spawnSync(process.execPath,
    [checker, join(scratch, "after"), join(scratch, "before")], { encoding: "utf8" });
  if (result.error) throw result.error;
  assert.equal(result.status, 1, `Expected the inventory to reject the changed layouts.\n${result.stderr}`);
  const reported = [...result.stderr.matchAll(/in components\/([\w/]+)\./g)].map((match) => match[1]).sort();
  assert.deepEqual(reported, changes.map(({ component }) => component).sort(), result.stderr);
  console.log(`T3 inventory regression checks passed: ${changes.length} selector changes rejected and copy-only control accepted.`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
