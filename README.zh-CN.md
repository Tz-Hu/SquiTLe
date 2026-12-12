<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="public/brand/squitle-pixel.png" width="76" alt="SquiTLe 图标">
</p>

<h1 align="center">SquiTLe</h1>

<p align="center">
  <strong>Schedule quickly in TimeLine</strong><br>
  本地优先的个人时间轴排期工具——打开即用，无需注册，内置免登录 WebDAV 跨设备同步。
</p>

<p align="center">
  <a href="https://squitle.tzhush.top">在线使用</a> ·
  <a href="#快速开始">本地部署</a> ·
  <a href="#同步与隐私">WebDAV 同步</a>
</p>

![SquiTLe 英文夜间界面](docs/assets/squitle-showcase-v08.jpg)

## 核心特性

- **时间轴 + TodoList 同源**：项目、任务轨、里程碑、依赖连线、重复事项与待办共用同一份数据，直接拖拽排期。
- **桌面 & 手机横竖屏**：桌面端完整甘特图；手机端自动切换月历/日程、横屏双栏与整月进度条视图。
- **本地优先 + 免登录 WebDAV 同步**：默认存浏览器，随时导出 JSON；填入你自己的 WebDAV / 坚果云即可跨设备同步，无需任何账号系统。
- **高度可定制**：中英双语、明暗主题、毛玻璃强度与自定义配色。

## 快速开始

- **直接使用**：打开 [squitle.tzhush.top](https://squitle.tzhush.top)，无需安装。
- **本地自部署（个人版）**（需 Node.js ≥ 22.13、pnpm 11）：

```bash
pnpm install
pnpm dev
```

在「设置 → 数据与同步」填入你自己的 WebDAV / 坚果云即可在多设备间同步，**无需数据库或账号系统**。提交前运行 `pnpm check`。

## 同步与隐私

| 模式 | 数据位置 | 说明 |
| --- | --- | --- |
| 仅本地 | 当前浏览器 `localStorage` | 建议定期导出 JSON 备份 |
| WebDAV / 坚果云 | 你指定的 WebDAV 文件 | 开源版内置，免登录；连接信息保存在本设备浏览器中，同步请求经本站后端代理转发（服务端不持久化凭据，建议使用专用应用密码） |
| SquiTLe 云端（官方在线版） | `squitle.tzhush.top` | 官方站点的托管云同步选项 |

> 本 MIT 仓库为**个人自托管版**，不包含官方站点的多用户账号管理体系与生产部署配置。如需在自己的 Fork 中实现多用户账号云同步，可在 `app/api/sync/*` 接入自己的身份认证与数据库；公开发布自定义版本请更换名称与 Logo。

## 文档与反馈

- [数据与同步说明](docs/data-and-sync.md) · [项目架构](docs/architecture.md) · [贡献说明](CONTRIBUTING.md)
- 问题反馈：[tzhu_sh@163.com](mailto:tzhu_sh@163.com)
- 开源协议：[MIT](LICENSE)
