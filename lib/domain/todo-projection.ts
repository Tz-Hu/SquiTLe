import type {InboxItem} from "./inbox";
import type {Dependency,Task} from "./schedule";

export const taskTodoId=(taskId:string)=>`timeline:${taskId}`;

export function projectTasksToTodo(tasks:Task[]):InboxItem[]{
  return tasks.map(task=>({
    id:taskTodoId(task.id),taskId:task.id,text:task.title,kind:task.todoKind??"checklist",
    done:task.status==="已完成",urgency:task.urgency??"none",date:task.start,endDate:task.end,status:task.status,...(task.projectIds.length===0?{unclassified:true}:{}),
  }));
}

export function reconcileTodoList(tasks:Task[],edges:Dependency[],items:InboxItem[],today:string,editableIds = new Set(tasks.map(task=>task.id))){
  const projections=new Map(items.filter(item=>item.taskId).map(item=>[item.taskId!,item]));
  const removed=new Set(tasks.filter(task=>editableIds.has(task.id)&&!projections.has(task.id)).map(task=>task.id));
  const nextTasks=tasks.filter(task=>!removed.has(task.id)).map(task=>{
    if(!editableIds.has(task.id))return task;
    const item=projections.get(task.id)!;
    const completionChanged = item.done !== (task.status === "已完成");
    if (!completionChanged && item.text === task.title && item.urgency === (task.urgency ?? "none") && item.kind === (task.todoKind ?? "checklist")) return task;
    let status = task.status;
    if (completionChanged) status = item.done ? "已完成" : task.start > today ? "未开始" : "进行中";
    return {...task,title:item.text,urgency:item.urgency,todoKind:item.kind,status} as Task;
  });
  return {
    tasks:nextTasks,
    edges:edges.filter(edge=>!removed.has(edge.source.taskId)&&!removed.has(edge.target.taskId)),
    inbox:items.filter(item=>!item.taskId).map(({taskId:_,endDate:__,status:___,...item})=>item),
  };
}
