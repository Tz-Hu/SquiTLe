import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

// The production CSS minifier drops `translate:none` (and literal translate resets) when the rule also
// sets `transform`, so Tailwind's centring offsets survive in production only. Reset its variables instead.
test("translate resets go through Tailwind's translate variables",()=>{
  const css=readFileSync("app/globals.css","utf8").replace(/\/\*[\s\S]*?\*\//g,"");
  for(const rule of css.split("}")){
    if(!/(^|[;{\s])translate\s*:/.test(rule))continue;
    assert.match(rule,/--tw-translate-x\s*:/,`translate reset without --tw-translate-x/-y: ${rule.trim().slice(0,120)}`);
  }
});
