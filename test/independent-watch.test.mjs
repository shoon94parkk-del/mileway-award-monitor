import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,link,loadPage} from '../scripts/independent/monitor.mjs';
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
test('transport retry is bounded and HTTP refusals are never retried',async()=>{
 let n=0;
 const result=await loadPage('ICN-CDG',1,async()=>{
  if(++n===1)throw new DOMException('timeout','TimeoutError');
  return new Response(fixture);
 },async()=>{});
 assert.equal(n,2);
 assert.equal(result.html,fixture);
 for(const status of [401,403,429,503]){
  n=0;
  const denied=await loadPage('ICN-CDG',1,async()=>{n++;return new Response('',{status})},async()=>{});
  assert.equal(denied.status,status);
  assert.equal(n,1);
 }
});
