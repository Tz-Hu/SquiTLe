import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {deleteTimelineRows,findRemainingTarget,promoteLegacyTimeline,renameTimeline} from '../db/timeline-mutations.ts';

function database(){
  const db=new DatabaseSync(':memory:');
  for(const file of ['0000_watery_galactus.sql','0001_curved_veda.sql'])db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
  return db;
}

test('rename changes only the current title, including on first legacy rename',()=>{
  const db=database();
  db.prepare('insert into sync_documents values (?,?,?,?,?)').run('u','a',2,'{"tasks":["old"]}','then');
  db.prepare(promoteLegacyTimeline).run('u','a');
  db.prepare(renameTimeline).run('first','first','now','u','a');
  db.exec(`update sync_timelines set document_json='{"tasks":["new edit"]}',server_revision=4`);
  db.prepare(promoteLegacyTimeline).run('u','a');
  db.prepare(renameTimeline).run('second','second','later','u','a');
  const row=db.prepare('select * from sync_timelines').get()!;
  assert.equal(row.server_revision,5);
  assert.deepEqual(JSON.parse(String(row.document_json)),{tasks:['new edit'],title:'second'});
  db.close();
});

test('competing delete batches retain the final timeline in either order, including legacy duplicates',()=>{
  for(const order of [['a','b'],['b','a']]){
    const db=database();
    db.exec(`insert into sync_documents values ('u','a',1,'{}','now'),('other','z',1,'{}','now');
      insert into sync_timelines values ('u','a','A',1,'{}','now'),('u','b','B',1,'{}','now');`);
    const remove=(id:string)=>{
      db.exec('begin');
      const params={'1':'u','2':id};
      for(const query of deleteTimelineRows)db.prepare(query).run(params);
      const blocked=!!db.prepare(findRemainingTarget).get(params);
      db.exec('commit');
      return blocked;
    };
    assert.equal(remove(order[0]),false);
    assert.equal(remove(order[0]),false);
    assert.equal(remove(order[1]),true);
    assert.equal(db.prepare("select document_id from sync_timelines where user_id='u'").get()?.document_id,order[1]);
    db.close();
  }
});
