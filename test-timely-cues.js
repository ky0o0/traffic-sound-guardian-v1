import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse, replay, defaults, NAMES, exportData, csv} from './ai-test-analysis.js';
const [, horn, siren, police] = NAMES;
const win = (end, scores, roundTripMs = 10) => ({start: end - .975, end, scores, roundTripMs});
const clip = (windows, events) => ({
  id:'id', name:'test', duration:4, status:'done', complete:true,
  labels:[...new Set(events.map(e => e.label))], events, result:{windows}
});
const hornEvent = (start,end) => ({label:'horn', start, end});

test('ongoing louder siren cannot mask a fresh horn and siren subtypes share a hold', () => {
  const rows = replay([win(1,{[siren]:.9}), win(1.48,{[police]:.9,[horn]:.1}),
    win(1.96,{[siren]:.9,[horn]:.7}),win(2.44,{[siren]:.8}),win(2.92,{[siren]:.9}),
    win(3.4,{[siren]:.9,[horn]:.11})],defaults());
  assert.deepEqual(rows.map(w=>w.cueTarget),[siren,horn,null,null,null,horn]);
  assert.ok(rows.every(w=>w.warningActive));
});

test('simultaneous detections share one request, matches have separate denominators', () => {
  const c = clip([win(1,{[horn]:.2,[siren]:.8})],
    [hornEvent(.75,1.2),{label:'siren',start:.6,end:1.2}]);
  const m = analyse([c],defaults(),'event');
  assert.equal(m.micro.timelyRecall,1);
  assert.equal(m.micro.timelyCueRecall,.5);
  assert.equal(m.byClass.horn.timelyCueRecall,0);
  assert.equal(m.byClass.bell.timelyCueRecall,null);
  assert.equal(analyse([c],defaults(),'event',true).byClass.sirenGroup.timelyCues,1);
  const data = exportData([c],defaults(),null,false,{},'balanced');
  assert.match(csv(data),/timelyCueRecall/);
  assert.equal(data.clips[0].result.evaluated[0].cueTarget,siren);
});

test('late match, misses and a timely onset contribute to the whole denominator', () => {
  const c=clip([win(1,{[horn]:.6},100),win(1.48,{}),win(1.96,{}),win(2.44,{[horn]:.7})],
    [hornEvent(.5,1.02),hornEvent(2.1,2.6),hornEvent(3,3.6)]);
  const m=analyse([c],defaults(),'event').byClass.horn;
  assert.equal(m.tp,2);
  assert.equal(m.fn,1);
  assert.equal(m.timelyRecall,1/3);
  assert.equal(m.timelyCueRecall,1/3);
});

test('a delayed pre-onset frame cannot buy credit through a later extension', () => {
  const c=clip([win(1,{[horn]:.3},200),win(1.48,{[horn]:.3})],[hornEvent(1.1,1.8)]);
  const m=analyse([c],defaults(),'event').byClass.horn;
  assert.equal(m.tp,1);
  assert.equal(m.timelyCues,0);
  assert.equal(m.timelyScores,0);
  assert.deepEqual(m.latencies,[]);
});

test('simulated queue delay, per-class thresholds, and rapid changes are respected', () => {
  const rows=replay([win(1,{[siren]:.8},600),win(1.48,{[horn]:.25}),
    win(1.96,{[horn]:.3})],{...defaults(),[horn]:.3});
  assert.equal(rows[1].simulatedReady,1.61);
  assert.deepEqual(rows.map(w=>w.cueTarget),[siren,null,horn]);
  assert.equal(replay([win(1,{[siren]:.9},400),win(1.48,{[horn]:.8})],defaults())[1].cueTarget,null);
});
