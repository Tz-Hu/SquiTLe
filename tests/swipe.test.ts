import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragProgress, settleExpanded, settleStep} from '../lib/presentation/swipe.ts';

test('a horizontal drag turns the page past a quarter width or on a flick in the same direction',()=>{
  assert.equal(settleStep(-120,0,390),1);
  assert.equal(settleStep(120,0,390),-1);
  assert.equal(settleStep(-60,0,390),0);
  assert.equal(settleStep(-40,-0.6,390),1);
  // A flick back toward the start cancels even a long drag.
  assert.equal(settleStep(-200,0.6,390),0);
  assert.equal(settleStep(0,1,390),0);
});

test('vertical drag maps to openness and settles by flick or nearest state',()=>{
  assert.equal(dragProgress(0,92,184),0.5);
  assert.equal(dragProgress(1,-400,184),0);
  assert.equal(dragProgress(0,-50,184),0);
  assert.equal(settleExpanded(0.4,0.5),true);
  assert.equal(settleExpanded(0.9,-0.5),false);
  assert.equal(settleExpanded(0.6,0),true);
  assert.equal(settleExpanded(0.3,0.1),false);
});
