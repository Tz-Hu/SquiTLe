import { handleWebDavRequest } from "@/lib/sync/webdav-handler";

export const dynamic = "force-dynamic";

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json(
      { error: "forbidden_origin" },
      { status: 403, headers: { "cache-control": "no-store" } },
    );
  }
  return handleWebDavRequest(request);
}
