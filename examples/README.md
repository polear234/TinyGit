# TinyGit examples

在任意空目录执行（Windows 用 `tgit.exe`，Linux 用自行编译的 `tgit`）：

```bash
tgit init
echo "hello" > hello.txt
tgit status
tgit snapshot -m "first"
echo "more" >> hello.txt
tgit diff
tgit snapshot -m "second"
tgit log --oneline
```

分支与检出：

```bash
tgit branch feature
tgit checkout feature
echo "feature" > feature.txt
tgit snapshot -m "feature"
tgit checkout main
tgit branch -d feature
```

克隆并启用 gh-proxy.com 加速：

```bash
tgit --enable-proxy
tgit clone https://github.com/polear234/chronospp-model-manager chmm
tgit --disable-proxy
```
