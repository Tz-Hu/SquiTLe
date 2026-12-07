export function replaceWorkType<T extends {type:string}>(items:T[], from:string, to:string):T[] {
  return items.map(item => item.type === from ? {...item, type:to} : item);
}

export type RenameWorkTypeResult={
  colors:Record<string,string>;
  name:string;
  renamed:boolean;
  error:null|"missing"|"empty"|"duplicate";
};

export function renameWorkTypeColorMap(colors:Record<string,string>,from:string,to:string){
  return Object.fromEntries(Object.entries(colors).map(([name,color])=>[name===from?to:name,color]));
}

export function renameWorkType(colors:Record<string,string>,from:string,requestedName:string):RenameWorkTypeResult{
  if(!Object.prototype.hasOwnProperty.call(colors,from))return {colors,name:from,renamed:false,error:"missing"};
  const name=requestedName.trim().slice(0,24);
  if(!name)return {colors,name:from,renamed:false,error:"empty"};
  if(name!==from&&Object.prototype.hasOwnProperty.call(colors,name))return {colors,name:from,renamed:false,error:"duplicate"};
  if(name===from)return {colors,name,renamed:false,error:null};
  return {
    colors:renameWorkTypeColorMap(colors,from,name),
    name,
    renamed:true,
    error:null,
  };
}

export function deleteWorkType(colors:Record<string,string>,name:string){
  const remaining=Object.keys(colors).filter(type=>type!==name);
  const replacement=remaining[0]??null;
  if(!replacement||!colors[name])return {colors,replacement:null};
  return {
    colors:Object.fromEntries(Object.entries(colors).filter(([type])=>type!==name)),
    replacement,
  };
}

export function restoreWorkTypeColors(current:Record<string,string>,defaults:Record<string,string>){
  return Object.fromEntries(Object.entries(current).map(([name,color])=>
    [name,Object.prototype.hasOwnProperty.call(defaults,name)?defaults[name]:color]
  ));
}
