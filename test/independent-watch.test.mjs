import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import timers from 'node:timers/promises';
import {syncBuiltinESMExports} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parse,link,loadPage,collect} from '../scripts/independent/monitor.mjs';
const header='<input name="origin" value="ICN"><input name="destination" value="CDG"><input name="mileageScope" checked="" value="koreanair">총 결과</dt><dd>1개</dd>';
const fixture=header+'<article class="inventory-row"><span data-label="날짜">27년 1월 3일 (일) 오후 01:15</span><span class="cabin-badge--first"></span><time dateTime="2026-12-15T23:23:00Z"></time><a data-analytics-param-route="ICN-CDG" data-analytics-param-provider="koreanair" data-analytics-param-month="2027-01" data-analytics-param-cabin="first"></a><span class="inventory-flight-number">KE903</span></article>';
test('public independent listings require correct route, carrier and cabin',()=>{
 const result=parse(fixture,'ICN-CDG',1);
 assert.equal(result.rows[0].time,'13:15');
 assert.equal(result.rows[0].date,'2027-01-03');
 assert.equal(result.rows[0].cabin,'first');
 assert.equal(parse(fixture.replaceAll('first','business'),'ICN-CDG',1).rows[0].cabin,'business');
 for(const bad of [header,'',fixture.replace('ICN-CDG','CDG-ICN'),fixture.replace('param-provider="koreanair"','param-provider="other"'),fixture.replace('badge--first','badge--economy')])
  assert.throws(()=>parse(bad,'ICN-CDG',1));
 assert.equal(parse(header.replace('1개','0개'),'ICN-CDG',1).rows.length,0);
});
test('links only follow the next page of the same public results',()=>{
 const next=url=>fixture+'<a data-analytics-pagination="true" href="'+url.replace('https://www.roamile.com/','')+'">다음</a>';
 assert.equal(parse(next(link('ICN-CDG',2)),'ICN-CDG',1).next,true);
 assert.throws(()=>parse(next(link('ICN-CDG',3)),'ICN-CDG',1));
});

test('disabled Roamile collectors make no network, timer or state-write calls',async t=>{
 const observed={requests:0,writes:0,sleeps:0};
 const request=()=>{observed.requests++;throw Error('Unexpected source request');};
 const write=()=>{observed.writes++;throw Error('Unexpected state write');};
 const sleep=async()=>{observed.sleeps++;};
 t.mock.method(globalThis,'fetch',request);
 for(const name of ['writeFileSync','appendFileSync','renameSync'])t.mock.method(fs,name,write);
 for(const name of ['writeFile','appendFile','rename'])t.mock.method(fs.promises,name,write);
 t.mock.method(timers,'setTimeout',sleep);
 syncBuiltinESMExports();
 try{
  await assert.rejects(loadPage('ICN-CDG',1,request,sleep),{code:'ROAMILE_SOURCE_DISABLED'});
  await assert.rejects(loadPage('ICN-CDG',1),{code:'ROAMILE_SOURCE_DISABLED'});
  await assert.rejects(collect({routes:['ICN-CDG']}),{code:'ROAMILE_SOURCE_DISABLED'});
  assert.deepEqual(observed,{requests:0,writes:0,sleeps:0});
 }finally{
  t.mock.restoreAll();
  syncBuiltinESMExports();
 }
});

test('disabled independent CLI fails without requesting or writing collected data',()=>{
 const guard=[
  "import fs from 'node:fs';",
  "import timers from 'node:timers/promises';",
  "import {syncBuiltinESMExports} from 'node:module';",
  "const observed={requests:0,writes:0,sleeps:0};",
  "globalThis.fetch=()=>{observed.requests++;throw Error('Unexpected source request');};",
  "const write=()=>{observed.writes++;throw Error('Unexpected state write');};",
  "for(const name of ['writeFileSync','appendFileSync','renameSync'])fs[name]=write;",
  "for(const name of ['writeFile','appendFile','rename'])fs.promises[name]=write;",
  "timers.setTimeout=async()=>{observed.sleeps++;};",
  "syncBuiltinESMExports();",
  "process.on('exit',()=>process.stderr.write('INDEPENDENT_IO '+JSON.stringify(observed)+'\\n'));"
 ].join('\n');
 const run=spawnSync(process.execPath,[
  '--import','data:text/javascript,'+encodeURIComponent(guard),
  fileURLToPath(new URL('../scripts/independent/run.mjs',import.meta.url))
 ],{encoding:'utf8',timeout:5000});
 assert.equal(run.error,undefined,run.error?.message);
 assert.equal(run.signal,null,run.stderr);
 assert.equal(run.status,1,run.stderr);
 assert.equal(run.stdout,'');
 assert.match(run.stderr,/ROAMILE_SOURCE_DISABLED/);
 const evidence=run.stderr.match(/^INDEPENDENT_IO (\{[^\r\n]+\})$/m);
 assert.ok(evidence,run.stderr);
 assert.deepEqual(JSON.parse(evidence[1]),{requests:0,writes:0,sleeps:0});
});

const workflow=fs.readFileSync(new URL('../.github/workflows/award-watch.yml',import.meta.url),'utf8').replaceAll('\r\n','\n');
for(const [label,lineEnding] of [['LF','\n'],['CRLF','\r\n']]){
 test('retired independent workflow cannot auto-run or collect manually ('+label+')',()=>{
  const source=workflow.replaceAll('\n',lineEnding).replaceAll('\r\n','\n');
  const block=name=>source.match(new RegExp('^'+name+':\\n([\\s\\S]*?)(?=^\\S|$(?![\\s\\S]))','m'))?.[1];
  const triggers=block('on'),permissions=block('permissions'),jobs=block('jobs');
  assert.ok(triggers&&permissions&&jobs,'workflow sections must remain explicit');
  assert.deepEqual([...triggers.matchAll(/^  ([a-z_-]+):/gm)].map(m=>m[1]),['workflow_dispatch']);
  assert.deepEqual([...permissions.matchAll(/^  ([a-z_-]+):[ \t]*(\S+)/gm)].map(m=>[m[1],m[2]]),[['contents','read']]);
  assert.deepEqual([...jobs.matchAll(/^  ([a-z_-]+):/gm)].map(m=>m[1]),['collect']);
  assert.equal(jobs.match(/^    if:[ \t]*(.+)$/m)?.[1].trim(),'${{ false }}');
 });
}
