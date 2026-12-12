"use client";
import {useState,useId} from "react";
import {Input} from "@/components/ui/input";
import {useLocale} from "@/components/providers/locale-provider";
type DateFieldProps={label:string;value:string;min:string;max:string;onValid:(value:string)=>void;onInvalid:(invalid:boolean)=>void};
export function ManualDateField({label,value,min,max,onValid,onInvalid}:DateFieldProps){
  const {t}=useLocale();
  const [draft,setDraft]=useState({value,picked:value});
  const picked=draft.value===value?draft.picked:value;
  const outOfRange=picked<min||picked>max;
  const errorId=useId();
  return <div className="min-w-0"><Input type="date" aria-label={label} aria-invalid={outOfRange} aria-describedby={outOfRange?errorId:undefined} value={picked} min={min} max={max} onChange={event=>{
    const next=event.target.value;if(!next)return;
    const invalid=next<min||next>max;
    setDraft({value,picked:next});onInvalid(invalid);if(!invalid)onValid(next);
  }}/>{outOfRange&&<p id={errorId} role="alert" className="mt-1 text-xs text-red-700">{t("范围：{0} 至 {1}",min,max)}</p>}</div>;
}
