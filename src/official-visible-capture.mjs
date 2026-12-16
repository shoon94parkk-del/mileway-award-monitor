// Validate a read-only observation of a calendar the user already opened.
// This module never starts a browser, requests inventory, or publishes data.
import {dailySourceIsStale,parseSourceUpdatedAt} from './source-timestamp.mjs';

export const OFFICIAL_VISIBLE_URL='https://www.koreanair.com/booking/book-and-manage/award-seat-availability';
export class VisibleCaptureError extends Error{
  constructor(code,message){super(message);this.name='VisibleCaptureError';this.code=code;}
}
const fail=(code,message)=>{throw new VisibleCaptureError(code,message);};
const text=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():'';
const knownLabels=['일등석 보너스/좌석승급','프레스티지석 좌석승급','프레스티지석 보너스','일반석 보너스','일등석 좌석승급','일등석 보너스'];
const dateOnly=value=>value.toISOString().slice(0,10);
const kstDate=now=>dateOnly(new Date(now.getTime()+9*60*60*1000));

export function validateExpectedVisibleQuery(expected){
  if(!expected||!/^[A-Z]{3}$/.test(expected.origin||'')||
     !/^[A-Z]{3}$/.test(expected.destination||'')||expected.origin===expected.destination||
     (expected.origin!=='ICN'&&expected.destination!=='ICN')||
     !/^20\d{2}-(0[1-9]|1[0-2])$/.test(expected.month||''))
    fail('INVALID_EXPECTATION','비교할 인천 출발/도착 공항 코드와 YYYY-MM 월을 지정해 주세요.');
  return {origin:expected.origin,destination:expected.destination,month:expected.month};
}

function officialUrl(value){
  let url;
  try{url=new URL(value);}catch{fail('URL_UNVERIFIED','브라우저 주소에서 공식 HTTPS 페이지를 확인하지 못했습니다.');}
  const canonical=url.origin+url.pathname;
  if(url.username||url.password||url.port||url.hash||!['','?hl=ko'].includes(url.search)||
     ![OFFICIAL_VISIBLE_URL,OFFICIAL_VISIBLE_URL+'/'].includes(canonical))
    fail('WRONG_SOURCE','대한항공 공식 공개 보너스 좌석 조회 주소가 아닙니다.');
  return OFFICIAL_VISIBLE_URL;
}

function readRoute(elements,label,headingOrdinal,firstDayOrdinal){
  const candidates=elements.filter(e=>e.control_type==='Text'&&e.ordinal>headingOrdinal&&
    e.ordinal<firstDayOrdinal&&new RegExp('^'+label+'(?:\\s|$)').test(e.name));
  if(candidates.length!==1)fail('ROUTE_UNVERIFIED','결과 화면의 출발지와 도착지를 하나로 확인하지 못했습니다.');
  const anchor=candidates[0];
  let codes=anchor.name.match(/\b[A-Z]{3}\b/g)||[];
  if(!codes.length){
    const nextLabel=elements.find(e=>e.ordinal>anchor.ordinal&&e.ordinal<firstDayOrdinal&&/^(출발지|도착지)(?:\s|$)/.test(e.name));
    codes=elements.filter(e=>e.control_type==='Text'&&e.ordinal>anchor.ordinal&&
      e.ordinal<=anchor.ordinal+8&&e.ordinal<(nextLabel?.ordinal??firstDayOrdinal)&&/^[A-Z]{3}$/.test(e.name)).map(e=>e.name);
  }
  if(codes.length!==1)fail('ROUTE_UNVERIFIED','공식 결과의 공항 코드가 없거나 모호합니다.');
  return codes[0];
}

function readSourceTime(elements,capturedAt){
  const candidates=[];
  for(const element of elements.filter(e=>/(대한민국|한국)\s*시간/.test(e.name))){
    let found=parseSourceUpdatedAt(element.name);
    if(!found){
      const times=elements.filter(e=>e.control_type==='Text'&&e.ordinal>element.ordinal&&
        e.ordinal<=element.ordinal+5&&/^\(?\s*20\d{2}년\s*\d{1,2}월\s*\d{1,2}일\s*\d{1,2}:\d{2}\s*\)?$/.test(e.name));
      if(times.length===1)found=parseSourceUpdatedAt(element.name+' '+times[0].name);
    }
    if(found)candidates.push(found);
  }
  const values=[...new Set(candidates)];
  if(values.length!==1)fail('SOURCE_TIME_UNVERIFIED','공식 화면의 대한민국 시간 원천 갱신 표시가 없거나 서로 다릅니다.');
  const parts=values[0].match(/^(20\d{2})년 (\d{1,2})월 (\d{1,2})일 (\d{2}):(\d{2})$/);
  if(!parts)fail('SOURCE_TIME_UNVERIFIED','원천 시각 형식을 확인하지 못했습니다.');
  const [,year,month,day,hour,minute]=parts.map(Number);
  const date=new Date(Date.UTC(year,month-1,day,hour,minute));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()+1!==month||date.getUTCDate()!==day||
     hour>23||minute>59||date.getTime()-9*3600000>capturedAt+300000)
    fail('SOURCE_TIME_UNVERIFIED','원천 시각이 유효한 과거 또는 현재 시각이 아닙니다.');
  return values[0];
}

function readDay(element,month){
  const match=element.name.match(/^(\d{1,2})일,\s*([일월화수목금토]요일)(?:[\s,]+(.*))?$/);
  if(!match)fail('UNSUPPORTED_DAY_LABEL','날짜 버튼의 접근성 표시 형식을 지원하지 않습니다.');
  const day=Number(match[1]),date=month+'-'+String(day).padStart(2,'0');
  const instant=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(instant.getTime())||dateOnly(instant)!==date||
     match[2]!=='일월화수목금토'[instant.getUTCDay()]+'요일')
    fail('INVALID_DAY','달력의 일자 또는 요일이 표시 월과 맞지 않습니다.');
  const tail=text(match[3]);
  let remainder=tail;
  for(const label of knownLabels)remainder=remainder.replaceAll(label,' ');
  remainder=remainder.replace(/성수기|비수기|공휴일|선택됨|오늘|선택 불가|선택할 수 없음|사용할 수 없음/g,' ').replace(/[\s,·]+/g,'');
  if(remainder)fail('UNSUPPORTED_DAY_LABEL','모르는 좌석 또는 날짜 표시가 있어 해석을 중단했습니다.');
  // Absence of a label is unknown. It is never a negative inventory observation.
  const prestige=element.enabled&&tail.includes('프레스티지석 보너스');
  const first=element.enabled&&tail.includes('일등석 보너스');
  return {date,label:element.name,prestige:prestige?'observed_available':'unknown',
    first:first?'observed_available':'unknown',
    prestige_availability_type:prestige?'AWARD':null,
    first_availability_type:first?(tail.includes('일등석 보너스/좌석승급')?'AWARD_OR_UPGRADE':'AWARD'):null};
}

export function validateVisibleCapture(snapshot,expected,{now=new Date()}={}){
  expected=validateExpectedVisibleQuery(expected);
  const capturedAt=Date.parse(snapshot?.captured_at||'');
  if(snapshot?.schema_version!==1||snapshot?.capture_kind!=='KOREAN_AIR_PUBLIC_VISIBLE_UIA'||
     !['chrome','msedge'].includes(snapshot?.browser)||snapshot?.matching_windows!==1||
     snapshot?.document_count!==1||!/^\d+$/.test(snapshot?.window_id||'')||
     !Number.isFinite(capturedAt)||capturedAt>now.getTime()+10000||now.getTime()-capturedAt>300000)
    fail('CAPTURE_UNVERIFIED','현재의 단일 Chrome/Edge 공식 화면 관측임을 확인하지 못했습니다.');
  const url=officialUrl(snapshot.url);
  if(!Array.isArray(snapshot.elements)||!snapshot.elements.length||snapshot.elements.length>300)
    fail('UNSUPPORTED_UIA_STRUCTURE','지원하는 공식 화면 접근성 요소를 읽지 못했습니다.');
  const elements=snapshot.elements.map(e=>{
    if(!Number.isInteger(e.ordinal)||e.ordinal<0||typeof e.name!=='string'||e.name.length>512||
       typeof e.enabled!=='boolean'||typeof e.in_trip_navigation!=='boolean'||
       !['Text','Button','Group','Pane','Custom','Header'].includes(e.control_type))
      fail('UNSUPPORTED_UIA_STRUCTURE','접근성 요소의 형식이 지원 범위와 다릅니다.');
    return {...e,name:text(e.name)};
  }).sort((a,b)=>a.ordinal-b.ordinal);
  if(new Set(elements.map(e=>e.ordinal)).size!==elements.length)
    fail('UNSUPPORTED_UIA_STRUCTURE','접근성 요소 순서가 중복되어 있습니다.');
  if(elements.some(e=>/검색하신 여정은 조회가 불가|Access Denied|403 Forbidden|접근이 제한|로봇이 아닙니다|captcha/i.test(e.name)))
    fail('OFFICIAL_RESULT_UNAVAILABLE','공식 결과의 조회 불가 또는 접근 제한 표시는 좌석 없음으로 처리하지 않습니다.');
  const headings=elements.filter(e=>['Text','Header'].includes(e.control_type)&&e.name==='보너스 좌석 상황');
  if(headings.length!==1)fail('RESULT_NOT_READY','보너스 좌석 상황 결과 제목이 하나로 표시되어야 합니다.');
  const buttons=elements.filter(e=>e.control_type==='Button'&&/^\d{1,2}일,/.test(e.name)&&e.ordinal>headings[0].ordinal);
  if(!buttons.length)fail('CALENDAR_NOT_READY','결과의 날짜 버튼을 읽지 못했습니다.');
  const origin=readRoute(elements,'출발지',headings[0].ordinal,buttons[0].ordinal);
  const destination=readRoute(elements,'도착지',headings[0].ordinal,buttons[0].ordinal);
  const months=elements.filter(e=>e.control_type==='Button'&&e.in_trip_navigation&&
    e.ordinal>headings[0].ordinal&&e.ordinal<buttons[0].ordinal&&/^20\d{2}년\s*\d{1,2}월/.test(e.name));
  if(months.length!==1)fail('MONTH_UNVERIFIED','가는 여정의 표시 월을 하나로 확인하지 못했습니다.');
  const monthParts=[...months[0].name.matchAll(/(20\d{2})년\s*(\d{1,2})월/g)];
  if(!monthParts.length||months[0].name.replace(/20\d{2}년\s*\d{1,2}월/g,'').trim()||
     new Set(monthParts.map(m=>m[1]+'-'+m[2])).size!==1)
    fail('MONTH_UNVERIFIED','표시 월이 모호하거나 지원하는 형식이 아닙니다.');
  const month=monthParts[0][1]+'-'+monthParts[0][2].padStart(2,'0');
  if(origin!==expected.origin||destination!==expected.destination||month!==expected.month)
    fail('QUERY_MISMATCH','실제로 표시된 노선 또는 월이 요청한 비교 조건과 다릅니다.');
  const sourceUpdatedAt=readSourceTime(elements,capturedAt);
  const days=buttons.map(button=>readDay(button,month));
  if(new Set(days.map(d=>d.date)).size!==days.length)fail('DUPLICATE_DAYS','중복 날짜 버튼이 있어 결과 영역을 확정하지 못했습니다.');
  const start=kstDate(new Date(capturedAt));
  const horizon=new Date(start+'T00:00:00Z');horizon.setUTCDate(horizon.getUTCDate()+359);
  const end=dateOnly(horizon),expectedDates=[];
  for(let day=1;day<=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();day++){
    const date=month+'-'+String(day).padStart(2,'0');if(date>=start&&date<=end)expectedDates.push(date);
  }
  if(!expectedDates.length||expectedDates.some(date=>!days.some(day=>day.date===date)))
    fail('INCOMPLETE_DAYS','표시 월의 조회 가능한 날짜를 모두 읽지 못했습니다. 창과 달력 표시를 확인해 주세요.');
  const observedDays=days.filter(day=>expectedDates.includes(day.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const vocabulary=elements.some(e=>knownLabels.some(label=>e.name.includes(label)));
  if(!vocabulary)fail('SEAT_LABELS_UNVERIFIED','공식 보너스/좌석승급 범례를 확인하지 못했습니다.');
  const rows=[];
  for(const day of observedDays)for(const [field,cabin,fareClass] of [['prestige','PRESTIGE','O'],['first','FIRST','A']]){
    if(day[field]!=='observed_available')continue;
    rows.push({date:day.date,origin,destination,cabin,fareClass,available:true,flight:null,seats:null,
      availabilityType:day[field+'_availability_type'],
      source:'KOREAN_AIR_PUBLIC_DAILY',sourcePath:'PUBLIC_UIA_VISIBLE',sourceUpdatedAt,checkedAt:snapshot.captured_at});
  }
  return {version:1,status:'single screen captured; full collection unverified',scope:'SINGLE_VISIBLE_MONTH',
    capture_method:'WINDOWS_UIA_READ_ONLY',source_type:'KOREAN_AIR_PUBLIC_DAILY',source:url,
    browser:snapshot.browser,window_id:snapshot.window_id,observed_at:snapshot.captured_at,
    origin,destination,month,source_updated_at:sourceUpdatedAt,
    source_status:dailySourceIsStale(sourceUpdatedAt,new Date(capturedAt))?'delayed':'current',
    publication_eligible:false,full_collection_verified:false,attempt_complete:false,complete:false,
    absence_inferred:false,observed_dates:expectedDates,days:observedDays,rows};
}

export function validateStableVisibleCaptures(first,second,expected,{now=new Date()}={}){
  const a=validateVisibleCapture(first,expected,{now}),b=validateVisibleCapture(second,expected,{now});
  const key=value=>JSON.stringify([value.browser,value.window_id,value.source,value.origin,value.destination,
    value.month,value.source_updated_at,value.days]);
  if(Date.parse(second.captured_at)<Date.parse(first.captured_at)||key(a)!==key(b))
    fail('SCREEN_CHANGED','두 번 읽는 동안 창·노선·월·원천 시각 또는 달력 내용이 바뀌었습니다.');
  return {...b,stable_observations:2};
}
