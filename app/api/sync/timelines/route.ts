import {desc,eq} from "drizzle-orm";
import {getChatGPTUser} from "@/app/chatgpt-auth";
import {deleteTimelineRows, findRemainingTarget, promoteLegacyTimeline, renameTimeline} from "@/db/timeline-mutations";
import {getDatabaseBinding,getDb} from "@/db";
import {syncDocuments,syncTimelines} from "@/db/schema";

export const dynamic="force-dynamic";
const JSON_HEADERS={"cache-control":"no-store"};
export async function GET(){
  const user=await getChatGPTUser();
  if(!user)return Response.json({error:"sign_in_required"},{status:401,headers:JSON_HEADERS});
  try{
    const db=getDb(),timelines=await db.select({documentId:syncTimelines.documentId,title:syncTimelines.title,updatedAt:syncTimelines.updatedAt}).from(syncTimelines).where(eq(syncTimelines.userId,user.userId)).orderBy(desc(syncTimelines.updatedAt));
    const [legacy]=await db.select().from(syncDocuments).where(eq(syncDocuments.userId,user.userId)).limit(1);
    if(legacy&&!timelines.some(item=>item.documentId===legacy.documentId)){let title="我的 TimeLine";try{title=JSON.parse(legacy.documentJson)?.title||title;}catch{}timelines.push({documentId:legacy.documentId,title,updatedAt:legacy.updatedAt});}
    return Response.json({timelines},{headers:JSON_HEADERS});
  }
  catch(error){console.error("Squitle timeline list failed",error);return Response.json({error:"cloud_unavailable"},{status:503,headers:JSON_HEADERS});}
}

async function requestValue(request:Request){
  try{return await request.json() as {documentId?:unknown;title?:unknown};}catch{return null;}
}

export async function PATCH(request:Request){
  const user=await getChatGPTUser();if(!user)return Response.json({error:"sign_in_required"},{status:401,headers:JSON_HEADERS});
  const value=await requestValue(request),documentId=typeof value?.documentId==="string"?value.documentId:"",title=typeof value?.title==="string"?value.title.trim():"";
  if(!documentId||documentId.length>128||!title||title.length>80)return Response.json({error:"invalid_request"},{status:400,headers:JSON_HEADERS});
  try{
    const db = getDatabaseBinding();
    const updatedAt = new Date().toISOString();
    const [, renamed] = await db.batch([
      db.prepare(promoteLegacyTimeline).bind(user.userId, documentId),
      db.prepare(renameTimeline).bind(title, title, updatedAt, user.userId, documentId),
    ]);
    if (!renamed.meta.changes) return Response.json({error:"timeline_not_found"},{status:404,headers:JSON_HEADERS});
    return Response.json({timeline:{documentId,title,updatedAt}},{headers:JSON_HEADERS});
  }catch(error){console.error("Squitle timeline rename failed",error);return Response.json({error:"cloud_unavailable"},{status:503,headers:JSON_HEADERS});}
}

export async function DELETE(request:Request){
  const user=await getChatGPTUser();if(!user)return Response.json({error:"sign_in_required"},{status:401,headers:JSON_HEADERS});
  const value=await requestValue(request),documentId=typeof value?.documentId==="string"?value.documentId:"";
  if(!documentId||documentId.length>128)return Response.json({error:"invalid_request"},{status:400,headers:JSON_HEADERS});
  try{
    const db = getDatabaseBinding();
    const queries = [...deleteTimelineRows, findRemainingTarget];
    const result = await db.batch(queries.map(query => db.prepare(query).bind(user.userId, documentId)));
    if (result[result.length - 1].results.length) return Response.json({error:"last_timeline"},{status:409,headers:JSON_HEADERS});
    return Response.json({deleted:true},{headers:JSON_HEADERS});
  }catch(error){console.error("Squitle timeline delete failed",error);return Response.json({error:"cloud_unavailable"},{status:503,headers:JSON_HEADERS});}
}
