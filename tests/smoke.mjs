// tgit smoke test: local snapshots/diff/checkout/branch plus proxy clone via a local HTTP server.
// Run from the tinygit directory:
//   node tests/smoke.mjs
//   TGIT_MODE=interpreter node tests/smoke.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.env.TGIT_MODE || "cbe";
const exe = process.env.APP_EXE || path.join(root, process.platform === "win32" ? "tgit.exe" : "tgit");
const chpp = process.env.CHPP || path.resolve(root, "../../chronos/chpp.exe");
const script = path.join(root, "tgit.chpp");
const tmpRoot = path.join(root, "tests", "tmp-" + mode);
const home = path.join(tmpRoot, "home");
const repoDir = path.join(tmpRoot, "repo");
const cloneRoot = path.join(tmpRoot, "clones");

if (mode === "cbe" && !fs.existsSync(exe)) {
  console.error(`missing executable: ${exe} (run: chpp cbe tgit.chpp -o tgit.exe)`);
  process.exit(2);
}
if (mode === "interpreter" && !fs.existsSync(chpp)) {
  console.error(`missing chpp: ${chpp}`);
  process.exit(2);
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(repoDir, { recursive: true });
fs.mkdirSync(home, { recursive: true });
fs.mkdirSync(cloneRoot, { recursive: true });

function quoteArg(s) {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(s)) return s;
  return '"' + String(s).replace(/"/g, '\\"') + '"';
}
function run(args, opts = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...(opts.env || {}) };
  if (mode === "interpreter") {
    env.TGIT_ARGS = args.map(quoteArg).join(" ");
    return spawnSyncResult(chpp, ["run", script], env, opts.cwd || tmpRoot);
  }
  delete env.TGIT_ARGS;
  return spawnSyncResult(exe, args, env, opts.cwd || tmpRoot);
}
function spawnSyncResult(cmd, args, env, cwd) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => { out += b.toString(); });
    child.stderr.on("data", (b) => { err += b.toString(); });
    child.on("close", (code) => resolve({ code, out, err, all: out + err }));
    child.on("error", (e) => resolve({ code: -1, out, err: err + String(e), all: out + err }));
  });
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function ok(r, label) {
  assert(r.code === 0, `${label} failed (exit ${r.code}):\n${r.all}`);
  return r.all;
}
function fail(r, label, needle) {
  assert(r.code !== 0, `${label} should fail:\n${r.all}`);
  assert(r.all.includes(needle), `${label} missing error '${needle}':\n${r.all}`);
}
function file(rel) {
  return path.join(repoDir, rel);
}
function read(rel) {
  return fs.readFileSync(file(rel), "utf8");
}
function write(rel, text) {
  fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
  fs.writeFileSync(file(rel), text);
}

const demoMeta = { name: "demo-repo", default_branch: "main" };
const demoTree = {
  truncated: false,
  tree: [
    { path: "README.md", type: "blob", mode: "100644", sha: "a" },
    { path: "index.chpp", type: "blob", mode: "100644", sha: "b" },
    { path: "sub", type: "tree", mode: "040000", sha: "c" },
    { path: "sub/extra.txt", type: "blob", mode: "100644", sha: "d" },
  ],
};
const demoFiles = {
  "README.md": "# demo repo\n",
  "index.chpp": 'print("demo")\n',
  "sub/extra.txt": "extra\n",
};
const server = http.createServer((req, res) => {
  requests.push(req.url);
  const pathOnly = req.url.split("?")[0];
  const json = (obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
    res.end(body);
  };
  if (pathOnly.endsWith("/repos/demo/demo-repo")) return json(demoMeta);
  if (pathOnly.endsWith("/repos/demo/demo-repo/git/trees/main")) return json(demoTree);
  const rawPrefixes = [
    "/https://raw.githubusercontent.com/demo/demo-repo/main/",
    "/raw/demo/demo-repo/main/",
  ];
  for (const prefix of rawPrefixes) {
    if (pathOnly.startsWith(prefix)) {
      const rel = pathOnly.slice(prefix.length);
      if (Object.prototype.hasOwnProperty.call(demoFiles, rel)) {
        const body = demoFiles[rel];
        res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": Buffer.byteLength(body) });
        res.end(body);
        return;
      }
    }
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
});
const requests = [];
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;

try {
  assert(ok(await run(["--version"]), "version").includes("tgit 0.4.0"), "version output mismatch");
  fail(await run(["status"], { cwd: tmpRoot }), "status outside repo", "not a tgit repository");

  ok(await run(["init"], { cwd: repoDir }), "init");
  assert(fs.existsSync(path.join(repoDir, ".tgit", "HEAD")), "init missing HEAD");
  assert(fs.existsSync(path.join(repoDir, ".tgit", "refs", "heads")), "init missing refs");

  write("a.txt", "hello\n");
  write("sub/b.txt", "world\n");
  fs.writeFileSync(file("bin.dat"), Buffer.from([0, 1, 2, 127, 128, 255, 65, 10, 0, 66]));
  write("node_modules/ignored.js", "ignored\n");
  write("dist/ignored.txt", "ignored\n");

  let status = ok(await run(["status"], { cwd: repoDir }), "status before snapshot");
  assert(status.includes("No snapshots yet") && status.includes("added: a.txt") && status.includes("added: sub/b.txt"), "initial status mismatch:\n" + status);
  assert(!status.includes("node_modules/ignored.js") && !status.includes("dist/ignored.txt"), "ignored dirs leaked into status:\n" + status);

  let snap = ok(await run(["snapshot", "-m", "first commit"], { cwd: repoDir }), "snapshot first");
  assert(snap.includes("[main ") && snap.includes("3 files, 3 new objects"), "snapshot first output mismatch:\n" + snap);
  assert(fs.existsSync(path.join(repoDir, ".tgit", "refs", "heads", "main")), "main ref missing");
  const firstId = fs.readFileSync(path.join(repoDir, ".tgit", "refs", "heads", "main"), "utf8").trim();
  assert(/^[0-9a-f]{64}$/.test(firstId), "snapshot id is not sha256: " + firstId);
  const firstSnap = JSON.parse(fs.readFileSync(path.join(repoDir, ".tgit", "snapshots", firstId + ".json"), "utf8"));
  assert(firstSnap.files["a.txt"] === crypto.createHash("sha256").update("hello\n").digest("hex"), "a.txt hash mismatch");
  assert(firstSnap.files["bin.dat"] === crypto.createHash("sha256").update(fs.readFileSync(file("bin.dat"))).digest("hex"), "binary hash mismatch");

  let log = ok(await run(["log", "--oneline"], { cwd: repoDir }), "log first");
  assert(log.includes("first commit") && log.includes(firstId.slice(0, 7)), "log mismatch:\n" + log);
  let shown = ok(await run(["show", "HEAD"], { cwd: repoDir }), "show HEAD");
  assert(shown.includes("a.txt") && shown.includes("bin.dat") && shown.includes("first commit"), "show mismatch:\n" + shown);
  let files = ok(await run(["files"], { cwd: repoDir }), "files");
  assert(files.includes("a.txt") && files.includes("sub/b.txt") && files.includes("bin.dat"), "files mismatch:\n" + files);

  write("a.txt", "hello\nchanged\n");
  write("new.txt", "new file\n");
  fs.rmSync(file("sub/b.txt"));
  status = ok(await run(["status"], { cwd: repoDir }), "status modified");
  assert(status.includes("modified: a.txt") && status.includes("added: new.txt") && status.includes("deleted: sub/b.txt"), "modified status mismatch:\n" + status);
  let diff = ok(await run(["diff"], { cwd: repoDir }), "diff worktree");
  assert(diff.includes("diff --git a/a.txt b/a.txt") && diff.includes("+changed"), "diff modified missing:\n" + diff);
  assert(diff.includes("new file mode 100644") && diff.includes("deleted file mode 100644"), "diff add/delete missing:\n" + diff);

  fs.writeFileSync(file("bin.dat"), Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  diff = ok(await run(["diff"], { cwd: repoDir }), "diff binary");
  assert(diff.includes("Binary files a/bin.dat and b/bin.dat differ"), "binary diff missing:\n" + diff);

  snap = ok(await run(["commit", "-m", "second commit"], { cwd: repoDir }), "commit second");
  assert(snap.includes("[main ") && snap.includes("3 files, 3 new objects"), "second snapshot output mismatch:\n" + snap);
  const secondId = fs.readFileSync(path.join(repoDir, ".tgit", "refs", "heads", "main"), "utf8").trim();
  assert(secondId !== firstId, "second snapshot id should differ");
  log = ok(await run(["log", "--oneline"], { cwd: repoDir }), "log second");
  assert(log.includes("second commit") && log.includes("first commit"), "log history missing:\n" + log);

  // Branches and checkout.
  ok(await run(["branch", "feature"], { cwd: repoDir }), "branch feature");
  let branchList = ok(await run(["branch"], { cwd: repoDir }), "branch list");
  assert(branchList.includes("* main") && branchList.includes("  feature"), "branch list mismatch:\n" + branchList);
  ok(await run(["checkout", "feature"], { cwd: repoDir }), "checkout feature");
  write("feat.txt", "feature only\n");
  ok(await run(["snapshot", "-m", "feature commit"], { cwd: repoDir }), "snapshot feature");
  branchList = ok(await run(["branch"], { cwd: repoDir }), "branch list feature");
  assert(branchList.includes("* feature") && branchList.includes("  main"), "branch current mismatch:\n" + branchList);
  ok(await run(["checkout", "main"], { cwd: repoDir }), "checkout main");
  assert(!fs.existsSync(file("feat.txt")), "feat.txt should be removed on checkout main");
  assert(read("a.txt") === "hello\nchanged\n", "a.txt should match second snapshot");
  assert(fs.readFileSync(file("bin.dat")).length === 10, "bin.dat should match second snapshot");

  ok(await run(["checkout", "-b", "hotfix", firstId], { cwd: repoDir }), "checkout -b hotfix first");
  assert(read("a.txt") === "hello\n", "hotfix should restore first snapshot");
  assert(fs.existsSync(file("sub/b.txt")), "hotfix should restore deleted sub/b.txt");
  assert(!fs.existsSync(file("new.txt")), "hotfix should remove new.txt");
  ok(await run(["snapshot", "-m", "hotfix commit"], { cwd: repoDir }), "snapshot hotfix");
  ok(await run(["checkout", "main"], { cwd: repoDir }), "back to main");
  ok(await run(["branch", "-d", "hotfix"], { cwd: repoDir }), "delete hotfix");
  fail(await run(["branch", "-d", "main"], { cwd: repoDir }), "delete current branch", "cannot delete the current branch");
  fail(await run(["checkout", "no-such-branch"], { cwd: repoDir }), "checkout missing", "unknown revision");
  fail(await run(["branch", "feature"], { cwd: repoDir }), "duplicate branch", "branch already exists");

  // Diff between two snapshots.
  diff = ok(await run(["diff", firstId, secondId], { cwd: repoDir }), "diff snapshots");
  assert(diff.includes("diff --git a/a.txt b/a.txt") && diff.includes("+changed"), "snapshot diff mismatch:\n" + diff);

  // Branch / snapshot comparison summary.
  let compared = ok(await run(["compare", firstId, secondId], { cwd: repoDir }), "compare snapshots");
  assert(compared.includes("added: new.txt (+1)") && compared.includes("removed: sub/b.txt (-1)"), "compare add/remove mismatch:\n" + compared);
  assert(compared.includes("modified: a.txt (+1/-0)") && compared.includes("modified: bin.dat (binary)"), "compare modify mismatch:\n" + compared);
  assert(compared.includes("1 added, 1 removed, 2 modified"), "compare summary mismatch:\n" + compared);
  compared = ok(await run(["compare", "main", "feature"], { cwd: repoDir }), "compare branches");
  assert(compared.includes("added: feat.txt (+1)") && compared.includes("1 added, 0 removed, 0 modified"), "compare branch mismatch:\n" + compared);
  compared = ok(await run(["compare", "feature"], { cwd: repoDir }), "compare default HEAD");
  assert(compared.includes("removed: feat.txt (-1)") && compared.includes("0 added, 1 removed, 0 modified"), "compare default HEAD mismatch:\n" + compared);
  compared = ok(await run(["compare", "main", "main"], { cwd: repoDir }), "compare same rev");
  assert(compared.includes("no changes"), "compare same rev should have no changes:\n" + compared);
  fail(await run(["compare"], { cwd: repoDir }), "compare missing args", "usage: tgit compare");
  fail(await run(["compare", "no-such-branch"], { cwd: repoDir }), "compare unknown rev", "unknown revision");

  // Detached checkout and recovery.
  ok(await run(["checkout", firstId], { cwd: repoDir }), "detached checkout");
  assert(read("a.txt") === "hello\n", "detached checkout content mismatch");
  ok(await run(["checkout", "main"], { cwd: repoDir }), "checkout main from detached");

  // Proxy toggles and URL resolution.
  let proxy = ok(await run(["--proxy-status"]), "proxy status default");
  assert(proxy.includes("gh-proxy acceleration: disabled"), "proxy should default to disabled:\n" + proxy);
  proxy = ok(await run(["--enable-proxy"]), "enable proxy");
  assert(proxy.includes("gh-proxy acceleration: enabled"), "enable proxy output mismatch:\n" + proxy);
  const cfg = JSON.parse(fs.readFileSync(path.join(home, ".tgit", "config.json"), "utf8"));
  assert(cfg.proxy === true, "proxy config not persisted");
  let resolved = ok(await run(["--resolve-url", "https://github.com/demo/demo-repo"]), "resolve url enabled");
  assert(resolved.trim() === "https://gh-proxy.com/https://github.com/demo/demo-repo", "proxy url mismatch:\n" + resolved);
  proxy = ok(await run(["--disable-proxy"]), "disable proxy");
  assert(proxy.includes("gh-proxy acceleration: disabled"), "disable proxy output mismatch:\n" + proxy);
  resolved = ok(await run(["--resolve-url", "https://github.com/demo/demo-repo"]), "resolve url disabled");
  assert(resolved.trim() === "https://github.com/demo/demo-repo", "direct url mismatch:\n" + resolved);

  // Clone through a local stand-in for gh-proxy.com (TGIT_PROXY_BASE override).
  ok(await run(["--enable-proxy"]), "enable proxy for clone");
  const proxyEnv = { TGIT_PROXY_BASE: `http://127.0.0.1:${port}/` };
  let clone = ok(await run(["clone", "https://github.com/demo/demo-repo", "proxied", "--branch", "main"], { cwd: cloneRoot, env: proxyEnv }), "proxy clone");
  assert(clone.includes("Cloned https://github.com/demo/demo-repo") && clone.includes("(3 files)"), "clone output mismatch:\n" + clone);
  const proxiedDir = path.join(cloneRoot, "proxied");
  assert(fs.existsSync(path.join(proxiedDir, "README.md")) && fs.existsSync(path.join(proxiedDir, "index.chpp")) && fs.existsSync(path.join(proxiedDir, "sub", "extra.txt")), "clone files missing");
  assert(fs.existsSync(path.join(proxiedDir, ".tgit", "HEAD")), "clone did not initialize tgit");
  assert(requests.some((u) => u.startsWith("/https://api.github.com/repos/demo/demo-repo")), "proxy API request not observed: " + JSON.stringify(requests));
  assert(requests.some((u) => u.startsWith("/https://raw.githubusercontent.com/demo/demo-repo/main/README.md")), "proxy raw request not observed: " + JSON.stringify(requests));
  const cloneLog = ok(await run(["log", "--oneline"], { cwd: proxiedDir }), "clone log");
  assert(cloneLog.includes("clone https://github.com/demo/demo-repo (main)"), "clone snapshot missing:\n" + cloneLog);
  fail(await run(["clone", "https://github.com/demo/demo-repo", "proxied"], { cwd: cloneRoot, env: proxyEnv }), "clone into non-empty", "destination exists and is not empty");

  // Direct clone works without proxy (API/raw bases pointed at the local server).
  const before = requests.length;
  const directEnv = { TGIT_API_BASE: `http://127.0.0.1:${port}`, TGIT_RAW_BASE: `http://127.0.0.1:${port}/raw` };
  clone = ok(await run(["clone", "https://github.com/demo/demo-repo", "direct", "--branch", "main"], { cwd: cloneRoot, env: directEnv }), "direct clone");
  assert(fs.existsSync(path.join(cloneRoot, "direct", "README.md")), "direct clone files missing");
  assert(requests.slice(before).some((u) => u === "/repos/demo/demo-repo"), "direct API request not observed: " + JSON.stringify(requests.slice(before)));
  assert(requests.slice(before).some((u) => u.startsWith("/raw/demo/demo-repo/main/")), "direct raw request not observed: " + JSON.stringify(requests.slice(before)));
  fail(await run(["clone", "not-a-url"], { cwd: cloneRoot }), "invalid clone url", "invalid GitHub repository URL");

  ok(await run(["--disable-proxy"]), "disable proxy final");
  const finalStatus = ok(await run(["--proxy-status"]), "proxy status final");
  assert(finalStatus.includes("gh-proxy acceleration: disabled"), "final proxy status mismatch:\n" + finalStatus);

  // Root .gitignore support (patterns, negation, directory pruning, anchoring, **).
  const ignoreRepo = path.join(tmpRoot, "ignore-repo");
  const iw = (rel, text) => {
    const p = path.join(ignoreRepo, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
  };
  fs.mkdirSync(ignoreRepo, { recursive: true });
  iw(".gitignore", [
    "# comments and blank lines",
    "*.log",
    "!important.log",
    "/root-only.txt",
    "tmp/",
    "docs/**/draft.md",
    "secret?.txt",
    "cache/*",
    "!cache/keep.txt",
    "**/*.bak",
    "!keep.bak",
    "",
  ].join("\n"));
  for (const p of [
    "app.log", "important.log", "root-only.txt", "sub/root-only.txt",
    "tmp/x.txt", "sub/tmp/x.txt", "docs/a/draft.md", "docs/b/draft.md",
    "docs/draft.md", "docs/a/keep.md", "secret1.txt", "secret10.txt",
    "cache/drop.txt", "cache/keep.txt", "root.bak", "nested/deep/file.bak",
    "nested/deep/keep.bak", "sub/.gitignore", "sub/nested.tmp",
  ]) iw(p, "x\n");
  iw("sub/.gitignore", "*.tmp\n");
  ok(await run(["init"], { cwd: ignoreRepo }), "init ignore repo");
  let ignoreStatus = ok(await run(["status"], { cwd: ignoreRepo }), "status ignore rules");
  const addedLine = (status, p) => status.split(/\r?\n/).some((line) => line.trim() === "added: " + p);
  for (const p of [".gitignore", "important.log", "secret10.txt", "docs/a/keep.md", "cache/keep.txt", "sub/root-only.txt", "nested/deep/keep.bak", "sub/.gitignore", "sub/nested.tmp"]) {
    assert(addedLine(ignoreStatus, p), `ignore rule wrongly excluded ${p}:\n` + ignoreStatus);
  }
  for (const p of ["app.log", "root-only.txt", "tmp/x.txt", "sub/tmp/x.txt", "docs/a/draft.md", "docs/b/draft.md", "docs/draft.md", "secret1.txt", "cache/drop.txt", "root.bak", "nested/deep/file.bak"]) {
    assert(!addedLine(ignoreStatus, p), `ignore rule failed to exclude ${p}:\n` + ignoreStatus);
  }
  ok(await run(["snapshot", "-m", "ignore rules"], { cwd: ignoreRepo }), "snapshot ignore repo");
  const ignoreId = fs.readFileSync(path.join(ignoreRepo, ".tgit", "refs", "heads", "main"), "utf8").trim();
  const ignoreSnap = JSON.parse(fs.readFileSync(path.join(ignoreRepo, ".tgit", "snapshots", ignoreId + ".json"), "utf8"));
  assert(ignoreSnap.files[".gitignore"] && ignoreSnap.files["important.log"] && ignoreSnap.files["docs/a/keep.md"] && ignoreSnap.files["cache/keep.txt"], "ignore snapshot missing included files");
  assert(ignoreSnap.files["app.log"] === undefined && ignoreSnap.files["docs/a/draft.md"] === undefined && ignoreSnap.files["secret1.txt"] === undefined, "ignore snapshot contains excluded files");
  iw("app.log", "changed ignored\n");
  iw("important.log", "changed tracked\n");
  ignoreStatus = ok(await run(["status"], { cwd: ignoreRepo }), "status after ignored change");
  assert(ignoreStatus.includes("modified: important.log") && !ignoreStatus.includes("modified: app.log"), "ignored file should not show as modified:\n" + ignoreStatus);
  const ignoreDiff = ok(await run(["diff"], { cwd: ignoreRepo }), "diff after ignored change");
  assert(ignoreDiff.includes("diff --git a/important.log b/important.log") && !ignoreDiff.includes("app.log"), "ignored file leaked into diff:\n" + ignoreDiff);

  // File-level three-way merge, conflict detection, fast-forward and up-to-date.
  // 别把 merge 的断言改成只看退出码：冲突时不能动工作区和 ref，这才是重点。
  const mergeRepo = path.join(tmpRoot, "merge-repo");
  const mw = (rel, text) => {
    const p = path.join(mergeRepo, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
  };
  const mread = (rel) => fs.readFileSync(path.join(mergeRepo, rel), "utf8");
  const refOf = (name) => fs.readFileSync(path.join(mergeRepo, ".tgit", "refs", "heads", name), "utf8").trim();
  fs.mkdirSync(mergeRepo, { recursive: true });
  mw("base.txt", "base\n");
  mw("shared.txt", "shared\n");
  ok(await run(["init"], { cwd: mergeRepo }), "init merge repo");
  ok(await run(["snapshot", "-m", "base"], { cwd: mergeRepo }), "merge base snapshot");
  ok(await run(["branch", "feature"], { cwd: mergeRepo }), "merge branch feature");
  ok(await run(["checkout", "feature"], { cwd: mergeRepo }), "merge checkout feature");
  mw("shared.txt", "feature\n");
  mw("feat.txt", "feature file\n");
  ok(await run(["snapshot", "-m", "feature work"], { cwd: mergeRepo }), "merge feature snapshot");
  ok(await run(["checkout", "main"], { cwd: mergeRepo }), "merge checkout main");
  mw("base.txt", "main\n");
  mw("main.txt", "main only\n");
  ok(await run(["snapshot", "-m", "main work"], { cwd: mergeRepo }), "merge main snapshot");
  const mainBeforeMerge = refOf("main");
  let mergeOut = ok(await run(["merge", "feature"], { cwd: mergeRepo }), "merge feature into main");
  assert(mergeOut.includes("Merged feature into main (merge commit "), "merge output mismatch:\n" + mergeOut);
  assert(mread("shared.txt") === "feature\n" && mread("base.txt") === "main\n", "merge content mismatch");
  assert(fs.existsSync(path.join(mergeRepo, "feat.txt")) && fs.existsSync(path.join(mergeRepo, "main.txt")), "merge lost added files");
  const mergeId = refOf("main");
  assert(mergeId !== mainBeforeMerge, "merge did not move main ref");
  const mergeSnap = JSON.parse(fs.readFileSync(path.join(mergeRepo, ".tgit", "snapshots", mergeId + ".json"), "utf8"));
  assert(mergeSnap.parent === mainBeforeMerge && mergeSnap.mergeParent && mergeSnap.mergeParent !== mainBeforeMerge, "merge parents missing");
  const mergeShow = ok(await run(["show", "HEAD"], { cwd: mergeRepo }), "show merge snapshot");
  assert(mergeShow.includes("Merge: " + mergeSnap.mergeParent) && mergeShow.includes("merge feature into main"), "merge show output mismatch:\n" + mergeShow);
  // Conflict: both sides change shared.txt differently; no ref/worktree change.
  // 这里以前翻过车——两边都改同一个文件就报冲突，别再偷偷做行级合并了。
  ok(await run(["checkout", "-b", "side"], { cwd: mergeRepo }), "merge checkout side");
  mw("shared.txt", "side\n");
  ok(await run(["snapshot", "-m", "side work"], { cwd: mergeRepo }), "merge side snapshot");
  ok(await run(["checkout", "main"], { cwd: mergeRepo }), "merge back to main");
  mw("shared.txt", "main2\n");
  ok(await run(["snapshot", "-m", "main2"], { cwd: mergeRepo }), "merge main2 snapshot");
  const mainBeforeConflict = refOf("main");
  const conflictResult = await run(["merge", "side"], { cwd: mergeRepo });
  assert(conflictResult.code !== 0 && conflictResult.all.includes("merge conflict: 1 file(s)") && conflictResult.all.includes("conflict: shared.txt"), "merge conflict output mismatch:\n" + conflictResult.all);
  assert(refOf("main") === mainBeforeConflict && mread("shared.txt") === "main2\n", "merge conflict must not change ref or worktree");
  // Fast-forward and up-to-date.
  ok(await run(["branch", "ff"], { cwd: mergeRepo }), "merge branch ff");
  ok(await run(["checkout", "ff"], { cwd: mergeRepo }), "merge checkout ff");
  mw("ff.txt", "fast forward\n");
  ok(await run(["snapshot", "-m", "ff work"], { cwd: mergeRepo }), "merge ff snapshot");
  const ffId = refOf("ff");
  ok(await run(["checkout", "main"], { cwd: mergeRepo }), "merge checkout main for ff");
  mergeOut = ok(await run(["merge", "ff"], { cwd: mergeRepo }), "merge fast-forward");
  assert(mergeOut.includes("Fast-forward ff -> " + ffId.slice(0, 7)), "fast-forward output mismatch:\n" + mergeOut);
  assert(refOf("main") === ffId && mread("ff.txt") === "fast forward\n", "fast-forward did not update ref/worktree");
  mergeOut = ok(await run(["merge", "ff"], { cwd: mergeRepo }), "merge already up to date");
  assert(mergeOut.includes("Already up to date."), "up-to-date output mismatch:\n" + mergeOut);
  fail(await run(["merge"], { cwd: mergeRepo }), "merge missing args", "usage: tgit merge");
  fail(await run(["merge", "no-such-branch"], { cwd: mergeRepo }), "merge unknown rev", "unknown revision");

  console.log(`PASS tgit smoke [${mode}]: version/init/status/snapshot/log/show/files/diff/compare/branch/checkout/detached/errors/proxy-toggle/resolve-url/clone-proxy/clone-direct/gitignore/merge`);
  console.log("repo=" + repoDir + " home=" + home);
} catch (err) {
  console.error("FAIL tgit smoke [" + mode + "]: " + err.message);
  if (err.stack) console.error(err.stack);
  console.error("requests=" + JSON.stringify(requests));
  process.exitCode = 1;
} finally {
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
}
