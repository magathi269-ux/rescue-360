import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENARIOS, detectImpact, locationFor, mergeRecord, incidentPayload, payloadOf} from './core.js';
test('simulated normal and pothole traces do not trigger while impact does', () => {
  assert.equal(detectImpact(SCENARIOS.normal.samples), false);
  assert.equal(detectImpact(SCENARIOS.pothole.samples), false);
  assert.equal(detectImpact(SCENARIOS.impact.samples), true);
});
test('location uncertainty remains explicit', () => {
  assert.equal(locationFor('missing').latitude, null);
  assert.equal(locationFor('stale', '', 900000).updated_at, new Date(0).toISOString());
});
test('retry reuses payload and ID; status cannot go backwards', () => {
  const p = incidentPayload({id:'test',source:'manual',recipient:'family-demo',quality:'fresh',landmark:''});
  const record = {...p,status:'Pending',events:[{status:'Pending'}]};
  assert.deepEqual(payloadOf(record), p);
  const sent = mergeRecord(record, {...p,status:'Sent',events:[{status:'Sent'}]});
  assert.equal(sent.events.length,2);
  assert.deepEqual(mergeRecord(sent, record), sent);
});
