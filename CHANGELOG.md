# Changelog

## 0.1.0

- 首个里程碑：tinygit 的命令行二进制命名为 **tgit**，使用 Chronospp 编写，附 Windows CBE 原生构建 `tgit.exe`。
- 新增内容寻址快照：文件按 SHA-256 存入 `.tgit/objects/`，快照元数据存 `.tgit/snapshots/`，分支引用存 `.tgit/refs/heads/`。
- 新增 `init`、`status`、`snapshot`/`commit`、`log`、`show`、`files`、`diff`、`checkout`、`branch`、`clone` 命令。
- 支持分支创建/列出/删除、快照检出、`checkout -b`、分离 HEAD、二进制安全存储与恢复。
- 新增 `clone`：通过 GitHub API 目录树 + raw 文件下载克隆 GitHub 仓库，并自动初始化 tgit 与首个快照。
- 新增 `--enable-proxy` / `--disable-proxy` / `--proxy-status` / `--resolve-url`：持久化 gh-proxy.com 加速开关到 `~/.tgit/config.json`；支持 `TGIT_PROXY_BASE`、`TGIT_API_BASE`、`TGIT_RAW_BASE` 环境变量。
- 性能优化：每个新对象只读取一次文件、对象去重跳过已存在写入、紧凑快照 JSON、检出跳过相同内容、diff 按哈希跳过未变化文件；`tests/bench.mjs` 实测 121 文件/12 次快照场景下，扣除 CLI 启动后快照约 65 ms（朴素整目录复制约 134 ms，约 2.06×），磁盘占用约 427 KB（朴素约 3.67 MB，约 8.58× 更小）。
- 新增 `tests/smoke.mjs`（CBE 与解释器双模式、本地 HTTP 模拟 GitHub API/raw）与 `tests/bench.mjs`。
- 文档：README、CHANGELOG、ROADMAP。
