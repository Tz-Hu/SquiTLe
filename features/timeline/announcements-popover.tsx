"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { Bell } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { announcements } from "@/lib/presentation/announcements";

const keyPrefix = "squitle-announcement-read:";
const formatPublishedAt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function loadReadIds() {
  try {
    return new Set(announcements.filter(({ id }) => localStorage.getItem(keyPrefix + id) === "1").map(({ id }) => id));
  } catch {
    return new Set<string>();
  }
}

/** Without props it renders its own bell; with `anchor` it opens beside that element, driven by `open`. */
export function AnnouncementsPopover({ anchor, open, onOpenChange }: { anchor?: ReactElement; open?: boolean; onOpenChange?: (open: boolean) => void } = {}) {
  const { t } = useLocale();
  const [readIds, setReadIds] = useState(loadReadIds);
  const [showRead, setShowRead] = useState(false);
  const viewButton = useRef<HTMLButtonElement>(null);
  const visible = announcements.filter(({ id }) => readIds.has(id) === showRead);
  const unread = announcements.length - readIds.size;
  const bellLabel = unread ? t("公告（{0} 条未读）", unread) : t("公告");

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if ((event.key === null || event.key.startsWith(keyPrefix)) && event.storageArea === localStorage) {
        setReadIds(loadReadIds());
      }
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  function setRead(id: string, read: boolean) {
    try {
      if (read) localStorage.setItem(keyPrefix + id, "1");
      else localStorage.removeItem(keyPrefix + id);
    } catch { /* Keep the choice in this tab when storage is unavailable. */ }
    setReadIds(previous => {
      const next = new Set(previous);
      if (read) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Popover open={open} onOpenChange={next => { if (next) setShowRead(false); onOpenChange?.(next); }}>
      {anchor ? <PopoverAnchor asChild>{anchor}</PopoverAnchor> : <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={bellLabel} title={bellLabel}>
          <Bell/>
          {unread > 0 && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-background"/>}
        </Button>
      </PopoverTrigger>}
      <PopoverContent align="end" collisionPadding={12} aria-label={t("公告")}
        className="flex max-h-[var(--radix-popover-content-available-height)] w-[min(24rem,calc(100vw-24px))] flex-col gap-0 overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b py-2 pl-4 pr-2">
          <h2 className="font-semibold">{t(showRead ? "已读公告" : "公告")}</h2>
          <Button ref={viewButton} variant="ghost" size="sm" className="text-primary"
            onClick={() => setShowRead(previous => !previous)}>
            {t(showRead ? "返回未读" : "已读公告")}
          </Button>
        </div>
        {visible.length === 0 ? (
          <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">
            {t(showRead ? "暂无已读公告" : "没有未读公告")}
          </p>
        ) : (
          <ul key={String(showRead)} className="min-h-0 divide-y overflow-y-auto overscroll-contain px-4">
            {visible.map(({ id, title, publishedAt, paragraphs }) => (
              <li key={id} className="py-3">
                <article aria-label={t(title)}>
                  <h3 className="text-sm font-semibold">{t(title)}</h3>
                  <time dateTime={publishedAt} className="text-xs tabular-nums text-muted-foreground">
                    {formatPublishedAt.format(new Date(publishedAt))} · {t("北京时间（UTC+8）")}
                  </time>
                  <div className="mt-2 space-y-1.5 text-sm leading-relaxed">
                    {paragraphs.map(text => <p key={text}>{t(text)}</p>)}
                  </div>
                  <Button variant="ghost" size="sm" className="-ml-2 mt-1 px-2 text-muted-foreground"
                    onClick={() => {
                      viewButton.current?.focus({ preventScroll: true });
                      setRead(id, !showRead);
                    }}>
                    {t(showRead ? "标为未读" : "标为已读")}
                  </Button>
                </article>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
