export interface Announcement {
  id: string;
  publishedAt: string;
  title: string;
  paragraphs: string[];
}

export const announcements: Announcement[] = [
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
