import test from "node:test";
import assert from "node:assert/strict";
import type {Task} from "../lib/domain/schedule.ts";
import {restoreWorkTypeColors,deleteWorkType,renameWorkType,replaceWorkType} from "../lib/domain/work-types.ts";

const task=(id:string,type:string):Task=>({id,title:id,type,projectIds:["p"],order:{p:0},start:"2026-09-01",end:"2026-09-02",status:"未开始"});

test("deleting a work type reassigns its tasks and removes its color",()=>{
  const result=deleteWorkType({论文:"#111111",整理:"#222222"},"论文");
  assert.equal(result.replacement,"整理");
  assert.deepEqual(replaceWorkType([task("a","论文"),task("b","整理")],"论文",result.replacement!).map(item=>item.type),["整理","整理"]);
  assert.deepEqual(result.colors,{整理:"#222222"});
});

test("the final work type cannot be deleted",()=>{
  const colors={论文:"#111111"};
  const result=deleteWorkType(colors,"论文");
  assert.equal(result.replacement,null);
  assert.equal(result.colors,colors);
});

test("renaming a work type preserves its position and updates every task reference",()=>{
  const result=renameWorkType({论文:"#111111",整理:"#222222"},"论文","写作");
  assert.equal(result.renamed,true);
  assert.equal(result.name,"写作");
  assert.deepEqual(replaceWorkType([task("a","论文"),task("b","整理")],"论文",result.name).map(item=>item.type),["写作","整理"]);
  assert.deepEqual(Object.entries(result.colors),[["写作","#111111"],["整理","#222222"]]);
});

test("renaming rejects an empty or duplicate work type name without changing data",()=>{
  const colors={论文:"#111111",整理:"#222222"};
  for(const [name,error] of [["   ","empty"],["整理","duplicate"]] as const){
    const result=renameWorkType(colors,"论文",name);
    assert.equal(result.error,error);
    assert.equal(result.colors,colors);
  }
});

test("restoring appearance recolors existing types and preserves catalog membership and order",()=>{
  const current={写作:"#aaaaaa",自定义:"#bbbbbb",新分类:"#cccccc"};
  const defaults={已删除:"#000000",自定义:"#111111",写作:"#222222"};
  assert.deepEqual(Object.entries(restoreWorkTypeColors(current,defaults)),[
    ["写作","#222222"],["自定义","#111111"],["新分类","#cccccc"]
  ]);
});
