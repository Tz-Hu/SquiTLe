import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import ts from 'typescript';
import {english,translate} from '../lib/presentation/i18n.ts';
import {visibleMonthSegment} from '../lib/presentation/calendar-header.ts';

test('every literal translation key in the UI has English copy',()=>{
  const mobileFiles=readdirSync('features/mobile').filter(name=>name.endsWith('.tsx')).map(name=>'features/mobile/'+name);
  for(const file of ['features/timeline/timeline-app.tsx','app/sync/page.tsx','app/sync/signout/page.tsx','features/timeline/task-actions.tsx','features/timeline/project-filter-menu.tsx','features/inbox/use-span-label.ts','components/shared/manual-date-field.tsx','features/inbox/inbox-panel.tsx','features/inbox/daily-agenda.tsx',...mobileFiles]){
    const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    function check(n:ts.Node){
      if(ts.isCallExpression(n)&&n.expression.getText(tree)==='t'&&n.arguments[0]){
        const checkTranslationCandidates=(candidate:ts.Node)=>{
          if(ts.isStringLiteral(candidate)&&/[\u3400-\u9fff]/u.test(candidate.text))assert.ok(english[candidate.text],candidate.text);
          else ts.forEachChild(candidate,checkTranslationCandidates);
        };
        checkTranslationCandidates(n.arguments[0]);
      }
      if(ts.isJsxText(n)){
        const visible=n.text.trim();
        if(/[\u3400-\u9fff]/u.test(visible))assert.ok(['中文','2026年8月6日'].includes(visible),`Untranslated JSX text: ${visible}`);
      }
      // Translating display text must never change stored enum values or CSS status hooks.
      if(ts.isJsxAttribute(n)&&['value','data-status','data-phase','key'].includes(n.name.getText(tree)))assert.ok(!n.initializer?.getText(tree).includes('t('));
      ts.forEachChild(n,check);
    }check(tree);
  }
});
test('built-in preset names have English labels',()=>{
  for(const name of ['预设1','预设2','预设3','莫兰迪','蒙德里安','马卡龙','孟菲斯','洛可可','敦煌','深海蓝','暗松绿','深林绿','酒红'])assert.ok(english[name],name);
});
test('translations retain user-authored names and interpolate counts',()=>{
  assert.equal(translate('en','{0}，早于当前视图','我的实验'),'我的实验, before the visible dates');
  assert.equal(translate('en','{0} 项 · {1} 行',4,3),'4 tasks · 3 rows');
  assert.equal(translate('zh','状态'),'状态');
  assert.equal(translate('en','状态'),'Status');
});
test('month labels center in the visible merged-header region',()=>{
  assert.deepEqual(visibleMonthSegment(0,1000,0,600),{left:0,width:600});
  assert.deepEqual(visibleMonthSegment(0,1000,400,600),{left:400,width:600});
  assert.deepEqual(visibleMonthSegment(0,1000,900,600),{left:900,width:100});
  assert.deepEqual(visibleMonthSegment(1000,900,900,600),{left:0,width:500});
  assert.equal(visibleMonthSegment(2000,900,0,600).width,0);
});

test('notices leave shortcut hints to the toast, which shows Ctrl+Z on desktop and an undo button on phones',()=>{
  const source=readFileSync('features/timeline/timeline-app.tsx','utf8');
  assert.deepEqual([...source.matchAll(/(?:setNotice|notifyUndoable)\([^;]*?Ctrl\+Z/g)].map(match=>match[0]),[]);
});

test('setNotice never receives untranslated Chinese text',()=>{
  const file='features/timeline/timeline-app.tsx';
  const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const offenders:string[]=[];
  const scan=(node:ts.Node,insideT:boolean)=>{
    if(ts.isCallExpression(node)&&node.expression.getText(tree)==='t')insideT=true;
    const literal=ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isTemplateExpression(node);
    if(literal&&!insideT&&/[㐀-鿿]/u.test(node.getText(tree)))offenders.push(`${tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1}: ${node.getText(tree)}`);
    ts.forEachChild(node,child=>scan(child,insideT));
  };
  const visit=(node:ts.Node)=>{
    if(ts.isCallExpression(node)&&node.expression.getText(tree)==='setNotice')node.arguments.forEach(arg=>scan(arg,false));
    ts.forEachChild(node,visit);
  };
  visit(tree);
  assert.deepEqual(offenders,[]);
});
test('every recovery notice stored in a variable has English copy',()=>{
  for(const file of ['features/timeline/timeline-app.tsx']){
    const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    const visit=(node:ts.Node)=>{
      // Messages kept in constants and translated where they are shown.
      if(ts.isVariableDeclaration(node)&&/NOTICE|MESSAGES/.test(node.name.getText(tree))){
        const check=(child:ts.Node)=>{if(ts.isStringLiteral(child)&&/[㐀-鿿]/u.test(child.text))assert.ok(english[child.text],child.text);ts.forEachChild(child,check);};
        check(node);
      }
      ts.forEachChild(node,visit);
    };
    visit(tree);
  }
});
test('open-source sync settings offer only local and WebDAV',()=>{
  const source=readFileSync('features/timeline/timeline-app.tsx','utf8');
  assert.doesNotMatch(source,/TabsTrigger value="sites"/);
  assert.doesNotMatch(source,/href="\/sync"/);
  assert.doesNotMatch(source,/登录后保留|邮箱验证码登录/);
  assert.doesNotMatch(source,/setSyncProvider\("sites"\)|SYNC_PROVIDER_KEY,"sites"/);
});
