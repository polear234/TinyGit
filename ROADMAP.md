# TinyGit 路线图

## 已完成（0.1.0）

- [x] 内容寻址对象存储（SHA-256）与紧凑快照
- [x] init / status / snapshot / commit / log / show / files
- [x] 分支引用、checkout、checkout -b、分离 HEAD
- [x] 工作区与快照 diff、快照之间 diff
- [x] GitHub clone（API 目录树 + raw 下载）与自动初始化快照
- [x] gh-proxy.com 加速开关（`--enable-proxy` / `--disable-proxy`）
- [x] 性能优化与基准脚本 `tests/bench.mjs`
- [x] CBE 与解释器 smoke 测试

## 已完成（0.2.0）

- [x] 根目录 `.gitignore` 简化支持：`*`、`**`、`?`、`!`、前导 `/` 锚定、尾部 `/` 仅目录、注释/空行
- [x] 忽略规则接入 status / snapshot / diff 扫描，被忽略目录不递归
- [x] smoke 覆盖包含/排除、取反、锚定、`**`、子目录 `.gitignore` 不生效与忽略文件修改

## 已完成（0.3.0）

- [x] `tgit compare <revA> [revB]` 分支/快照比较：新增、删除、修改文件清单与文本行数统计
- [x] 省略 `revB` 时与 `HEAD` 比较；二进制文件标记 `(binary)`；无变化输出 `no changes`
- [x] smoke 覆盖快照比较、分支比较、默认 HEAD、相同修订与错误路径

## 已完成（0.4.0）

- [x] `tgit merge <branch|rev>`：快进合并与文件级三方合并
- [x] 合并提交记录 `parent` / `mergeParent`，`show` 显示 `Merge:`
- [x] 冲突检测：同文件两边不同修改列出冲突并失败，不修改工作区与分支引用
- [x] smoke 覆盖三方合并、冲突、快进、已是最新与错误路径

## 下一步

- [ ] 远程 push/pull 与认证（GitHub token）
- [ ] 行级合并、`merge --abort` 与冲突解决标记
- [ ] 子目录 `.gitignore`、转义字符、`[...]` 字符类与自定义忽略文件
- [ ] 更细的 diff（上下文、最小编辑脚本）与二进制差异摘要
- [ ] 大文件分块存储与并发哈希
- [ ] 可选的 Web 工作台 UI
