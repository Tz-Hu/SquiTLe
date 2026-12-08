export interface Announcement {
  id: string;
  publishedAt: string;
  title: string;
  paragraphs: string[];
}

export const announcements: Announcement[] = [
  {
    id: "recurring-tasks-and-todolist-glass",
    publishedAt: "2026-12-08T15:40:00Z",
    title: "重复事项、顶栏优化与 TodoList 毛玻璃",
    paragraphs: [
      "支持创建按天、按周或按月重复的周期性事项；删除或取消重复事项时，可选择仅处理本次或停止整个系列。",
      "顶栏视觉更清爽：同步状态移至时间线标题旁，意见反馈收进右上角菜单；修复打开宽屏设置后任务轨列宽被收窄的问题。",
      "TodoList、菜单与弹窗支持统一毛玻璃效果，可在「设置 → 外观与颜色」中按无、低、中、高 4 档自由调节，并优化了 TodoList 日期排版与折叠交互。",
    ],
  },
  {
    id: "timeline-editing-and-sync",
    publishedAt: "2026-12-07T07:42:00Z",
    title: "事项编辑与同步更新",
    paragraphs: [
      "双击事项即可在旁边编辑；你可以在设置中切换浮窗或侧栏。",
      "云端改名会保留最新编辑，同时删除多条 TimeLine 时会保留最后一条。WebDAV 在写入前会核对排期和版本。",
      "编辑待办会保留手动设置的事项状态，合并排期时也会清理重复连线。",
    ],
  },
  {
    id: "project-archiving",
    publishedAt: "2026-12-02T15:15:27Z",
    title: "项目归档已上线",
    paragraphs: ["归档后，项目会从时间线上收起。打开左上角菜单中的「已归档项目」，可随时查看或恢复。"],
  },
];
