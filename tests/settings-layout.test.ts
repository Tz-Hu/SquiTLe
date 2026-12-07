import test from "node:test";
import assert from "node:assert/strict";
import {migrateInteractionDefaults,storedSettingsWidth,clampSettingsNavWidth} from "../lib/presentation/settings-layout.ts";

test("settings navigation stays draggable while preserving usable detail width",()=>{
  assert.equal(clampSettingsNavWidth(80,900),120);
  assert.equal(clampSettingsNavWidth(220,900),220);
  assert.equal(clampSettingsNavWidth(420,900),300);
  assert.equal(clampSettingsNavWidth(300,540),212);
});

test("missing and corrupt stored widths use defaults, while valid widths survive or clamp",()=>{
  for(const value of [null,undefined,"","  ","bad",0,-1,Infinity]){
    assert.equal(storedSettingsWidth(value,620,1040)??760,760);
    assert.equal(storedSettingsWidth(value,120,300)??180,180);
  }
  assert.equal(storedSettingsWidth("813",620,1040),813);
  assert.equal(storedSettingsWidth(500,620,1040),620);
  assert.equal(storedSettingsWidth("420",120,300),300);
});

test("legacy personal defaults move to Interaction once and preserve newer choices",()=>{
  const original={general:{hoverSpeed:"fast" as const},tasks:{hoverSpeed:"slow" as const,taskHoverHints:false,defaultDays:3},timeline:{insertionDelay:600,weekStart:1}};
  const updated=migrateInteractionDefaults(original);
  assert.deepEqual(updated,{general:{hoverSpeed:"fast",taskHoverHints:false,insertionDelay:600},tasks:{defaultDays:3},timeline:{weekStart:1}});
  assert.deepEqual(migrateInteractionDefaults(updated),updated);
});
