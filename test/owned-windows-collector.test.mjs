import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {officialRunnerPlan,latestDenial,deniedHealth} from '../scripts/run-owned-windows-collector.mjs';
import {collectionCooldown} from '../scripts/collection-preflight.mjs';
import {healthyOwnedSnapshot} from '../scripts/record-owned-collector-health.mjs';
const load=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('owner-Windows collector plans official airline UI, 33 outbound routes and 14 Europe return airports',()=>{
 const plan=officialRunnerPlan();
 assert.equal(plan.source,'KOREAN_AIR_PUBLIC_DAILY');
 assert.equal(plan.route_count,33);
 assert.equal(plan.return_origin_count,14);
 assert.equal(plan.browser,'locally-installed-Google-Chrome');
 assert.deepEqual(plan.phases,['one-route-canary','33-route-outbound','publish-complete-outbound','14-origin-Europe-return','publish-complete-return']);
});
test('dry-run never contacts Korean Air or GitHub',()=>{
 const run=spawnSync(process.execPath,['scripts/run-owned-windows-collector.mjs','--dry-run'],{encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);
 assert.match(run.stdout,/DRY RUN ONLY/);
});
test('local and published denials share the 60-minute gate without sliding on skips',()=>{
 const at='2026-12-15T23:30:12.637Z',now=new Date('2026-12-16T00:00:00Z');
 const prior={last_access_limit_at:'2026-11-15T14:01:34.474Z',last_successful_scan_at:'2026-11-12T00:25:55Z',
  alerts:{telegram_configured:true},source_updated_at:'2026년 11월 12일 01:30'};
 const failed={failure_code:'ACCESS_LIMIT',access_limited_at:at,rows:[],access_denial:{http_status:403}};
 const observed=latestDenial(prior,[failed,{access_limited_at:now.toISOString()},
  {...failed,access_limited_at:'invalid'},{...failed,access_limited_at:'2027-01-01T00:00:00Z'}],now);
 assert.equal(observed,at);
 const updated=deniedHealth(prior,observed);
 assert.equal(updated.status,'degraded');
 assert.equal(updated.last_error_code,'ACCESS_LIMIT');
 assert.equal(updated.last_error_at,at);
 assert.equal(updated.source_updated_at,prior.source_updated_at);
 assert.equal(updated.last_successful_scan_at,prior.last_successful_scan_at);
 assert.equal(updated.alerts,prior.alerts);
 assert.equal(updated.rows,undefined);
 assert.equal(deniedHealth(updated,at),updated);
 assert.equal(latestDenial(updated,[],now),at);
 assert.equal(collectionCooldown(updated,new Date('2026-12-16T00:30:12.636Z')).allowed,false);
 assert.equal(collectionCooldown(updated,new Date('2026-12-16T00:30:12.637Z')).allowed,true);
});
test('user owned scanner has guardrails: official canary, verified merge, no cloud cookie handling, no secret in repo',()=>{
 const code=load('scripts/run-owned-windows-collector.mjs');
 assert.match(code,/scripts\/collection-canary\.mjs/);
 assert.match(code,/scripts\/merge-outbound-shards\.mjs/);
 assert.match(code,/scripts\/merge-europe-return-shards\.mjs/);
 assert.match(code,/scripts\/publish-data\.mjs/);
 assert.match(code,/scripts\/publish-europe-returns\.mjs/);
 assert.match(code,/MILEWAY_DIRECT_API:'0'/);
 assert.match(code,/MILEWAY_STANDARD_CHROME:'1'/);
 assert.match(code,/--resume/);
 assert.doesNotMatch(code,/proxy-server|stealth|bypass-captcha|cloudScraper|zoommytrip|milengo/);
});
test('recovery requires completed official publication and preserves existing private alert state',()=>{
 const before={version:1,status:'degraded',last_error_code:'ACCESS_LIMIT',alerts:{telegram_configured:true},last_access_limit_at:'2026-11-14T16:11:13Z'};
 const snapshot={bootstrap:{report:{attempt_complete:true,source_updated_at:'2026년 11월 15일 01:30',finished_at:'2026-11-15T01:00:00Z'}}};
 const now=new Date('2026-11-15T01:02:00Z');
 const after=healthyOwnedSnapshot(before,snapshot,now);
 assert.equal(after.status,'healthy');
 assert.equal(after.alerts.telegram_configured,true);
 assert.equal(after.last_error_code,null);
 assert.equal(after.source_updated_at,snapshot.bootstrap.report.source_updated_at);
 assert.equal(after.last_access_limit_at,before.last_access_limit_at);
 assert.throws(()=>healthyOwnedSnapshot(before,{bootstrap:{report:{attempt_complete:false}}},now),/completed official/);
});
test('external provider is absent from live site and cloud build',()=>{
 for(const path of ['web/index.html','web/returns.html','scripts/build-cloud.mjs']){
  assert.doesNotMatch(load(path),/external-links/);
 }
});
