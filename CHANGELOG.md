# Changelog

## 0.4.0

- 发布流水线：新增 GitHub Actions Release 工作流，tag 推送时构建 Windows amd64 `tgit.exe` 与 MSI（自动写 PATH）、Linux amd64/arm64 `tgit` 二进制、deb（命令安装到 `/usr/local/bin/tgit`）与 tar.gz；Windows/Linux 均运行 CBE 与解释器 smoke。
- 新增 `tgit merge <branch|rev>`：支持已是最新、快进合并、文件级三方合并与合并提交。
- 三方合并基于最近公共祖先，按文件哈希比较本地/远端相对基线的变化；只改一边的文件采用改动方，新增/删除同理；两边改成相同内容直接采用。
- 冲突检测：两边把同一文件改成不同内容（含新增/删除与修改冲突）时列出 `conflict: <path>` 并报 `merge conflict: N file(s)`，不修改工作区与分支引用。
- 合并提交写入 `mergeParent` 字段，`show` 输出 `Merge:`；`log` 沿第一父快照回溯；快进合并只移动当前分支引用并检出目标快照。
- 帮助文本、README、ROADMAP 与根目录进度同步；smoke 测试新增三方合并、冲突不落盘、快进、已是最新和错误路径，CBE 与解释器两种模式通过。
- 版本号提升到 `0.4.0`。

## 0.3.0

- 新增 `tgit compare <revA> [revB]`：比较两个分支/快照，输出新增、删除、修改文件清单与文本行数增删统计；省略 `revB` 时与 `HEAD` 比较。
- 新增 `lineStats` 计算公共前后缀裁剪后的增删行数；二进制文件显示 `(binary)`；无变化输出 `no changes`；支持快照 id 前缀、分支名与 `HEAD` 修订解析。
- 帮助文本、README 命令表与边界说明同步；smoke 测试新增快照比较、分支比较、默认 HEAD、相同修订、缺少参数与未知修订检查，CBE 与解释器两种模式通过。
- 版本号提升到 `0.3.0`。

## 0.2.0

- 新增根目录 `.gitignore` 支持：解析 `#` 注释、空行、`!` 取反、前导 `/` 锚定、尾部 `/` 仅目录、`*`、`**`、`?`；规则按顺序覆盖，后匹配的规则生效。
- 忽略规则统一作用于 `status`、`snapshot`/`commit` 与 `diff` 的工作区扫描；被忽略的目录不会递归进入，固定忽略目录/文件仍然优先。
- 保持快照/检出行为不变：`.gitignore` 自身作为普通文件参与快照；未跟踪文件在 checkout 时仍保留。
- 版本号提升到 `0.2.0`；smoke 测试新增根目录 `.gitignore` 的包含/排除、取反、锚定、`**`、子目录 `.gitignore` 不生效以及忽略文件修改后的 status/diff 检查；CBE 与解释器两种模式通过。
- 文档：README 功能/边界、ROADMAP、CHANGELOG 同步。

## 0.1.0

- 首个里程碑：TinyGit 的命令行二进制命名为 **tgit**，使用 Chronospp 编写，附 Windows CBE 原生构建 `tgit.exe`。
- 新增内容寻址快照：文件按 SHA-256 存入 `.tgit/objects/`，快照元数据存 `.tgit/snapshots/`，分支引用存 `.tgit/refs/heads/`。
- 新增 `init`、`status`、`snapshot`/`commit`、`log`、`show`、`files`、`diff`、`checkout`、`branch`、`clone` 命令。
- 支持分支创建/列出/删除、快照检出、`checkout -b`、分离 HEAD、二进制安全存储与恢复。
- 新增 `clone`：通过 GitHub API 目录树 + raw 文件下载克隆 GitHub 仓库，并自动初始化 tgit 与首个快照。
- 新增 `--enable-proxy` / `--disable-proxy` / `--proxy-status` / `--resolve-url`：持久化 gh-proxy.com 加速开关到 `~/.tgit/config.json`；支持 `TGIT_PROXY_BASE`、`TGIT_API_BASE`、`TGIT_RAW_BASE` 环境变量。
- 性能优化：每个新对象只读取一次文件、对象去重跳过已存在写入、紧凑快照 JSON、检出跳过相同内容、diff 按哈希跳过未变化文件；`tests/bench.mjs` 实测 121 文件/12 次快照场景下，扣除 CLI 启动后快照约 65 ms（朴素整目录复制约 134 ms，约 2.06×），磁盘占用约 427 KB（朴素约 3.67 MB，约 8.58× 更小）。
- 新增 `tests/smoke.mjs`（CBE 与解释器双模式、本地 HTTP 模拟 GitHub API/raw）与 `tests/bench.mjs`。
- 文档：README、CHANGELOG、ROADMAP。
