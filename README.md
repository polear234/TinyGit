<h1 align="center">TinyGit</h1>

<p align="center">
  <strong>TinyGit：给 Chronospp 工作目录用的轻量快照版本控制，带 gh-proxy.com 加速克隆。</strong>
</p>

<p align="center">
  TinyGit · 轻量快照版本控制
</p>

---

## What is TinyGit?

TinyGit（命令行 `tgit`）是一个内容寻址的快照版本控制工具。它把工作目录里的每个文件按 SHA-256 存成对象，用快照记录“路径 → 内容哈希”的映射，再通过分支引用切换历史。没有暂存区，也不要求目录已经是 Git 仓库。

后端用 Chronospp 编写；仓库附带编译好的 Windows 原生二进制 `tgit.exe`，同时支持解释器路径。远程克隆走 GitHub API 与 raw 文件下载，并可选经过 `gh-proxy.com` 加速。

## Features

- **内容寻址快照** — 相同内容只保存一份对象；后续快照只为新内容写对象，重复文件自动去重。
- **分支与检出** — `branch` 创建/列出/删除分支，`checkout` 切换分支或快照，`checkout -b` 从任意快照新建分支。
- **可读 diff** — 工作区对 HEAD 或任意两个快照做文件级与文本行级 diff；未变化的文件按哈希跳过，不读取内容。
- **分支/快照比较** — `tgit compare <revA> [revB]` 汇总两个修订之间的新增、删除、修改文件，并给出文本行数增删统计；省略 `revB` 时与 `HEAD` 比较。
- **合并与冲突提示** — `tgit merge <branch|rev>` 支持快进合并与文件级三方合并：不同文件各自修改可自动合并并生成带两个父快照的合并提交；同一文件两边改成不同内容时报告 `merge conflict` 且不改动工作区/分支引用。
- **完整日志** — `log`、`show`、`files` 查看当前分支历史、快照元数据和文件清单。
- **克隆 GitHub 仓库** — `clone` 通过 GitHub API 读取目录树并下载 blob；`--branch` 可指定分支。
- **gh-proxy.com 加速开关** — `--enable-proxy` / `--disable-proxy` 持久化开关，`--proxy-status` 查看状态，`--resolve-url` 查看实际使用的 URL。
- **根目录 `.gitignore`** — 读取工作目录根部的 `.gitignore`，支持 `#` 注释、空行、`!` 取反、前导 `/` 锚定、尾部 `/` 仅目录、`*`、`**`、`?`；忽略规则同时作用于 `status`、`snapshot` 和 `diff`。
- **面向性能的实现** — 每个新对象只读取一次文件；快照清单使用紧凑 JSON；检出时跳过内容相同的文件；diff 只加载发生变化的文件。

## Usage

Releases 提供 Windows `tgit.exe`、Windows MSI（自动写 PATH）与 Linux amd64/arm64 的 `.deb`（`tgit` 命令安装到 `/usr/local/bin`，已在 PATH）和 `.tar.gz`；解释器模式需要先安装 [Chronospp](https://github.com/polear234/chronospp) 的 `chpp`：

```powershell
# 初始化当前目录
.\tgit.exe init

# 查看状态并创建快照
.\tgit.exe status
.\tgit.exe snapshot -m "first commit"

# 历史与差异
.\tgit.exe log --oneline
.\tgit.exe diff
.\tgit.exe diff main feature
.\tgit.exe compare main feature
.\tgit.exe compare <snapshot-a> <snapshot-b>

# 分支
.\tgit.exe branch feature
.\tgit.exe checkout feature
.\tgit.exe merge main
.\tgit.exe checkout main
.\tgit.exe checkout -b hotfix <snapshot-id>
```

直接运行源码（解释器不会把额外参数传给脚本，用 `TGIT_ARGS` 传入参数）：

```bash
TGIT_ARGS="init" chpp run tgit.chpp
TGIT_ARGS="snapshot -m first" chpp run tgit.chpp
```

### Commands

| 命令 | 说明 |
|---|---|
| `tgit init` | 在当前目录创建 `.tgit/` |
| `tgit status` | 对比工作区与 HEAD 快照 |
| `tgit snapshot [-m message]` / `tgit commit ...` | 创建快照并移动当前分支引用 |
| `tgit log [--oneline] [-n N]` | 查看当前分支历史 |
| `tgit show [rev]` | 查看快照元数据与文件清单 |
| `tgit files [rev]` | 列出快照中的文件 |
| `tgit diff [rev] [rev2]` | 工作区对快照，或两个快照之间的差异 |
| `tgit compare <revA> [revB]` | 两个修订之间的文件增删改摘要与文本行数统计（默认与 HEAD 比较） |
| `tgit merge <branch\|rev>` | 快进合并或文件级三方合并；冲突时列出冲突文件并失败，不修改工作区与引用 |
| `tgit checkout <branch\|snapshot>` | 切换分支，或分离 HEAD 到快照 |
| `tgit checkout -b <branch> [start]` | 从 `start`（默认 HEAD）新建分支并切换 |
| `tgit branch [name \| -d name]` | 列出、创建或删除分支 |
| `tgit clone <github-url> [dir] [--branch <name>]` | 克隆 GitHub 仓库并初始化 tgit 历史 |

快照 id、分支名或 id 前缀都可以作为 `rev` 使用。

## Proxy acceleration

TinyGit 默认不启用代理。开启后，克隆 GitHub 仓库时的 API 请求与 raw 文件下载都会在完整 URL 前加上 `https://gh-proxy.com/`：

```powershell
.\tgit.exe --enable-proxy
.\tgit.exe --proxy-status
.\tgit.exe --disable-proxy
.\tgit.exe --resolve-url https://github.com/polear234/chronospp
```

开关保存在 `~/.tgit/config.json`。相关环境变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `TGIT_PROXY_BASE` | `https://gh-proxy.com/` | 代理前缀，测试或自建代理时覆盖 |
| `TGIT_API_BASE` | `https://api.github.com` | GitHub API 基础地址 |
| `TGIT_RAW_BASE` | `https://raw.githubusercontent.com` | raw 文件基础地址 |

## Build

```bash
# 需要 chpp（Chronospp 命令行工具）
chpp cbe tgit.chpp -o tgit.exe

# 运行测试与基准
node tests/smoke.mjs
TGIT_MODE=interpreter node tests/smoke.mjs
node tests/bench.mjs
```

发布由 GitHub Actions 在 tag 推送时构建：Windows job 生成 `tgit.exe`、`tgit-<版本>-windows-amd64.msi` 与 portable `.zip`，Linux job 在 amd64/arm64 runner 上生成 `tgit_<版本>_amd64.deb` / `_arm64.deb`、`tgit-<版本>-linux-<arch>.tar.gz` 与独立二进制；两个平台都会跑 CBE 和解释器 smoke。

`tests/smoke.mjs` 使用本地 HTTP 服务器模拟 GitHub API 与 raw 下载，覆盖 init/status/snapshot/log/show/files/diff/compare/branch/checkout/分离 HEAD/合并（快进、三方合并、冲突）/错误路径/代理开关/克隆，以及根目录 `.gitignore` 的模式、取反、锚定、目录和 `**` 匹配；不访问真实网络。

### Performance

`tests/bench.mjs` 在 121 个文件、12 次快照（每次只改 1 个文件）的场景下对比“增量内容寻址快照”和“每次整目录复制”的朴素基线。一次实测结果：

- **快照耗时（扣除 CLI 启动）**：TinyGit 平均约 **65 ms**，朴素整目录复制约 **134 ms**，约 **2.06×** 更快
- **磁盘占用**：`.tgit` 约 **427 KB**，朴素基线约 **3.67 MB**，节省约 **8.58×**

数值随机器变化；基准脚本只断言磁盘占用比例，并输出完整计时明细。

## Known boundaries

- 这是快照版本控制，不是 Git 兼容实现：没有暂存区、合并、rebase、push/pull 或 Git 对象格式互操作。
- `clone` 通过 GitHub API 拉取目录树与 raw 文件，未认证 API 有速率限制；大型仓库可能触发截断保护或较慢。
- 固定忽略 `.tgit`、`.git`、`node_modules`、`.webview2`、`__pycache__`、`dist`、`build`、`target`、`.cache` 与 `.DS_Store`、`Thumbs.db`；这些名称不会被 `.gitignore` 的 `!` 规则重新包含。
- `.gitignore` 只读取仓库根目录，子目录里的 `.gitignore` 不生效；只支持 `*`、`**`、`?`、前导 `/`、尾部 `/`、`!`、注释和空行，不解析转义字符和 `[...]` 字符类。
- 大于 16 MB 的单个文件会被跳过并打印警告。
- `checkout` 恢复快照中的已跟踪文件并移除当前快照中已不存在于目标快照的文件；未跟踪文件会保留。
- 行级 diff 使用公共前后缀裁剪后输出增删行，不是最小编辑脚本；二进制文件只报告不同。
- `compare` 的文本行数统计同样基于公共前后缀裁剪，不计算最小编辑距离；二进制文件标记为 `(binary)`，只比较快照/分支，不直接比较工作区（用 `diff`）。
- `merge` 是文件级三方合并：同一文件两边都修改（即使修改不同行）一律视为冲突，不提供行级自动合并或 `merge --abort`；冲突时直接失败，工作区和分支引用保持原样。
- 合并提交记录 `parent`（当前分支旧快照）与 `mergeParent`（被合并快照），`show` 会显示 `Merge:`；`log` 只沿第一父快照回溯历史。
- 当前仓库仍附带 Windows `tgit.exe`；Linux 请用 Releases 的 `.deb` / `.tar.gz`，或自行执行 `chpp cbe tgit.chpp -o tgit`（参数读取走 `/proc/self/cmdline`）。

## License

[MIT](LICENSE) — 你可以使用、修改和分发这个项目，保留版权与许可声明即可。

---

<p align="center">
  Built by <a href="https://github.com/polear234">@polear234</a>
</p>
