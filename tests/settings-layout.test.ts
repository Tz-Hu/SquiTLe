import test from "node:test";
import assert from "node:assert/strict";
import {clampSettingsPanelWidth,migrateInteractionDefaults,storedSettingsWidth,clampSettingsNavWidth,SETTINGS_WIDTH_DEFAULT,SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX,SETTINGS_NAV_DEFAULT,SETTINGS_NAV_MIN,SETTINGS_NAV_MAX} from "../lib/presentation/settings-layout.ts";

test("settings navigation stays draggable while preserving usable detail width",()=>{
  assert.equal(clampSettingsNavWidth(80,900),SETTINGS_NAV_MIN);
  assert.equal(clampSettingsNavWidth(180,900),180);
  assert.equal(clampSettingsNavWidth(420,900),SETTINGS_NAV_MAX);
  assert.equal(clampSettingsNavWidth(300,480),192);
});

test("missing and corrupt stored widths use defaults, while valid widths survive or clamp",()=>{
  for(const value of [null,undefined,"","  ","bad",0,-1,Infinity]){
    assert.equal(storedSettingsWidth(value,SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX)??SETTINGS_WIDTH_DEFAULT,600);
    assert.equal(storedSettingsWidth(value,SETTINGS_NAV_MIN,SETTINGS_NAV_MAX)??SETTINGS_NAV_DEFAULT,136);
  }
  assert.equal(storedSettingsWidth("720",SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX),720);
  assert.equal(storedSettingsWidth(400,SETTINGS_WIDTH_MIN,SETTINGS_WIDTH_MAX),480);
  assert.equal(storedSettingsWidth("420",SETTINGS_NAV_MIN,SETTINGS_NAV_MAX),260);
});

test("settings panel width clamps to viewport so it never overlaps workspace or leaves a gap",()=>{
  assert.equal(clampSettingsPanelWidth(720,1440),720);
  assert.equal(clampSettingsPanelWidth(960,1000),664);
  assert.equal(clampSettingsPanelWidth(300,1440),SETTINGS_WIDTH_MIN);
  assert.equal(clampSettingsPanelWidth(1200,1920),SETTINGS_WIDTH_MAX);
});

test("legacy personal defaults move to Interaction once and preserve newer choices",()=>{
  const original={general:{hoverSpeed:"fast" as const},tasks:{hoverSpeed:"slow" as const,taskHoverHints:false,defaultDays:3},timeline:{insertionDelay:600,weekStart:1}};
  const updated=migrateInteractionDefaults(original);
  assert.deepEqual(updated,{general:{hoverSpeed:"fast",taskHoverHints:false,insertionDelay:600},tasks:{defaultDays:3},timeline:{weekStart:1}});
  assert.deepEqual(migrateInteractionDefaults(updated),updated);
});
