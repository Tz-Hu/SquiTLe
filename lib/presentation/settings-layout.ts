export const SETTINGS_WIDTH_DEFAULT=600;
export const SETTINGS_WIDTH_MIN=480;
export const SETTINGS_WIDTH_MAX=960;
export const SETTINGS_WORKSPACE_MIN=320;
export const SETTINGS_NAV_DEFAULT=136;
export const SETTINGS_NAV_MIN=112;
export const SETTINGS_NAV_MAX=260;
export const SETTINGS_DETAIL_MIN=280;
export const SETTINGS_DIVIDER_WIDTH=8;

export function clampSettingsPanelWidth(width:number,viewportWidth:number){
  const maxForViewport=Math.max(SETTINGS_WIDTH_MIN,Math.min(SETTINGS_WIDTH_MAX,viewportWidth-SETTINGS_WORKSPACE_MIN-16));
  const safeMax=Math.min(maxForViewport,Math.max(280,viewportWidth-32));
  const safeMin=Math.min(SETTINGS_WIDTH_MIN,safeMax);
  return Math.round(Math.max(safeMin,Math.min(width,safeMax)));
}

export function clampSettingsNavWidth(width:number,layoutWidth:number){
  const availableMax=Math.max(SETTINGS_NAV_MIN,layoutWidth-SETTINGS_DETAIL_MIN-SETTINGS_DIVIDER_WIDTH);
  return Math.round(Math.max(SETTINGS_NAV_MIN,Math.min(width,Math.min(SETTINGS_NAV_MAX,availableMax))));
}

export function storedSettingsWidth(value:unknown,min:number,max:number){
  if(typeof value!=="number"&&(typeof value!=="string"||!value.trim()))return undefined;
  const width=Number(value);
  return Number.isFinite(width)&&width>0?Math.max(min,Math.min(max,Math.round(width))):undefined;
}

type InteractionDefaults={
  hoverSpeed?:"fast"|"medium"|"slow";
  taskHoverHints?:boolean;
  insertionDelay?:number;
};

export function migrateInteractionDefaults<T extends {
  general?:InteractionDefaults;
  tasks?:Pick<InteractionDefaults,"hoverSpeed"|"taskHoverHints">;
  timeline?:Pick<InteractionDefaults,"insertionDelay">;
}>(defaults:T){
  const {general,tasks,timeline}=defaults;
  if(tasks?.hoverSpeed===undefined&&tasks?.taskHoverHints===undefined&&timeline?.insertionDelay===undefined)return defaults;
  const {hoverSpeed,taskHoverHints,...taskDefaults}=tasks??{};
  const {insertionDelay,...timelineDefaults}=timeline??{};
  return {...defaults,...(tasks&&{tasks:taskDefaults}),...(timeline&&{timeline:timelineDefaults}),
    general:{hoverSpeed,taskHoverHints,insertionDelay,...general}};
}
