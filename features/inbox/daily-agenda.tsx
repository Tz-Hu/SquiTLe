"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {HoverCard,HoverCardTrigger,HoverCardContent} from "@/components/ui/hover-card";
import {useLocale} from "@/components/providers/locale-provider";
import type {InboxItem} from "@/lib/domain/inbox";
import {agendaDays, type AgendaEntry} from "@/lib/domain/agenda";
import {useSpanLabel} from "./use-span-label";
import type {Task} from "@/lib/domain/schedule";
import {completedLast} from "@/lib/domain/daily-agenda";
import {taskPhase} from "@/lib/domain/task-phase";

export function DailyAgenda({today,dates,width,entries,inbox,hideDone,colorOf,onLocate,onComplete,onReturn,onDrop,dragging}:{
 today:string;dates:string[];width:number;entries:AgendaEntry[];inbox:InboxItem[];hideDone:boolean;colorOf:(task:Task)=>string;
 onLocate:(entry:AgendaEntry)=>void;onComplete:(id:string,done:boolean)=>void;onReturn:(id:string)=>void;
 onDrop:(date:string)=>void;dragging:boolean;
}){
 const {t}=useLocale();
 const spanLabel=useSpanLabel();
 const agendaByDate=useMemo(()=>{
   const inboxByDate=new Map<string,InboxItem[]>();
   for(const item of inbox){
     if(!item.date || (hideDone && item.done))continue;
     const day=inboxByDate.get(item.date);
     if(day)day.push(item);else inboxByDate.set(item.date,[item]);
   }
   return new Map(agendaDays(entries,dates[0],dates.length,hideDone).map(({date,entries:scheduled})=>{
     const standalone=inboxByDate.get(date)??[];
     const items=completedLast([
       ...scheduled.map(entry=>({kind:"task" as const,id:entry.key,completed:entry.task.done,entry})),
       ...standalone.map(item=>({kind:"inbox" as const,id:item.id,completed:item.done,item})),
     ]);
     return [date,{scheduled,standalone,items}] as const;
   }));
 },[dates,entries,inbox,hideDone]);
 const [activeDate,setActiveDate]=useState<string|null>(null);
 const [open,setOpen]=useState(false);
 const openTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const clearTimers=()=>{if(openTimer.current)clearTimeout(openTimer.current);if(closeTimer.current)clearTimeout(closeTimer.current);openTimer.current=null;closeTimer.current=null;};
 const activate=(date:string,immediate=false)=>{
   clearTimers();setActiveDate(date);
   if(immediate)setOpen(true);
   else openTimer.current=setTimeout(()=>{openTimer.current=null;setOpen(true);},120);
 };
 const scheduleClose=()=>{
   if(openTimer.current){clearTimeout(openTimer.current);openTimer.current=null;}
   if(closeTimer.current)clearTimeout(closeTimer.current);
   closeTimer.current=setTimeout(()=>{closeTimer.current=null;setOpen(false);setActiveDate(null);},180);
 };
 useEffect(()=>()=>clearTimers(),[]);
 const active=activeDate?agendaByDate.get(activeDate):undefined;
 return <HoverCard open={open} onOpenChange={next=>{if(!next)scheduleClose();}}>
   <div className="daily-agenda">{dates.map(date=>{
     const agenda=agendaByDate.get(date)!;
     const count=agenda.items.length;
     const cell=<button className="daily-cell" style={{width}} aria-label={t("{0}：{1} 项待办",date,count)} aria-expanded={activeDate===date&&open}
       onMouseEnter={()=>activate(date)} onMouseLeave={scheduleClose} onFocus={()=>activate(date,true)} onBlur={scheduleClose}
       onDragOver={event=>{if(dragging){event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect="link";}}} onDrop={event=>{if(dragging){event.preventDefault();event.stopPropagation();onDrop(date);}}}>
       {agenda.standalone.map(item=><span key={item.id} className="daily-dot" data-done={item.done} style={{background:"var(--primary)"}}/>)}
       {agenda.scheduled.map(({key,task})=><span key={key} className="daily-dot" data-done={task.done} style={{background:colorOf(task)}}/>)}
     </button>;
     return activeDate===date?<HoverCardTrigger key={date} asChild>{cell}</HoverCardTrigger>:<span key={date} className="daily-cell-anchor">{cell}</span>;
   })}</div>
   {activeDate&&active&&<HoverCardContent className="daily-card" side="bottom" align="start" collisionPadding={16} onMouseEnter={clearTimers} onMouseLeave={scheduleClose} onFocusCapture={clearTimers} onBlurCapture={scheduleClose} onEscapeKeyDown={()=>{clearTimers();setOpen(false);setActiveDate(null);}}>
     <div className="daily-card-heading"><strong>{activeDate}</strong><span className="meta">{t("当日共 {0} 项",active.items.length)}</span></div>
     {!active.items.length&&<p className="meta">{t("当日暂无待办")}</p>}
     {active.items.map(row=>row.kind==="inbox"?<div key={`inbox-${row.id}`} className="daily-entry" data-completed={row.completed||undefined}><input type="checkbox" checked={row.item.done} aria-label={t("完成条目：{0}",t(row.item.text))} onChange={event=>onComplete(row.item.id,event.target.checked)}/><span className="daily-entry-title">{t(row.item.text)}</span><button className="meta" onClick={()=>onReturn(row.item.id)}>{t("取消日期")}</button></div>:<button key={`task-${row.id}`} className="daily-entry daily-task" data-completed={row.completed||undefined} onClick={()=>onLocate(row.entry)}><span className="daily-dot" style={{background:colorOf(row.entry.task)}}/><span className="daily-entry-title">{t(row.entry.task.title)}</span>{row.entry.span>1&&<span className="meta">{spanLabel(row.entry)}</span>}<span className="meta" data-phase={taskPhase(row.entry.task,today)}>{t(taskPhase(row.entry.task,today))}</span></button>)}
   </HoverCardContent>}
 </HoverCard>;
}
