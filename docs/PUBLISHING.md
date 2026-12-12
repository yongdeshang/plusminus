# 发布与账本迁移手册

## 仓库与上线

1. 官方仓库为 [yongdeshang/plusminus](https://github.com/yongdeshang/plusminus)，发布分支为 main。
2. 审核 `git status --short --untracked-files=all`、`git diff --cached` 与已有提交历史。确认没有真实备份、私钥、令牌或个人流水。截图采用隔离测试环境。项目采用 MIT 许可证。
3. 获得开发者确认，创建或选定实际 GitHub 仓库，明确可见性。若使用 GitHub Free，可用公开仓库托管 Pages；私有仓库的 Pages 支持取决于账户方案。[GitHub 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
4. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。如需审批部署，可为 `github-pages` 环境配置审批人。
5. 本机审阅暂存内容后提交并推送到 `main`。请先核对 origin 地址。若远端已有历史，先合并到已有分支，避免强制推送。

```sh
git add -- LICENSE .github .gitignore README.md CHANGELOG.md PRIVACY.md ROADMAP.md docs build public src tests index.html package.json package-lock.json vite.config.ts playwright.config.ts eslint.config.js tsconfig*.json
git diff --cached --stat
git diff --cached
git commit -m "Prepare PlusMinus 1.0.0"
git remote -v
git push -u origin main
```

6. `.github/workflows/deploy.yml` 使用 Node 24 和 `npm ci`。构建任务运行 ESLint、TypeScript、数据规则测试、生产构建和 Chromium 浏览器验收，再用 `npm run build -- --mode pages` 为 `/plusminus/` 构建，完成 HTTPS 子路径与离线测试后仅上传 `dist/`。部署任务依赖构建通过，只在 `main` 发布，单独申请 Pages 写入权限和 OIDC 令牌。也可以在 Actions 页面手动触发。[GitHub Pages 工作流说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
7. 从成功的 deployment 获取真实站点地址。核对 HTTPS、项目子路径、刷新、图标、Manifest、SW 作用范围和断网记账。完成[人工验收](VERIFICATION.md)，将正式地址写入 README 和发布说明。
8. 经最终批准，在 GitHub 的 **Releases → Draft a new release** 中针对已验收的提交创建 `v1.0.0` 标签，标题使用「加减 PlusMinus V1.0.0」，正文采用[发布说明](RELEASE-v1.0.0.md)。核对提交与站点版本，再点击发布。

## 将旧账本迁移到正式网站

1. 使用原来的浏览器资料打开实际记账地址，记下全部项目数、流水数以及「账本 → 全部」的收入、支出和净额。
2. 在设置中导出完整 JSON。确认文件已保存，另留一份原始副本。保留原有应用及其数据库。
3. 在目标浏览器打开经核验的 Pages 地址。检查域名、项目路径及设置底部的 **Version 1.0.0**。
4. 进入「设置 → 数据恢复」，选择刚保存的 JSON，核对备份时间与数量。迁移至空账本时选择「完整恢复」可一并迁移偏好。目标已有账本时，先导出目标备份，再决定合并或替换。
5. 合并遇到同编号内容冲突会停止。保留两个原始文件，核实对应记录后再操作。完整恢复则需阅读替换提示并再次确认，可在恢复页下载恢复前快照。
6. 复核目标项目数、流水数、全部收支和净额。抽查几条备注、交易时间、已归档项目及配色。合并时应按去重结果核对。
7. 核对完整后安装正式 PWA。在最终使用的独立窗口中复核账本。如果手机主屏幕应用打开后显示空账本，在该窗口内用同一份 JSON 恢复并核对。首次缓存完成后离线重开，再核查一遍。确认迁移前勿删除原应用、网站数据或原始备份。
