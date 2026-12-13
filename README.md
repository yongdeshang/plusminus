<img src="public/favicon.svg" width="56" height="56" alt="加减标志">

# 加减 PlusMinus

**记账，不过是一加一减。**

加减是一款本地优先的项目记账 PWA。选择项目、输入金额、点击加减即可入账。同一项目可以同时记录收入和支出，所有统计由流水实时计算。

[在线体验](https://yongdeshang.github.io/plusminus/) · [源代码](https://github.com/yongdeshang/plusminus) · [V1.0.1](CHANGELOG.md)

## 设计理念

加减是「用得上」推出的免费开源个人记账工具。围绕一件事建一个项目，收入做加法，支出做减法，随时能看清还剩多少。账目保存在设备上，无需账号。

## 日常使用

| 入口 | 功能 |
| --- | --- |
| 记账 | 自定义项目、数字键盘、实体键盘、备注、收入与支出、短时撤销 |
| 账本 | 按项目或日期查看净额与明细，编辑、删除流水。项目可归档，空项目可经确认删除 |
| 设置 | 项目图标及排序、浅色与深色主题、八种品牌配色、数据概况、备份、恢复及导出 |

## 账本与备份

账本位于当前浏览器来源下的 IndexedDB，无需注册。更换域名、协议、端口、设备或浏览器时，可以使用 JSON 迁移账本。浏览器可能回收站点存储，清理网站数据也会删除账本。应用会在支持的浏览器申请持久存储。

- **JSON 完整备份**包含应用和格式版本、备份时间、项目、流水、偏好及配色。设置中的时间表示本机最近发起完整备份下载的时间，请确认文件已保存，并在独立设备或个人网盘保留一份。
- **合并导入**按稳定 ID 去重。存在内容冲突时显示对应项目或流水并中止。已有项目沿用本机排序，新增项目按文件顺序追加。界面主题和本机设置保留。
- **完整恢复**先校验文件和预览数量、时间，再二次确认。替换和保存恢复前快照在同一个事务内完成。恢复页可下载最近一次替换前的数据。
- **CSV**为带 UTF-8 BOM 的表格明细，包含记账时间、项目、方向、金额和备注。文本字段按 Excel 使用场景处理。恢复和跨设备迁移使用 JSON。
- 备份提醒默认为 30 天，可推迟，也可在设置中关闭。更多数据边界见[隐私说明](PRIVACY.md)。

换设备前，先在原设备导出并确认 JSON 文件可读。在新设备打开「设置 → 数据与备份」，选择恢复文件，核对预览后再确认。恢复后请核对项目数、流水数和净额。

## 安装与更新

以 HTTPS 打开正式站点。桌面 Chrome、Edge 和支持安装的 Android 浏览器可使用浏览器的安装入口。iPhone 使用 Safari 的「分享 → 添加到主屏幕」。首次联网完成缓存后可离线重开、记账、管理项目。

有新版时可选「立即更新」或「稍后更新」。先保存当前输入并关闭其他加减窗口，再切换应用资源。品牌配色即时用于应用内部和网页 Favicon，已安装的系统图标受系统与浏览器缓存策略影响。

### Windows 安装图标更新

桌面安装图标固定为新版百元红，应用内品牌和网页标签图标仍可选八种配色。Windows 会单独缓存桌面、开始菜单和任务栏图标。

1. 在原来的浏览器资料和记账地址，先从设置导出完整 JSON 并确认文件已保存。
2. 新版部署到该地址后，联网打开应用，保存当前输入，接受更新或浏览器给出的图标变更提示。关闭所有加减窗口，再从开始菜单打开。
3. 若开始菜单已经显示红色但任务栏仍是黑色，取消固定旧图标，再从新版窗口重新固定。桌面可使用浏览器的应用管理页重新创建快捷方式。
4. 若仍显示旧图标，在原浏览器的应用管理页卸载加减。保留网站数据，勿勾选清除数据的选项。若浏览器无法单独保留数据，先停止卸载。使用同一浏览器资料打开完全相同的地址，重新安装并核对项目及流水。

## 本地开发与构建

建议使用 Node.js 24 LTS。Windows PowerShell 可用 `npm.cmd` 代替 `npm`。

```sh
git clone https://github.com/yongdeshang/plusminus.git
cd plusminus
npm ci
npm run dev
```

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

浏览器测试使用独立资料和临时端口。HTTPS 子路径测试还需要可执行的 OpenSSL。Windows 默认检查系统 Chrome 路径，也可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定浏览器。生产产物位于 `dist/`。

## 技术结构

React、TypeScript、Vite、Lucide 与原生 IndexedDB。金额按整数分保存，汇总使用整数运算。Hash 路由和相对资源路径支持 GitHub Pages 项目子目录。

| 目录 | 职责 |
| --- | --- |
| `src/components/`、`src/pages/` | 记账、账本、设置、恢复预览和更新交互 |
| `src/database/`、`src/utils/` | 数据事务、跨窗口更新、金额、备份验证及合并 |
| `src/brand/`、`public/`、`build/` | 图标、Manifest、按内容校验的离线缓存。修改图标源后运行 `npm run icons` |
| `tests/`、`.github/workflows/` | 数据规则、真实浏览器验收与 Pages 自动部署 |

## 发布与反馈

[发布和迁移手册](docs/PUBLISHING.md) · [设计规范](docs/DESIGN_SYSTEM.md) · [版本记录](CHANGELOG.md) · [后续规划](ROADMAP.md) · [验收记录](docs/VERIFICATION.md)

通过 [Issues](https://github.com/yongdeshang/plusminus/issues) 反馈时，请提供应用版本、浏览器版本和复现步骤。请勿上传真实账本或未经脱敏的截图。

## 许可证

项目采用 [MIT 许可证](LICENSE)，版权归 yongdeshang 所有。React、Lucide 等依赖的许可见[第三方声明](public/THIRD-PARTY-NOTICES.txt)。
