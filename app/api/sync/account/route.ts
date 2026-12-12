export const dynamic = "force-dynamic";

/**
 * The open-source personal edition uses Local Storage and WebDAV for multi-device sync.
 * Connect your own identity provider here if you want account-based cloud sync.
 */
export async function GET() {
  return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "no-store" } });
}

export async function PATCH() {
  return Response.json(
    { error: "cloud_sync_not_configured" },
    { status: 501, headers: { "cache-control": "no-store" } },
  );
}
