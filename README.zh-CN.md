<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="public/brand/squitle-pixel.png" width="80" alt="SquiTLe 图标">
</p>

<h1 align="center">SquiTLe</h1>

<p align="center">
  <strong>Schedule quickly in TimeLine</strong><br>
  把项目、事项、里程碑、依赖关系和 TodoList 放进同一条时间线。
</p>

<p align="center">
  <a href="https://squitle.tzhush.top">直接使用</a> ·
  <a href="#主要功能">主要功能</a> ·
  <a href="#fork-与自定义部署">Fork 与自定义部署</a>
</p>

![SquiTLe 英文夜间界面](docs/assets/squitle-overview-dark-en.jpg)

SquiTLe 是一个本地优先的个人时间轴排期工具。打开网页就能开始使用，无需先注册账号；需要跨设备同步时，再登录或连接 WebDAV。

## 只想直接使用？

打开 [SquiTLe 在线版](https://squitle.tzhush.top) 即可开始，无需安装。

默认情况下，数据只保存在当前浏览器中。你可以随时导出 JSON 备份，也可以在需要时开启同步。

## 主要功能

- 用项目和任务轨组织事项，支持日、周、月视图。
- 直接拖动事项调整日期、轨道和项目。
- 支持里程碑、依赖连线和事项产出。
- TodoList 与时间轴共用同一份事项数据。
- 支持撤销、重做、复制、剪切和按点击位置粘贴。
- 支持本地或 WebDAV 管理多个 TimeLine。
- 自适应桌面端甘特图与移动端竖屏/横屏视图（横屏支持左侧月历 + 右侧日程双栏，或整月进度条视图）。
- 支持中文、英文、明暗主题和外观自定义。
- 本地保存始终可用，内置免登录的 WebDAV / 坚果云多设备同步（官方在线版另提供 SquiTLe 云端同步）。

## 数据与隐私

| 使用方式 | 数据位置 | 需要注意 |
| --- | --- | --- |
| 仅本地 | 当前浏览器的本地存储 | 清除浏览器数据或更换设备时不会自动迁移 |
| WebDAV / 坚果云 | 你指定的 WebDAV 文件 | 无需登录任何账号即可多设备同步；连接信息仅保存在当前设备 |
| SquiTLe 云端（官方在线版） | 官方站点 `squitle.tzhush.top` 的个人账号空间 | 官方站点的托管云同步选项 |

无论使用哪种方式，都建议定期导出 JSON 备份。数据格式和冲突处理规则见 [数据与同步说明](docs/data-and-sync.md)。

## Fork 与自定义部署

如果你想修改界面、功能或品牌，可以 Fork 这个仓库，做成自己的版本。

需要准备：

- Node.js 22.13 或更高版本
- pnpm 11

```bash
pnpm install
pnpm dev
```

提交或部署前运行：

```bash
pnpm check
```

仅本地模式与 WebDAV / 坚果云多设备同步开箱即用，无需数据库或账号系统，你可以直接在自己的多台设备间同步个人数据。

本开源仓库为个人自托管版本，不包含官方站点的多用户账号管理体系与生产部署配置。如果你希望在自己的 Fork 中实现多用户账号云同步，可在 `app/api/sync/*` 中接入自己的身份认证与数据库。

如果公开发布自定义版本，请更换 SquiTLe 名称和 Logo，避免被误认为官方网站。

## 项目结构

```text
app/                 页面入口、路由和同步 API
features/            时间轴、事项和 TodoList 等功能
components/          共享组件和基础 UI
lib/domain/          事项、轨道、依赖和 TodoList 规则
lib/persistence/     数据格式、本地存储和 TimeLine 索引
lib/sync/            云同步接口与 WebDAV 适配
lib/presentation/    外观、布局、日期表头和国际化
db/ + drizzle/       云端数据库定义与迁移
tests/               核心规则回归测试
docs/                架构、同步和开发说明
```

想参与修改的话，可以先看看 [贡献说明](CONTRIBUTING.md) 和 [项目架构](docs/architecture.md)。

## 项目状态

SquiTLe 目前处于个人试用和公开预览阶段。核心功能已经可以使用，但功能、数据格式和部署方式仍可能继续调整。

请保管好自己的数据，无论使用 JSON 导入导出还是云同步，都建议保留自己的备份。

如果遇到数据丢失、无法正常使用等重要问题，可以发邮件到 [tzhu_sh@163.com](mailto:tzhu_sh@163.com)。我平时课程和科研事务比较多，可能无法逐封回复，也无法保证处理时间，但欢迎提出问题、建议和想法。

## License

SquiTLe 使用 [MIT License](LICENSE)。你可以 Fork、修改和部署自己的版本，保留许可证与版权声明即可。
