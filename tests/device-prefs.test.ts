import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFlag, restoreTheme} from '../lib/persistence/device-prefs.ts';

test('theme restores from this device first, then a legacy document value, then system',()=>{
  assert.equal(restoreTheme('dark','light'),'dark');
  assert.equal(restoreTheme(null,'light'),'light');
  assert.equal(restoreTheme('bogus',undefined),'system');
  assert.equal(restoreTheme(null,'neon'),'system');
});

test('device flags read only explicit values',()=>{
  assert.equal(parseFlag('1'),true);
  assert.equal(parseFlag('0'),false);
  assert.equal(parseFlag(null),null);
  assert.equal(parseFlag('true'),null);
});
