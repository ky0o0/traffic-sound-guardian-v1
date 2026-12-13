import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {astHash,parseModule} from './scripts/source-invariants.mjs';
const read = name => fs.readFileSync(new URL(name,import.meta.url),'utf8');
const expected=JSON.parse(read('./audit/comprehensive-audit/protected-algorithms.json'));
// Keep the historical audit intact. Re-pin only the two intentional policy
// changes, with live, replay and muted-output regressions in the test suite.
const policy = {
  receiveResult: '4784eabe7b24e671b859bd371a0b8eccb9d4b7395803711c941fa8654a67b322',
  'detection.js': 'b8ddd0e2b93280b869a41b6405a71ffbb221888db23cb2eb315cdd1e438181bf'
};
const coordinator=parseModule(read('./app.js'));
for(const [name,hash] of Object.entries(expected.functions)) {
 test(`protected coordinator function ${name} matches reviewed AST`,()=>{
  const node=coordinator.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
  assert.ok(node,name);assert.equal(astHash(node),policy[name] ?? hash);
 });
}
for(const [file,hash] of Object.entries(expected.files)) {
 test(`protected module ${file} matches reviewed AST`,()=>{
  assert.equal(astHash(parseModule(read('./'+file))),policy[file] ?? hash);
 });
}
