export type InboxKind = "checklist" | "numbered" | "bullet";
export type InboxUrgency = "none" | "low" | "medium" | "high";
export type InboxSort = "manual" | "urgency" | "date";
export type InboxTaskStatus="未开始"|"进行中"|"已完成";
export type InboxTimeTone="normal"|"orange"|"red";
export type InboxItem = {id:string; text:string; kind:InboxKind; done:boolean; urgency:InboxUrgency; date?:string; endDate?:string; taskId?:string; status?:InboxTaskStatus; unclassified?:boolean};
export const inboxKinds:InboxKind[] = ["checklist","numbered","bullet"];
export const inboxUrgencies:InboxUrgency[] = ["none","low","medium","high"];
const urgencyRank:Record<InboxUrgency,number>={none:0,low:1,medium:2,high:3};
export const inboxUrgencyCount=(urgency:InboxUrgency)=>urgencyRank[urgency];
export function extractInboxUrgency(text:string):{text:string;urgency:InboxUrgency}{
  const count=Math.min(3,(text.match(/[!！]/g)??[]).length);
  const urgency:InboxUrgency=count===3?"high":count===2?"medium":count===1?"low":"none";
  return {text:text.replace(/[!！]/g,"").replace(/\s{2,}/g," ").trim(),urgency};
}
export function parseInboxInput(text:string, fallback:InboxKind):{text:string;kind:InboxKind} {
  const match=text.match(/^(\d+\. |\- |\[\] |【】 )/);
  if(!match)return {text,kind:fallback};
  return {text:text.slice(match[0].length),kind:/^\d/.test(match[0])?"numbered":match[0]==="- "?"bullet":"checklist"};
}
export function restoreInbox(value:unknown):InboxItem[]{
  if(!Array.isArray(value))return [];
  return value.flatMap(raw=>{
    if(!raw||typeof raw!=="object")return [];
    const item=raw as Partial<InboxItem>;
    if(typeof item.id!=="string"||typeof item.text!=="string"||!item.kind||!inboxKinds.includes(item.kind)||typeof item.done!=="boolean")return [];
    const urgency=item.urgency&&inboxUrgencies.includes(item.urgency)?item.urgency:"none";
    const date=typeof item.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(item.date)?item.date:undefined;
    return [{id:item.id,text:item.text,kind:item.kind,done:item.done,urgency,...(date?{date}:{})}];
  });
}
export function sortInboxItems(items:InboxItem[],sort:InboxSort):InboxItem[]{
  return items.map((item,index)=>({item,index})).sort((a,b)=>{
    const completed=Number(a.item.done)-Number(b.item.done);
    if(completed)return completed;
    if(sort==="urgency"){
      const urgency=urgencyRank[b.item.urgency]-urgencyRank[a.item.urgency];
      if(urgency)return urgency;
      const date=(a.item.date??"9999-99-99").localeCompare(b.item.date??"9999-99-99");
      if(date)return date;
    }
    if(sort==="date"){
      const date=(a.item.date??"9999-99-99").localeCompare(b.item.date??"9999-99-99");
      if(date)return date;
      const urgency=urgencyRank[b.item.urgency]-urgencyRank[a.item.urgency];
      if(urgency)return urgency;
    }
    return a.index-b.index;
  }).map(entry=>entry.item);
}
export const isInboxItemOverdue=(item:InboxItem,today:string)=>!item.done&&!!item.date&&(item.endDate??item.date)<today;
const formatMonthDay=(isoDate:string)=>`${isoDate.slice(5,7)}/${isoDate.slice(8,10)}`;
export function formatInboxDateRange(date?:string,endDate?:string):string{
  if(!date)return "";
  const start=formatMonthDay(date);
  return endDate&&endDate!==date?`${start} – ${formatMonthDay(endDate)}`:start;
}
export type InboxGlassLevel = 0 | 50 | 100 | 150;
export const INBOX_GLASS_LEVELS: readonly InboxGlassLevel[] = [0, 50, 100, 150];
export const DEFAULT_INBOX_GLASS: InboxGlassLevel = 100;
export function clampInboxGlass(value:unknown,fallback:InboxGlassLevel=DEFAULT_INBOX_GLASS):InboxGlassLevel{
  const parsed=typeof value==="number"?value:typeof value==="string"&&value.trim()!==""?Number(value):Number.NaN;
  if(!Number.isFinite(parsed))return fallback;
  if(parsed<25)return 0;
  if(parsed<75)return 50;
  if(parsed<125)return 100;
  return 150;
}
export function inboxGlassStyle(strength:number){
  const level=clampInboxGlass(strength);
  if(level===0)return {enabled:false,alphaLight:100,alphaDark:100,blurPx:0,saturate:1,surfaceAlphaLight:100,surfaceAlphaDark:100,surfaceBlurPx:0,surfaceSaturate:1};
  if(level===50)return {enabled:true,alphaLight:64,alphaDark:61,blurPx:14,saturate:1.5,surfaceAlphaLight:86,surfaceAlphaDark:84,surfaceBlurPx:12,surfaceSaturate:1.3};
  if(level===100)return {enabled:true,alphaLight:38,alphaDark:34,blurPx:24,saturate:1.9,surfaceAlphaLight:76,surfaceAlphaDark:72,surfaceBlurPx:18,surfaceSaturate:1.5};
  return {enabled:true,alphaLight:14,alphaDark:12,blurPx:34,saturate:2.3,surfaceAlphaLight:62,surfaceAlphaDark:58,surfaceBlurPx:24,surfaceSaturate:1.8};
}
const epochDay=(date:string)=>Math.floor(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7))-1,Number(date.slice(8,10)))/86400000);
export function inboxTimeTone(item:InboxItem,today:string):InboxTimeTone{
  if(item.done||item.status==="已完成"||!item.date)return "normal";
  const end=item.endDate??item.date;
  if(end<today)return "red";
  const startDay=epochDay(item.date),endDay=epochDay(end),todayDay=epochDay(today);
  const total=Math.max(1,endDay-startDay+1),remaining=todayDay<startDay?total:Math.max(0,endDay-todayDay+1);
  const percent=remaining/total*100;
  const status=item.status??(today<item.date?"未开始":"进行中");
  if(status==="未开始")return percent<50?"red":percent<=75?"orange":"normal";
  if(status==="进行中")return percent<25?"red":percent<=50?"orange":"normal";
  return "normal";
}
