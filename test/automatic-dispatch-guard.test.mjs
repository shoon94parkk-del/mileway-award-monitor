import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchCollection,shouldSkipDispatch} from '../scripts/dispatch-collection.mjs';
import {dispatchFromCloudflare,skipReason} from '../worker/src/index.mjs';
const now=new Date('2026-11-12T14:10:00Z');
const cycle={cycle_id:'2026-11-12T23:00:00+09:00',cycle_start_utc:'2026-11-12T14:00:00.000Z'};
const failed={id:43232763827,status:'completed',conclusion:'failure',created_at:'2026-11-12T14:00:28Z'};
for(const [name,check,dispatch] of [['GitHub',shouldSkipDispatch,dispatchCollection],['Cloudflare',skipReason,dispatchFromCloudflare]]){
 test(name+' does not automatically repeat the failed November 12 full scan',async()=>{
  const calls=[];
  const fetchImpl=async(url,opts={})=>{
   calls.push(opts.method||'GET');
   if(url.includes('status.json'))return Response.json({collector_status:'failed'});
   if(url.includes('/runs?'))return Response.json({workflow_runs:[failed]});
   throw Error('Unexpected dispatch attempt');
  };
  const result=await dispatch({now,env:{GITHUB_ACTIONS_TOKEN:'test-only'},fetchImpl,log:()=>{}});
  assert.equal(result.dispatched,false);
  assert.match(result.reason,/automatic repeated dispatch is blocked/);
  assert.deepEqual(calls,['GET','GET']);
 });
 test(name+' observes shared access-limit cooldown even without same-cycle run history',()=>{
  const status={collector_status:'failed',error_code:'ACCESS_LIMIT',retry_after_at:'2026-11-12T14:55:00Z'};
  assert.match(check({cycle,status,runs:[],now}),/cooldown/);
  assert.match(check({cycle,status:{...status,retry_after_at:null},runs:[],now}),/unverified/);
  assert.equal(check({cycle,status,runs:[],now:new Date('2026-11-12T15:00:00Z')}),'');
 });
 test(name+' will not start a duplicate collector crossing a cycle boundary',()=>{
  assert.match(check({cycle,status:null,runs:[{id:9,status:'in_progress',created_at:'2026-11-12T13:59:00Z'}],now}),/already in_progress/);
 });
 test(name+' old completed failure does not stop a later eligible daily cycle',()=>{
  const later={cycle_id:'2026-11-13T23:00:00+09:00',cycle_start_utc:'2026-11-13T14:00:00.000Z'};
  assert.equal(check({cycle:later,status:null,runs:[failed],now:new Date('2026-11-13T14:01:00Z')}),'');
 });
}
