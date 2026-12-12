export const dynamic = "force-dynamic";

const NOT_CONFIGURED = () =>
  Response.json(
    { error: "cloud_sync_not_configured" },
    { status: 501, headers: { "cache-control": "no-store" } },
  );

export async function GET() { return NOT_CONFIGURED(); }
export async function PUT() { return NOT_CONFIGURED(); }
export async function PATCH() { return NOT_CONFIGURED(); }
export async function DELETE() { return NOT_CONFIGURED(); }
