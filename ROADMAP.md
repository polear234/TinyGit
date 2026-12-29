# tgit 路线图

## 已完成（0.1.0）

- [x] 内容寻址对象存储（SHA-256）与紧凑快照
- [x] init / status / snapshot / commit / log / show / files
- [x] 分支引用、checkout、checkout -b、分离 HEAD
- [x] 工作区与快照 diff、快照之间 diff
- [x] GitHub clone（API 目录树 + raw 下载）与自动初始化快照
- [x] gh-proxy.com 加速开关（`--enable-proxy` / `--disable-proxy`）
- [x] 性能优化与基准脚本 `tests/bench.mjs`
- [x] CBE 与解释器 smoke 测试

## 下一步

- [ ] 远程 push/pull 与认证（GitHub token）
- [ ] 合并、冲突提示与分支比较
- [ ] 真正的 `.gitignore` 支持与可配置忽略规则
- [ ] 更细的 diff（上下文、最小编辑脚本）与二进制差异摘要
- [ ] 大文件分块存储与并发哈希
- [ ] 可选的 Web 工作台 UI
