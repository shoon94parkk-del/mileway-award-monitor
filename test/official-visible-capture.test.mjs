import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {OFFICIAL_VISIBLE_URL,validateVisibleCapture,validateStableVisibleCaptures} from '../src/official-visible-capture.mjs';
import {parseCaptureArguments} from '../scripts/capture-official-visible.mjs';
import {validatePublication} from '../src/publication-validation.mjs';

const expected={origin:'ICN',destination:'LHR',month:'2026-12'};
const now=new Date('2026-12-16T01:00:02Z');
// Synthetic UIA contract fixture, not evidence that the live Windows provider
// exposes these exact names. Unsupported actual structures must stop the reader.
function fixture(){
  const element=(ordinal,control_type,name,extra={})=>({ordinal,control_type,name,enabled:true,in_trip_navigation:false,...extra});
  return {schema_version:1,capture_kind:'KOREAN_AIR_PUBLIC_VISIBLE_UIA',captured_at:'2026-12-16T01:00:00Z',
    browser:'chrome',matching_windows:1,document_count:1,window_id:'12345',url:OFFICIAL_VISIBLE_URL,
    elements:[element(0,'Text','보너스 좌석 상황'),element(1,'Text','출발지 서울/인천'),element(2,'Text','ICN'),
      element(3,'Text','도착지 런던/히스로'),element(4,'Text','LHR'),element(5,'Group','가는 여정'),
      element(6,'Button','2026년 12월 2026년 12월',{in_trip_navigation:true}),
      element(8,'Text','대한민국 시간 (2026년 12월 16일 01:30)'),element(9,'Text','프레스티지석 보너스'),
      ...Array.from({length:31},(_,i)=>{
        const day=i+1,weekday='일월화수목금토'[new Date(Date.UTC(2026,11,day)).getUTCDay()]+'요일';
        const label=day===18?' 프레스티지석 좌석승급':day===19?' 프레스티지석 보너스 일등석 보너스/좌석승급':day===20?' 일등석 좌석승급':'';
        return element(20+i,'Button',`${day}일, ${weekday}${label}`,{enabled:day>=16});
      })]};
}
const verify=snapshot=>validateVisibleCapture(snapshot,expected,{now});
function rejectsCode(snapshot,code){assert.throws(()=>verify(snapshot),error=>error.code===code);}

test('observes only explicit O/A awards without manufacturing seat counts or unavailable rows',()=>{
  const result=verify(fixture());
  assert.equal(result.origin,'ICN');assert.equal(result.destination,'LHR');assert.equal(result.month,'2026-12');
  assert.equal(result.source_updated_at,'2026년 12월 16일 01:30');
  assert.equal(result.observed_dates.length,16);
  assert.deepEqual(result.rows.map(row=>[row.date,row.fareClass]),[['2026-12-19','O'],['2026-12-19','A']]);
  assert.ok(result.rows.every(row=>row.seats===null&&row.flight===null&&row.available===true));
  assert.equal(result.days.find(day=>day.date==='2026-12-18').prestige,'unknown');
  assert.equal(result.days.find(day=>day.date==='2026-12-20').first,'unknown');
  assert.equal(result.days.find(day=>day.date==='2026-12-16').prestige,'unknown');
  assert.equal(result.days.find(day=>day.date==='2026-12-19').first_availability_type,'AWARD_OR_UPGRADE');
  assert.equal(result.rows.find(row=>row.fareClass==='A').availabilityType,'AWARD_OR_UPGRADE');
  assert.equal(result.rows.find(row=>row.fareClass==='O').availabilityType,'AWARD');
  assert.equal(result.absence_inferred,false);
  assert.equal(result.publication_eligible,false);assert.equal(result.attempt_complete,false);assert.equal(result.complete,false);
  assert.throws(()=>validatePublication(result),/Only validated/);
});

test('only an exact official HTTPS result source is accepted',()=>{
  for(const url of ['http://www.koreanair.com/booking/book-and-manage/award-seat-availability',
    'https://www.koreanair.com.evil.test/booking/book-and-manage/award-seat-availability',
    'https://www.koreanair.com@evil.test/',OFFICIAL_VISIBLE_URL+'?token=secret',
    OFFICIAL_VISIBLE_URL+'#booking',OFFICIAL_VISIBLE_URL+'?hl=ko&hl=ko',OFFICIAL_VISIBLE_URL+'?hl=en',
    'https://www.koreanair.com:8443/booking/book-and-manage/award-seat-availability',
    'https://www.koreanair.com/booking','https://www.roamile.com/']){
    const snapshot=fixture();snapshot.url=url;rejectsCode(snapshot,'WRONG_SOURCE');
  }
  const snapshot=fixture();delete snapshot.url;rejectsCode(snapshot,'URL_UNVERIFIED');
  const korean=fixture();korean.url=OFFICIAL_VISIBLE_URL+'?hl=ko';assert.equal(verify(korean).source,OFFICIAL_VISIBLE_URL);
});

test('First combined award/upgrade labels retain their qualification and upgrade-only is not an award',()=>{
  const snapshot=fixture();snapshot.elements.find(e=>e.name.startsWith('21일,')).name+=' 일등석 보너스';
  const result=verify(snapshot),first=result.rows.filter(row=>row.cabin==='FIRST');
  assert.deepEqual(first.map(row=>[row.date,row.availabilityType]),[['2026-12-19','AWARD_OR_UPGRADE'],['2026-12-21','AWARD']]);
  assert.equal(result.days.find(day=>day.date==='2026-12-20').first,'unknown');
  assert.equal(result.days.find(day=>day.date==='2026-12-20').first_availability_type,null);
});

test('expected arguments cannot supply missing or different observed route or month',()=>{
  const wrongRoute=fixture();wrongRoute.elements.find(e=>e.name==='LHR').name='CDG';rejectsCode(wrongRoute,'QUERY_MISMATCH');
  const missingRoute=fixture();missingRoute.elements=missingRoute.elements.filter(e=>e.name!=='ICN');rejectsCode(missingRoute,'ROUTE_UNVERIFIED');
  const wrongMonth=fixture();wrongMonth.elements.find(e=>e.in_trip_navigation).name='2027년 1월';rejectsCode(wrongMonth,'QUERY_MISMATCH');
  const missingMonth=fixture();missingMonth.elements=missingMonth.elements.filter(e=>!e.in_trip_navigation);rejectsCode(missingMonth,'MONTH_UNVERIFIED');
  const wrongContext=fixture();wrongContext.elements.find(e=>e.in_trip_navigation).in_trip_navigation=false;rejectsCode(wrongContext,'MONTH_UNVERIFIED');
});

test('partial, duplicate and unsupported day observations stop rather than imply no seats',()=>{
  const partial=fixture();partial.elements=partial.elements.filter(e=>!e.name.startsWith('21일,'));rejectsCode(partial,'INCOMPLETE_DAYS');
  const duplicate=fixture();duplicate.elements.push({...duplicate.elements.find(e=>e.name.startsWith('19일,')),ordinal:90});rejectsCode(duplicate,'DUPLICATE_DAYS');
  const unknown=fixture();unknown.elements.find(e=>e.name.startsWith('19일,')).name+=' 특별석';rejectsCode(unknown,'UNSUPPORTED_DAY_LABEL');
  const invalid=fixture();invalid.elements.find(e=>e.name.startsWith('19일,')).name='19일, 월요일 프레스티지석 보너스';rejectsCode(invalid,'INVALID_DAY');
  const empty=fixture();empty.elements=empty.elements.filter(e=>!/일,/.test(e.name));rejectsCode(empty,'CALENDAR_NOT_READY');
});

test('a full calendar without explicit O/A labels remains unknown, never zero inventory',()=>{
  const snapshot=fixture();snapshot.elements=snapshot.elements.map(e=>e.control_type==='Button'&&/일,/.test(e.name)?
    {...e,name:e.name.replace(/(요일).*$/,'$1')}:e);
  const result=verify(snapshot);
  assert.equal(result.rows.length,0);assert.equal(result.absence_inferred,false);
  assert.ok(result.days.every(day=>day.prestige==='unknown'&&day.first==='unknown'));
  snapshot.elements=snapshot.elements.filter(e=>e.name!=='프레스티지석 보너스');rejectsCode(snapshot,'SEAT_LABELS_UNVERIFIED');
});

test('missing, conflicting and invalid source times are never replaced with the local clock',()=>{
  const missing=fixture();missing.elements=missing.elements.filter(e=>!e.name.includes('대한민국 시간'));rejectsCode(missing,'SOURCE_TIME_UNVERIFIED');
  for(const value of ['대한민국 시간 (2026년 2월 30일 01:30)','대한민국 시간 (2026년 12월 17일 01:30)',
    '대한민국 시간 (2026년 12월 16일 25:30)']){
    const snapshot=fixture();snapshot.elements.find(e=>e.name.includes('대한민국 시간')).name=value;rejectsCode(snapshot,'SOURCE_TIME_UNVERIFIED');
  }
  const conflicting=fixture();conflicting.elements.push({ordinal:95,control_type:'Text',name:'대한민국 시간 (2026년 12월 15일 01:30)',enabled:true,in_trip_navigation:false});
  rejectsCode(conflicting,'SOURCE_TIME_UNVERIFIED');
  const stale=fixture();stale.elements.find(e=>e.name.includes('대한민국 시간')).name='대한민국 시간 (2026년 11월 12일 01:30)';
  const result=verify(stale);assert.equal(result.source_status,'delayed');assert.equal(result.full_collection_verified,false);
});

test('missing result, unavailable messages, multiple windows and stale captures cannot pass',()=>{
  const loading=fixture();loading.elements[0].name='보너스 좌석 조회';rejectsCode(loading,'RESULT_NOT_READY');
  const denied=fixture();denied.elements.push({ordinal:96,control_type:'Text',name:'검색하신 여정은 조회가 불가합니다.',enabled:true,in_trip_navigation:false});rejectsCode(denied,'OFFICIAL_RESULT_UNAVAILABLE');
  for(const update of [{matching_windows:2},{document_count:2},{browser:'firefox'},{captured_at:'2026-12-15T00:00:00Z'}]){
    rejectsCode({...fixture(),...update},'CAPTURE_UNVERIFIED');
  }
});

test('two independent reads must show the same window and observations',()=>{
  const first=fixture(),second=fixture();second.captured_at='2026-12-16T01:00:01Z';
  const result=validateStableVisibleCaptures(first,second,expected,{now});assert.equal(result.stable_observations,2);
  second.window_id='54321';assert.throws(()=>validateStableVisibleCaptures(first,second,expected,{now}),e=>e.code==='SCREEN_CHANGED');
  second.window_id=first.window_id;second.elements.find(e=>e.name.startsWith('21일,')).name+=' 프레스티지석 보너스';
  assert.throws(()=>validateStableVisibleCaptures(first,second,expected,{now}),e=>e.code==='SCREEN_CHANGED');
});

test('CLI validates inputs, has no publish/output override, and refuses non-Windows without writing',()=>{
  assert.deepEqual(parseCaptureArguments(['--origin','ICN','--destination','LHR','--month','2026-12']),expected);
  for(const args of [[],['--origin','ICN','--destination','LHR','--month','2026-13'],
    ['--origin','ICN','--origin','CDG'],['--output','public-data/snapshot.json'],['--publish','true']])assert.throws(()=>parseCaptureArguments(args));
  if(process.platform!=='win32'){
    const filename=new URL('../data/official-visible-capture.json',import.meta.url);
    const before=fs.existsSync(filename)?fs.readFileSync(filename):null;
    const result=spawnSync(process.execPath,['scripts/capture-official-visible.mjs','--origin','ICN','--destination','LHR','--month','2026-12'],
      {cwd:new URL('..',import.meta.url),encoding:'utf8'});
    assert.equal(result.status,1);assert.equal(JSON.parse(result.stderr).code,'WINDOWS_REQUIRED');
    assert.deepEqual(fs.existsSync(filename)?fs.readFileSync(filename):null,before);
  }
});
