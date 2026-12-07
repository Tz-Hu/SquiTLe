import {getChatGPTUser} from "@/app/chatgpt-auth";
import {handleWebDavRequest} from "@/lib/sync/webdav-handler";

export const dynamic="force-dynamic";

export async function POST(request:Request){
  if (!await getChatGPTUser()) {
    return Response.json({error:"sign_in_required"}, {status:401, headers:{"cache-control":"no-store"}});
  }
  return handleWebDavRequest(request);
}
