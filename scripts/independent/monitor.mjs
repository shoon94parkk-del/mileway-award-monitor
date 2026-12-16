import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const base=path.dirname(fileURLToPath(import.meta.url));

const atomic=(p,d)=>{fs.writeFileSync(p+'.tmp',d);fs.renameSync(p+'.tmp',p)};
export const link=(route,page=1)=>{
 const [origin,destination]=route.split('-');
 return 'https://www.roamile.com/?'+new URLSearchParams({mileageScope:'koreanair',origin,destination,month:'all',cabin:'all',minSeats:'1',page});
};
const id=r=>[r.route,r.date,r.flight,r.cabin].join('|');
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
export async function loadPage(route,page,request=fetch,sleep=delay){
 for(let attempt=0;attempt<=2;attempt++){
  try{
   const response=await request(link(route,page),{signal:AbortSignal.timeout(30000),redirect:'error',
    headers:{'User-Agent':'Mileway-Local/1.0 daily personal award availability check'}});
   if(!response.ok)return {status:response.status};
   return {status:200,html:await response.text()};
  }catch(e){
   const reason=e.name==='TimeoutError'?'timeout':'transport';
   console.warn(route,page,reason,'attempt',attempt+1);
   if(attempt===2)throw Error(reason);
   await sleep(10000*(attempt+1));
  }
 }
}
export async function collect(config){
 const state=path.join(base,'scan.json');
 const start=new Date().toISOString();
 const scan={start,results:{},pages:0};
 const queue=config.routes.map(route=>({route,page:1}));
 const save=()=>atomic(state,JSON.stringify(scan));
 while(queue.length&&scan.pages<250){
  const {route,page,recheck=false}=queue.shift();
  if(scan.pages)await delay(3100);
  const info=scan.results[route]??={rows:[],pages:0,complete:false};
  scan.pages++;
  try{
   const response=await loadPage(route,page);
   if(response.status!==200){
    info.error='HTTP '+response.status;
    console.error(route,page,info.error);
    scan.stop=info.error;break;
   }
   const parsed=parse(response.html,route,page);
   info.pages++; info.total??=parsed.total;
   const keys=new Set(info.rows.map(id));
   for(const row of parsed.rows)if(!keys.has(id(row))){keys.add(id(row));info.rows.push(row)}
   if(info.total!==parsed.total||(!parsed.next&&info.total!==info.rows.length)){
    console.warn(route,page,'pagination changed');
    if(!recheck){
     delete scan.results[route];
     queue.push({route,page:1,recheck:true});
    }else info.error='inconsistent pagination';
   }else if(parsed.next&&page<80)queue.unshift({route,page:page+1,recheck});
   else if(!parsed.next)info.complete=true;
   else info.error='page limit';
  }catch(e){
   info.error=e.message.slice(0,75);
   console.error(route,page,'page validation or transport error',info.error);
   if(scan.pages<=4&&!Object.values(scan.results).some(v=>v.pages)&&scan.pages>=3){scan.stop='형식 또는 통신 오류';break}
  }finally{
   save();if(scan.pages%20===0)console.log('Public results pages checked',scan.pages);
  }
 }
 scan.end=new Date().toISOString();save();
 return scan;
}
