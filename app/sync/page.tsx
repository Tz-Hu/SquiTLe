import Link from "next/link";

export const dynamic = "force-dynamic";

export default function SyncSignInPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--background)] p-6 text-[var(--foreground)]">
      <section className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-lg">
        <h1 className="text-xl font-semibold">自部署同步说明</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
          开源个人版默认使用浏览器本地存储，并内置免登录的 WebDAV / 坚果云多设备同步。你可以在主界面的「设置 → 同步与数据」中直接配置自己的 WebDAV 地址完成跨设备同步。
        </p>
        <div className="mt-6 flex justify-end">
          <Link
            className="inline-flex h-9 items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm text-white"
            href="/"
          >
            返回 SquiTLe
          </Link>
        </div>
      </section>
    </main>
  );
}
