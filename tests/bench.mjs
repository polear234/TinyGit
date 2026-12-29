// tgit benchmark: incremental content-addressed snapshots vs naive full-copy snapshots.
// Run from the tinygit directory (uses the compiled CBE executable):
//   node tests/bench.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = process.env.TGIT_EXE || path.join(root, "tgit.exe");
const tmpRoot = path.join(root, "tests", "tmp-bench");
const repoDir = path.join(tmpRoot, "repo");
const home = path.join(tmpRoot, "home");
const naiveRoot = path.join(tmpRoot, "naive");
const snapshots = 12;
const filesPerDir = 10;
const dirs = 12;

if (!fs.existsSync(exe)) {
  console.error("missing executable: " + exe + " (run: chpp cbe tgit.chpp -o tgit.exe)");
  process.exit(2);
}
fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(repoDir, { recursive: true });
fs.mkdirSync(home, { recursive: true });
fs.mkdirSync(naiveRoot, { recursive: true });

const env = { ...process.env, HOME: home, USERPROFILE: home };
delete env.TGIT_ARGS;
function tgit(args) {
  const r = spawnSync(exe, args, { cwd: repoDir, env, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`tgit ${args.join(" ")} failed: ${r.stdout}${r.stderr}`);
  return r.stdout;
}
function dirBytes(dir) {
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) total += dirBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}
function fileCount(dir) {
  let n = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) n += fileCount(full);
    else n += 1;
  }
  return n;
}
function makeContent(label) {
  let s = "";
  for (let i = 0; i < 8; i++) s += `${label} line ${i} — Chronospp tgit benchmark\n`;
  return s;
}
for (let d = 0; d < dirs; d++) {
  const dir = path.join(repoDir, "d" + d);
  fs.mkdirSync(dir, { recursive: true });
  for (let f = 0; f < filesPerDir; f++) {
    fs.writeFileSync(path.join(dir, "f" + f + ".txt"), makeContent(`d${d}/f${f} v0`));
  }
}
fs.writeFileSync(path.join(repoDir, "big.bin"), Buffer.alloc(256 * 1024, 7));
const totalFiles = dirs * filesPerDir + 1;

tgit(["init"]);
// Measure CLI process startup separately; CBE executables have a fixed startup cost.
const startupTimes = [];
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  tgit(["--version"]);
  startupTimes.push(performance.now() - t0);
}
const tgitTimes = [];
for (let i = 1; i <= snapshots; i++) {
  fs.writeFileSync(path.join(repoDir, "d0", "f0.txt"), makeContent(`d0/f0 v${i}`));
  const t0 = performance.now();
  tgit(["snapshot", "-m", "bench " + i]);
  tgitTimes.push(performance.now() - t0);
}

// Diff after one more edit (hash-based skip of unchanged files).
fs.writeFileSync(path.join(repoDir, "d0", "f0.txt"), makeContent("d0/f0 diff"));
const diffTimes = [];
for (let i = 0; i < 3; i++) {
  const t0 = performance.now();
  tgit(["diff"]);
  diffTimes.push(performance.now() - t0);
}

// Naive baseline: copy the whole working tree into a new directory for each snapshot.
const naiveTimes = [];
for (let i = 1; i <= snapshots; i++) {
  fs.writeFileSync(path.join(repoDir, "d0", "f0.txt"), makeContent(`d0/f0 v${i}`));
  const dest = path.join(naiveRoot, "s" + i);
  const t0 = performance.now();
  fs.cpSync(repoDir, dest, {
    recursive: true,
    filter: (src) => !src.includes(`${path.sep}.tgit`),
  });
  naiveTimes.push(performance.now() - t0);
}

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => {
  const b = [...a].sort((x, y) => x - y);
  return b[Math.floor(b.length / 2)];
};
const tgitAvg = avg(tgitTimes);
const startupAvg = avg(startupTimes);
const naiveAvg = avg(naiveTimes);
const tgitNetAvg = Math.max(0.1, tgitAvg - startupAvg);
const tgitBytes = dirBytes(path.join(repoDir, ".tgit"));
const naiveBytes = dirBytes(naiveRoot);
const result = {
  files: totalFiles,
  snapshots,
  changed_files_per_snapshot: 1,
  tgit_snapshot_ms_avg: +tgitAvg.toFixed(1),
  tgit_snapshot_ms_median: +median(tgitTimes).toFixed(1),
  tgit_cli_startup_ms_avg: +startupAvg.toFixed(1),
  tgit_snapshot_ms_net_avg: +tgitNetAvg.toFixed(1),
  naive_copy_ms_avg: +naiveAvg.toFixed(1),
  naive_copy_ms_median: +median(naiveTimes).toFixed(1),
  tgit_diff_ms_avg: +avg(diffTimes).toFixed(1),
  tgit_store_bytes: tgitBytes,
  naive_store_bytes: naiveBytes,
  storage_ratio_naive_over_tgit: +(naiveBytes / Math.max(1, tgitBytes)).toFixed(2),
  time_ratio_naive_over_tgit: +(naiveAvg / Math.max(0.01, tgitAvg)).toFixed(2),
  time_ratio_naive_over_tgit_net: +(naiveAvg / tgitNetAvg).toFixed(2),
};
console.log(JSON.stringify(result, null, 2));
if (result.storage_ratio_naive_over_tgit < 2) {
  console.error("FAIL bench: incremental object store should be much smaller than full copies");
  process.exitCode = 1;
} else {
  console.log(`PASS tgit bench: ${snapshots} snapshots of ${totalFiles} files with 1 changed file each; object store is ${result.storage_ratio_naive_over_tgit}x smaller than naive full copies`);
}
try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
