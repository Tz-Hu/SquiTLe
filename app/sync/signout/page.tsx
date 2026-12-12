"use client";

import Link from "next/link";
import { LocaleProvider, useLocale } from "@/components/providers/locale-provider";

export default function SyncSignOutPage() {
  return (
    <LocaleProvider>
      <SyncSignOut />
    </LocaleProvider>
  );
}

function SyncSignOut() {
  const { t } = useLocale();
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--background)] p-6 text-[var(--foreground)]">
      <div className="space-y-3 text-center">
        <p className="text-sm text-[var(--muted-foreground)]">{t("开源个人版未启用内置账号会话。")}</p>
        <Link className="inline-flex rounded-md border border-[var(--border)] px-4 py-1.5 text-sm" href="/">
          {t("返回")}
        </Link>
      </div>
    </main>
  );
}
