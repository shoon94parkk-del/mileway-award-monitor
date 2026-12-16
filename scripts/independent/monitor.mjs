// Historical parsing helpers only. Roamile collection is disabled by the owner.
export const link=(route,page=1)=>{
 const [origin,destination]=route.split('-');
 return 'https://www.roamile.com/?'+new URLSearchParams({mileageScope:'koreanair',origin,destination,month:'all',cabin:'all',minSeats:'1',page});
};
export function parse(html,route,page){
 const [a,b]=route.split('-');
 const found=html.match(/총 결과<\/dt><dd>([\d,]+)개/);
 if(!found||!html.includes('name="origin" value="'+a+'"')||!html.includes('name="destination" value="'+b+'"')||!html.includes('name="mileageScope" checked="" value="koreanair"'))throw Error('검색 조건 또는 화면 형식 확인 필요');
 const total=Number(found[1].replaceAll(',',''));
 const rows=[];
 for(const card of html.split('<article class="inventory-row">').slice(1)){
  const c=card.split('class="inventory-card-mobile')[0].replaceAll('<!-- -->','');
  const date=c.match(/data-label="날짜">(\d{2})년 (\d{1,2})월 (\d{1,2})일 \([가-힣]\)\s*(오전|오후) (\d{1,2}):(\d{2})/);
  const flight=c.match(/class="inventory-flight-number">(KE\d{1,4})</)?.[1]||card.match(/class="inventory-flight-number">(KE\d{1,4})</)?.[1];
  const checked=c.match(/<time dateTime="([\dT:.Z-]+)"/)?.[1];
  const cabin=c.match(/cabin-badge--(business|first)"/)?.[1];
  if(!date||!flight||!Number.isFinite(Date.parse(checked))||!cabin||!c.includes('data-analytics-param-route="'+route+'"')||!c.includes('data-analytics-param-cabin="'+cabin+'"')||!c.includes('data-analytics-param-provider="koreanair"'))throw Error('운항편·노선·등급 확인 실패');
  const [,y,m,d,hour,h,min]=date;
  const day='20'+y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'), time=String(+h%12+(hour==='오후'?12:0)).padStart(2,'0')+':'+min;
  if(!Number.isFinite(Date.parse(day+'T'+time+'Z'))||!c.includes('data-analytics-param-month="'+day.slice(0,7)+'"'))throw Error('날짜 확인 실패');
  rows.push({route,date:day,time,flight,cabin,checked,page});
 }
 const next=html.match(/<a data-analytics-pagination="true" href="([^"]+)">다음<\/a>/)?.[1];
 if(next&&'https://www.roamile.com/'+next.replaceAll('&amp;','&')!==link(route,page+1))throw Error('페이지 확인 실패');
 if(!Number.isInteger(total)||total<rows.length||(!rows.length&&total))throw Error('결과 일치 여부 확인 필요');
 return {rows,total,next:!!next};
}

const sourceDisabled=()=>Object.assign(
 Error('Roamile collection is disabled by the owner. Mileway must use Korean Air.'),
 {code:'ROAMILE_SOURCE_DISABLED'}
);
export async function loadPage(){
 throw sourceDisabled();
}
export async function collect(){
 throw sourceDisabled();
}
