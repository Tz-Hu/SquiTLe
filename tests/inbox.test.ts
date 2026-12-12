import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clampInboxGlass,DEFAULT_INBOX_GLASS,extractInboxUrgency,formatInboxDateRange,inboxGlassStyle,inboxTimeTone,isInboxItemOverdue,parseInboxInput,restoreInbox,sortInboxItems,type InboxItem} from '../lib/domain/inbox.ts';
import {historyOf,commit,undo} from '../lib/domain/history.ts';
test('inbox prefixes detect format without changing ordinary text',()=>{
  for(const [text,kind] of [['1. ','numbered'],['3. ','numbered'],['12. ','numbered'],['- ','bullet'],['[] ','checklist'],['【】 ','checklist']] as const)assert.deepEqual(parseInboxInput(text+'研究','bullet'),{text:'研究',kind});
  assert.deepEqual(parseInboxInput('1.2 模型','checklist'),{text:'1.2 模型',kind:'checklist'});
  assert.deepEqual(parseInboxInput('【】','bullet'),{text:'【】',kind:'bullet'});
});
test('exclamation marks are extracted as urgency and capped at three',()=>{
  assert.deepEqual(extractInboxUrgency('!! 完成实验！'),{text:'完成实验',urgency:'high'});
  assert.deepEqual(extractInboxUrgency('完成实验!'),{text:'完成实验',urgency:'low'});
  assert.deepEqual(extractInboxUrgency('普通事项'),{text:'普通事项',urgency:'none'});
});
test('old data starts with an empty inbox and malformed entries are ignored',()=>{
  assert.deepEqual(restoreInbox(undefined),[]);
  const item={id:'one',text:'idea',kind:'checklist',done:false};
  assert.deepEqual(restoreInbox([null,{},item]),[{...item,urgency:'none'}]);
});
test('dated inbox items persist and undo returns them to the undated inbox',()=>{
  const initial={inbox:[{id:'one',text:'idea',kind:'checklist',done:false,urgency:'none' as const}],tasks:[] as string[]};
  const next=commit(historyOf(initial),current=>({...current,inbox:current.inbox.map(item=>({...item,date:'2026-09-16'}))}));
  assert.deepEqual(restoreInbox(JSON.parse(JSON.stringify(next.present.inbox))),next.present.inbox);
  assert.deepEqual(next.present.tasks,[]);
  assert.deepEqual(undo(next).present,initial);
});
test('TodoList sorting keeps completed items last and undated items visible',()=>{
  const items:InboxItem[]=[
    {id:'a',text:'undated',kind:'checklist',done:false,urgency:'high'},
    {id:'b',text:'later',kind:'checklist',done:false,urgency:'low',date:'2026-09-18'},
    {id:'c',text:'earlier',kind:'checklist',done:false,urgency:'medium',date:'2026-09-17'},
    {id:'d',text:'done',kind:'checklist',done:true,urgency:'high',date:'2026-09-16'},
  ];
  assert.deepEqual(sortInboxItems(items,'date').map(item=>item.id),['c','b','a','d']);
  assert.deepEqual(sortInboxItems(items,'urgency').map(item=>item.id),['a','c','b','d']);
  assert.equal(isInboxItemOverdue(items[2],'2026-09-18'),true);
  assert.equal(isInboxItemOverdue(items[3],'2026-09-18'),false);
});
test('TodoList time colors derive from dates and inclusive remaining schedule percentage',()=>{
  const base={id:'a',text:'task',kind:'checklist' as const,done:false,urgency:'none' as const,date:'2026-09-01',endDate:'2026-09-10'};
  assert.equal(inboxTimeTone(base,'2026-08-31'),'normal'); // not started
  assert.equal(inboxTimeTone(base,'2026-09-05'),'normal'); // 60% remains
  assert.equal(inboxTimeTone(base,'2026-09-06'),'orange'); // 50% remains
  assert.equal(inboxTimeTone(base,'2026-09-09'),'red'); // 20% remains
  assert.equal(inboxTimeTone(base,'2026-09-11'),'red'); // overdue
  assert.equal(inboxTimeTone({...base,done:true},'2026-09-11'),'normal');
  assert.equal(isInboxItemOverdue(base,'2026-09-06'),false);
});
test('TodoList date ranges format with slashes and spaced en-dash',()=>{
  assert.equal(formatInboxDateRange(),'');
  assert.equal(formatInboxDateRange('2026-12-07'),'12/07');
  assert.equal(formatInboxDateRange('2026-12-07','2026-12-07'),'12/07');
  assert.equal(formatInboxDateRange('2026-12-07','2026-12-16'),'12/07 – 12/16');
});
test('TodoList frosted glass strength snaps to 4 preset levels and maps to CSS parameters',()=>{
  assert.equal(DEFAULT_INBOX_GLASS,100);
  assert.equal(clampInboxGlass(undefined),DEFAULT_INBOX_GLASS);
  assert.equal(clampInboxGlass(-20),0);
  assert.equal(clampInboxGlass(24),0);
  assert.equal(clampInboxGlass(25),50);
  assert.equal(clampInboxGlass(42.6),50);
  assert.equal(clampInboxGlass(75),100);
  assert.equal(clampInboxGlass(80),100);
  assert.equal(clampInboxGlass(125),150);
  assert.equal(clampInboxGlass(200),150);
  assert.deepEqual(inboxGlassStyle(0),{enabled:false,alphaLight:100,alphaDark:100,blurPx:0,saturate:1,surfaceAlphaLight:100,surfaceAlphaDark:100,surfaceBlurPx:0,surfaceSaturate:1});
  assert.deepEqual(inboxGlassStyle(50),{enabled:true,alphaLight:64,alphaDark:61,blurPx:14,saturate:1.5,surfaceAlphaLight:86,surfaceAlphaDark:84,surfaceBlurPx:12,surfaceSaturate:1.3});
  assert.deepEqual(inboxGlassStyle(100),{enabled:true,alphaLight:38,alphaDark:34,blurPx:24,saturate:1.9,surfaceAlphaLight:76,surfaceAlphaDark:72,surfaceBlurPx:18,surfaceSaturate:1.5});
  assert.deepEqual(inboxGlassStyle(150),{enabled:true,alphaLight:14,alphaDark:12,blurPx:34,saturate:2.3,surfaceAlphaLight:62,surfaceAlphaDark:58,surfaceBlurPx:24,surfaceSaturate:1.8});
});
