import fs from 'node:fs';
import {watchPublicAccess} from './public-access-limit.mjs';
import {watchPublicQueryDiagnostics} from './public-query-diagnostics.mjs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {PUBLIC_URL,PUBLIC_API,readPublicCalendar,parsePublicCalendar,parsePublicApi,monthRange} from './public-calendar.mjs';
import {queryPublicSeatMonth} from './public-direct-client.mjs';
import {selectPublicMonth} from './public-month-ui.mjs';
import {readOutboundScreen} from './outbound-ui-collector.mjs';
import {writePublicReport} from './public-report.mjs';
import {claimCollection} from './collection-lock.mjs';
import {candidateRegionLabels,parseDestinationButton,validateDiscovery,prioritizeRoutes,collectionGroup} from './route-discovery.mjs';
import {openPublicPage} from './public-navigation.mjs';
import {openPublicAirportRegion,choosePublicAirport,closePublicAirportRegion,selectPublicOneWay,dismissPublicCookies,hasModernAirportUi} from './public-ui.mjs';
import {readLatestSourceUpdatedAt} from './source-observer.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const NETWORK_ARGS=['--disable-http2','--disable-quic'];
let pw;
try { pw=require('playwright'); } catch {
  const bundled=path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE,'AppData','Local'),'..','..','.cache','codex-runtimes','codex-primary-runtime','dependencies','node','node_modules','playwright');
  pw=require(bundled);
}
const value=(flag,fallback)=>{const i=process.argv.indexOf(flag);return i<0?fallback:process.argv[i+1]};
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const start=value('--start',today);
const horizon=new Date(`${today}T00:00:00Z`);horizon.setUTCDate(horizon.getUTCDate()+359);
const end=value('--end',horizon.toISOString().slice(0,10));
const months=monthRange(start,end);
const only=value('--route',null)?.split(',');
const groupOnly=value('--group',null);
if(groupOnly&&!['유럽','미주','오세아니아','아시아'].includes(groupOnly))throw Error('Unknown collection group');
const intervalMs=Math.max(2000,Number(value('--interval-ms','5000')));
const directIntervalMs=Math.max(500,Number(value('--direct-interval-ms',process.env.COLLECT_DIRECT_INTERVAL_MS||'1000')));
const directAfterFirst=process.argv.includes('--direct-after-first')||process.env.MILEWAY_DIRECT_API==='1';
const maxRetries=Math.max(1,Math.min(5,Number(value('--max-retries','3'))));
const stopFile=value('--stop-file',null);
const checkStop=()=>{if(stopFile&&fs.existsSync(stopFile))throw Error('Collection stopped by user');};
if(!Number.isFinite(intervalMs)||!Number.isFinite(directIntervalMs)||!Number.isFinite(maxRetries)) throw new Error('Invalid collector option');
const output=path.resolve(value('--output',path.join(root,'data','public')));fs.mkdirSync(output,{recursive:true});
const releaseCollection=claimCollection(path.join(output,'collection.lock'));
const previous=process.argv.includes('--resume')&&fs.existsSync(path.join(output,'results.json'))?JSON.parse(fs.readFileSync(path.join(output,'results.json'),'utf8')):null;
const report={source:PUBLIC_URL,source_type:'KOREAN_AIR_PUBLIC_DAILY',started_at:new Date().toISOString(),start_date:start,end_date:end,complete:false,attempt_complete:false,coverage:[],unqueryable:[],failed:[],errors:[],rows:[],collection_engine:directAfterFirst?'HYBRID_DIRECT_VERIFIED':'UI',acceleration:{ui_months:0,direct_months:0,direct_fallbacks:0,direct_verification_calls:0,direct_templates_verified:0,direct_verification_failures:0}};
const writeJson=(name,value)=>{const file=path.join(output,name),temporary=file+'.tmp';fs.writeFileSync(temporary,JSON.stringify(value,null,2));fs.renameSync(temporary,file);};
const save=()=>{writeJson('results.json',report);writeJson('available.json',{...report,rows:report.rows.filter(r=>r.available)});writePublicReport(report,output);};
const db=new DatabaseSync(path.join(output,'seats.db'));
db.exec('CREATE TABLE IF NOT EXISTS snapshots (origin TEXT, destination TEXT, month TEXT, checked_at TEXT, source_updated_at TEXT, snapshot_json TEXT, PRIMARY KEY(origin,destination,month));');
const store=db.prepare('INSERT OR REPLACE INTO snapshots VALUES (?,?,?,?,?,?)');
const edge=[process.env.KE_BROWSER_EXECUTABLE,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&fs.existsSync(p));
const standardChrome=process.env.MILEWAY_STANDARD_CHROME==='1';
const browser=await pw.chromium.launch(standardChrome?{
  channel:'chrome',headless:process.argv.includes('--headless'),
  ...(process.env.MILEWAY_HTTP1_COMPAT==='1'?{args:['--disable-http2','--disable-quic']}:{})
}:{...(edge?{executablePath:edge}:{}),args:NETWORK_ARGS,headless:process.argv.includes('--headless')});
const browserContext=await browser.newContext({
  locale:'ko-KR',viewport:{width:1280,height:900},
  ...(standardChrome?{timezoneId:'Asia/Seoul'}:{})
});
const page=await browserContext.newPage();
if(standardChrome)console.log('PUBLIC BROWSER: installed Chrome; native HTTP/2, cookies and cache; no custom protocol flags');
const publicAccess=watchPublicAccess(page);
let queryDiagnostics=null;
if(process.env.MILEWAY_QUERY_DIAGNOSTICS==='1'){
  try{queryDiagnostics=watchPublicQueryDiagnostics(page);}
  catch{console.error('Public query diagnostics could not be attached.');}
}
page.setDefaultTimeout(20000);
const pending=new Set();
let apiErrors=[];
let lastPublicResponse=null;
const isPublicSeatApi=url=>url===PUBLIC_API||url.startsWith(PUBLIC_API+'?');
page.on('request',r=>{if(isPublicSeatApi(r.url()))pending.add(r);});
page.on('requestfinished',r=>pending.delete(r));
page.on('requestfailed',r=>{if(pending.has(r))apiErrors.push({url:r.url(),error:r.failure()?.errorText});pending.delete(r);});
page.on('response',r=>{if(isPublicSeatApi(r.url())&&r.status()>=400)apiErrors.push({url:r.url(),status:r.status()});});
if(process.argv.includes('--diagnose')) page.on('response',async r=>{
  if(isPublicSeatApi(r.url())) {
    try {
      const data=await r.json();
      const name=new URL(r.url()).pathname.replace(/[^a-zA-Z0-9]/g,'_');
      fs.writeFileSync(path.join(output,`${name}.json`),JSON.stringify({url:r.url(),method:r.request().method(),body:r.request().postData(),data},null,2));
      console.log(`PUBLIC API ${r.status()} ${new URL(r.url()).pathname}`);
    } catch {}
  }
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const waitForMonth=()=>page.waitForResponse(r=>isPublicSeatApi(r.url()),{timeout:30000});
async function regionList(kind,region) {
  return openPublicAirportRegion(page,kind,region);
}
async function discoverDestinationRegions() {
  if(await hasModernAirportUi(page)){
    // The new public UI displays all regions as tabs. Keep the original
    // monitored-group scope and do not expand to unrelated airports.
    return ['미주','동남아시아/서남아시아','유럽','대양주/괌'];
  }
  await page.locator('[id^="destinationBtn"]').click();
  await page.getByRole('button',{name:'모든 지역 보기',exact:true}).click();
  const texts=await page.locator('[id^="acc-panel-mobile-web"]:visible button:visible').allTextContents();
  const regions=candidateRegionLabels(texts);
  await page.getByRole('button',{name:'닫기',exact:true}).click();
  if(!regions.length)throw new Error('No destination regions discovered from Korean Air public selector');
  return regions;
}
async function dismissCookie(){
  await dismissPublicCookies(page);
}
async function initializeSearchPage(expectedSourceUpdatedAt=null) {
  queryDiagnostics?.setPhase('init');
  publicAccess.throwIfBlocked();
  pending.clear();apiErrors=[];lastPublicResponse=null;
  await openPublicPage(page);
  await dismissCookie();
  await choosePublicAirport(page,'departure','대한민국','ICN');
  await selectPublicOneWay(page);
  const sourceUpdatedAt=await readLatestSourceUpdatedAt(page,{sampleMs:8000,intervalMs:750});
  if(!sourceUpdatedAt) throw new Error('Missing public data update timestamp');
  if(expectedSourceUpdatedAt&&sourceUpdatedAt!==expectedSourceUpdatedAt) {
    throw new Error(`Public source timestamp changed during collection: ${expectedSourceUpdatedAt} -> ${sourceUpdatedAt}`);
  }
  return sourceUpdatedAt;
}
async function assertSourceStillCurrent() {
  const observed=await readLatestSourceUpdatedAt(page,{sampleMs:1800,intervalMs:600});
  if(!observed)throw new Error('Missing public data update timestamp during collection');
  if(report.source_updated_at&&observed!==report.source_updated_at)throw new Error(`Public source timestamp changed during collection: ${report.source_updated_at} -> ${observed}`);
}
async function selectDestination(route) {
  await choosePublicAirport(page,'destination',route.region,route.code);
}
function seatSignature(data,route,monthKey){
  const options={origin:'ICN',destination:route.code,month:monthKey,startDate:start,endDate:end,sourceUpdatedAt:report.source_updated_at};
  return parsePublicApi(data,options).map(row=>[row.date,row.flight,row.departureTime||'',row.cabin,row.fareClass,row.available?'1':'0'].join('|')).sort().join('\n');
}
async function verifyDirectTemplate(route,monthKey,template,uiData){
  report.acceleration.direct_verification_calls++;
  try{
    pending.clear();apiErrors=[];
    const result=await queryPublicSeatMonth(page,template,{origin:'ICN',destination:route.code,month:monthKey});
    if(seatSignature(result.data,route,monthKey)!==seatSignature(uiData,route,monthKey))throw new Error('Direct/API UI seat signature mismatch');
    report.acceleration.direct_templates_verified++;
    console.log(`${route.code} ${monthKey}: DIRECT TEMPLATE VERIFIED`);
    await sleep(directIntervalMs);
    save();
    return true;
  }catch(error){
    publicAccess.throwIfBlocked();
    if(/ACCESS_LIMIT/.test(error.message))throw error;
    report.acceleration.direct_verification_failures++;
    console.warn(`${route.code} ${monthKey}: DIRECT TEMPLATE VERIFY FAILED; UI-only for this route: ${error.message}`);
    save();
    return false;
  }
}
function storeDirectResult(route,monthKey,data){
  report.acceleration.direct_months++;
  if(data.departureAirport==='ICN'&&data.arrivalAirport===route.code&&Array.isArray(data.flightList)&&data.flightList.length===0){
    const notice='검색하신 여정은 조회가 불가합니다.';
    const record={destination:route.code,month:monthKey,status:'UNQUERYABLE',reason:notice,checked_at:new Date().toISOString(),engine:'DIRECT_API'};
    report.unqueryable.push(record);store.run('ICN',route.code,monthKey,record.checked_at,report.source_updated_at,JSON.stringify({api:data,direct:true,notice}));save();
    console.log(`${route.code} ${monthKey}: DIRECT UNQUERYABLE`);
    return;
  }
  const options={origin:'ICN',destination:route.code,month:monthKey,startDate:start,endDate:end,sourceUpdatedAt:report.source_updated_at};
  const rows=parsePublicApi(data,options);
  const dayCount=new Set(data.flightList.map(day=>day.departureDate)).size;
  report.rows.push(...rows.map(r=>({...r,region:route.region})));
  report.coverage.push({destination:route.code,month:monthKey,days:dayCount,flightClassRows:rows.length,engine:'DIRECT_API'});
  store.run('ICN',route.code,monthKey,new Date().toISOString(),report.source_updated_at,JSON.stringify({api:data,direct:true}));
  save();
  console.log(`${route.code} ${monthKey}: DIRECT ${dayCount} flight days, ${rows.filter(r=>r.available).length} flight/class matches`);
}
async function collectMonthDirect(route,monthKey,template){
  publicAccess.throwIfBlocked();
  checkStop();pending.clear();apiErrors=[];lastPublicResponse=null;
  const result=await queryPublicSeatMonth(page,template,{origin:'ICN',destination:route.code,month:monthKey});
  lastPublicResponse={request:JSON.stringify(result.body),data:result.data,direct:true};
  const deadline=Date.now()+5000;
  while(pending.size&&Date.now()<deadline)await sleep(100);
  if(pending.size||apiErrors.length)throw new Error('Incomplete direct public seat API response: '+JSON.stringify(apiErrors));
  storeDirectResult(route,monthKey,result.data);
  await sleep(directIntervalMs);
}
async function collectMonth(route,monthKey) {
  publicAccess.throwIfBlocked();
  checkStop();pending.clear();apiErrors=[];lastPublicResponse=null;
  const layout=await selectPublicMonth(page,monthKey);
  publicAccess.throwIfBlocked();
  const responsePromise=waitForMonth();
  await page.getByRole('button',{name:'조회',exact:true}).click();
  const response=await responsePromise;
  if(!response.ok()) throw new Error(`${[403,429].includes(response.status())?'ACCESS_LIMIT ':''}Public API returned ${response.status()}`);
  const data=await response.json();
  lastPublicResponse={request:response.request().postData(),data};
  let requested;
  try { requested=JSON.parse(lastPublicResponse.request); } catch { throw new Error('Public API request body was not valid JSON'); }
  if(requested.departureAirport!=='ICN'||requested.arrivalAirport!==route.code||requested.departureDate!==monthKey.replace('-','')+'01') throw new Error('Unexpected public request parameters');
  report.acceleration.ui_months++;
  if(data.departureAirport==='ICN'&&data.arrivalAirport===route.code&&Array.isArray(data.flightList)&&data.flightList.length===0){
    const notice='검색하신 여정은 조회가 불가합니다.';
    if(layout==='legacy')await page.getByText(notice,{exact:true}).waitFor({state:'visible'});
    const record={destination:route.code,month:monthKey,status:'UNQUERYABLE',reason:notice,checked_at:new Date().toISOString(),engine:'UI'};
    report.unqueryable.push(record);store.run('ICN',route.code,monthKey,record.checked_at,report.source_updated_at,JSON.stringify({api:data,notice}));save();
    console.log(`${route.code} ${monthKey}: UNQUERYABLE (not unavailable seats)`);
    if(layout==='legacy')await page.getByRole('button',{name:'확인',exact:true}).click();await sleep(intervalMs);return requested;
  }
  if(layout==='modern'){
    // The redesigned page no longer provides the legacy day_ nodes.
    // Keep the same flight-level O/A parser and route/month verification.
    // Never infer availability if the public API request fails.
    const options={origin:'ICN',destination:route.code,month:monthKey,startDate:start,endDate:end,sourceUpdatedAt:report.source_updated_at};
    const rows=parsePublicApi(data,options);
    const dayCount=new Set(data.flightList.map(day=>day.departureDate)).size;
    report.rows.push(...rows.map(r=>({...r,region:route.region})));
    report.coverage.push({destination:route.code,month:monthKey,days:dayCount,flightClassRows:rows.length,engine:'UI'});
    store.run('ICN',route.code,monthKey,new Date().toISOString(),report.source_updated_at,JSON.stringify({api:data,ui_layout:'modern'}));
    save();
    console.log(`${route.code} ${monthKey}: MODERN UI ${dayCount} flight days, ${rows.filter(r=>r.available).length} available flight/class matches`);
    await sleep(intervalMs);
    return requested;
  }
  await page.locator('#travelCalendarPopup [id^="day_"]').first().waitFor();
  await sleep(intervalMs);
  const deadline=Date.now()+30000;
  while(pending.size&&Date.now()<deadline) await sleep(250);
  if(pending.size||apiErrors.length) throw new Error('Incomplete public seat API response: '+JSON.stringify(apiErrors));
  const expected=monthKey.split('-').map(Number);
  const expectedLabel=new RegExp(`${expected[0]}년\\s*${expected[1]}월`);
  let snapshot=await page.evaluate(readPublicCalendar);
  const renderDeadline=Date.now()+15000;
  while(!expectedLabel.test(snapshot.month)&&Date.now()<renderDeadline){await sleep(500);snapshot=await page.evaluate(readPublicCalendar);}
  if(!expectedLabel.test(snapshot.month)) {
    fs.writeFileSync(path.join(output,'last-calendar-error.json'),JSON.stringify({expected:monthKey,snapshot,api:data},null,2));
    throw new Error(`Calendar month did not advance: expected ${monthKey}, got ${snapshot.month}`);
  }
  const options={origin:'ICN',destination:route.code,month:monthKey,startDate:start,endDate:end,sourceUpdatedAt:report.source_updated_at};
  const calendarRows=parsePublicCalendar(snapshot,options);
  const rows=parsePublicApi(data,options);
  for(const displayed of calendarRows.filter(r=>r.available!==null)) {
    const apiAvailable=rows.some(r=>r.date===displayed.date&&r.cabin===displayed.cabin&&r.available);
    if(apiAvailable!==displayed.available) throw new Error(`API/calendar mismatch: ${displayed.date} ${displayed.cabin}`);
  }
  report.rows.push(...rows.map(r=>({...r,region:route.region})));
  report.coverage.push({destination:route.code,month:monthKey,days:calendarRows.length/2,flightClassRows:rows.length,engine:'UI'});
  store.run('ICN',route.code,monthKey,new Date().toISOString(),report.source_updated_at,JSON.stringify({calendar:snapshot,api:data}));
  save();
  console.log(`${route.code} ${monthKey}: UI ${calendarRows.length/2} days, ${rows.filter(r=>r.available).length} flight/class matches`);
  await page.locator('#travelCalendarCloseBtn').click();
  return requested;
}
async function writeFailureDiagnostic(route,monthKey,attempt,error) {
  fs.writeFileSync(path.join(output,'last-public-error.json'),JSON.stringify({destination:route.code,month:monthKey,attempt,message:error.message,response:lastPublicResponse,pageText:await page.locator('body').innerText().catch(()=>''),calendar:await page.evaluate(readPublicCalendar).catch(()=>null)},null,2));
}

try {
  report.source_updated_at=await initializeSearchPage();
  if(previous&&(previous.source_updated_at!==report.source_updated_at||previous.start_date!==start||previous.end_date!==end)){
    const history=path.join(output,'history');fs.mkdirSync(history,{recursive:true});
    const stamp=(previous.source_updated_at||'unknown').replace(/[^0-9a-zA-Z]/g,'_');
    const filename=path.join(history,`${stamp}_${previous.start_date}_${previous.end_date}.json`);
    if(!fs.existsSync(filename))fs.writeFileSync(filename,JSON.stringify(previous,null,2),{flag:'wx'});
  }
  if(previous && previous.source_updated_at===report.source_updated_at && previous.start_date===start && previous.end_date===end) {
    report.rows=previous.rows||[];report.coverage=previous.coverage||[];report.unqueryable=previous.unqueryable||[];
    if(previous.acceleration)report.acceleration={...report.acceleration,...previous.acceleration};
    console.log(`Resuming ${report.coverage.length+report.unqueryable.length} saved route/months from the same daily data`);
  }
  // A single access check only needs the London picker. Full collections
  // still discover and validate every monitored region before publication.
  const probe=process.env.MILEWAY_UI_CANARY==='1'&&only?.length===1&&only[0]==='LHR'&&
    start===today&&end===today&&!directAfterFirst&&!groupOnly&&await hasModernAirportUi(page);
  const regions=probe?['유럽']:await discoverDestinationRegions();
  queryDiagnostics?.setPhase('discovery');
  const routes=[];
  if(probe){
    // selectDestination below checks the actual airport button before submit.
    routes.push({code:'LHR',region:'유럽'});
  }else for (const region of regions) {
    const buttons=await regionList('destination',region);
    const found=[];
    for(const text of await buttons.allTextContents()) {
      const route=parseDestinationButton(text,region);
      if(route&&!routes.some(r=>r.code===route.code)){routes.push(route);found.push(route);}
    }
    await closePublicAirportRegion(page);
    if(!found.length)throw new Error(`Destination region ${region} contained no airport buttons`);
  }
  if(!probe)validateDiscovery(regions,routes);
  report.routes=routes;
  report.discovery={validated:!probe,regions,route_count:routes.length};
  writeJson('route-discovery.json',{source_updated_at:report.source_updated_at,discovered_at:new Date().toISOString(),regions:regions.map(region=>({region,codes:routes.filter(r=>r.region===region).map(r=>r.code)})),routes});
  for(const region of regions)console.log(`DISCOVERY ${region}: ${routes.filter(r=>r.region===region).map(r=>r.code).join(', ')}`);
  console.log(`DISCOVERY TOTAL: ${regions.length} regions, ${routes.length} destinations`);
  const selected=prioritizeRoutes(routes.filter(r=>(!only||only.includes(r.code))&&(!groupOnly||collectionGroup(r.region)===groupOnly)));
  if(!selected.length) throw new Error('No requested route appears in the public calendar');
  report.target_routes=selected.map(r=>r.code);
  report.scope=only?'SMOKE':groupOnly?'REGION':'WORLDWIDE';
  if(groupOnly)report.collection_group=groupOnly;
  const selectedCodes=new Set(report.target_routes);
  report.rows=report.rows.filter(r=>selectedCodes.has(r.destination));
  report.coverage=report.coverage.filter(r=>selectedCodes.has(r.destination));
  report.unqueryable=report.unqueryable.filter(r=>selectedCodes.has(r.destination));
  console.log(`PUBLIC DAILY WORLDWIDE: ${selected.length} routes across ${regions.length} regions, ${months.length} months, updated ${report.source_updated_at}; engine ${report.collection_engine}`);
  if(!process.argv.includes('--discover-only')) {
  if(await hasModernAirportUi(page)){
    // The redesigned airline UI shows day/cabin availability. Read only
    // the rendered results; never call or consume API responses.
    report.collection_engine='UI_ACCESSIBLE_ONLY';
    console.log('OUTBOUND SCREEN-ONLY COLLECTION: '+selected.length+' routes, '+months.length+' months');
    let initialFormReady=true;
    for(const route of selected){
      checkStop();
      const routeMonths=months.filter(month=>!report.coverage.some(c=>c.destination===route.code&&c.month===month)&&
        !report.unqueryable.some(c=>c.destination===route.code&&c.month===month));
      let previousMonth=null,queryFormReady=false;
      for(const monthKey of routeMonths){
        let success=false,lastError;
        for(let attempt=1;attempt<=maxRetries&&!success;attempt++){
          try{
            checkStop();
            publicAccess.throwIfBlocked();
            const chronological=previousMonth&&new Date(monthKey+'-01T00:00:00Z').getTime()-
              new Date(previousMonth+'-01T00:00:00Z').getTime()<32*86400000;
            if(attempt===1&&chronological){
              queryDiagnostics?.beginQuery({origin:'ICN',destination:route.code,month:monthKey});
              await page.getByRole('navigation',{name:'가는 여정'}).getByRole('button',{name:'다음 달',exact:true}).click();
            }else{
              if(!(attempt===1&&queryFormReady)){
                if(initialFormReady){
                  initialFormReady=false;
                  await assertSourceStillCurrent();
                }else await initializeSearchPage(report.source_updated_at);
                await selectDestination(route);
              }
              await selectPublicMonth(page,monthKey);
              publicAccess.throwIfBlocked();
              queryDiagnostics?.beginQuery({origin:'ICN',destination:route.code,month:monthKey});
              await page.getByRole('button',{name:'조회',exact:true}).click();
              queryFormReady=false;
            }
            const result=await readOutboundScreen(page,{
              route,month:monthKey,start,end,sourceUpdatedAt:report.source_updated_at
            });
            publicAccess.throwIfBlocked();
            if(result.status==='UNQUERYABLE'){
              report.unqueryable.push({destination:route.code,month:monthKey,status:'UNQUERYABLE',
                reason:result.reason,checked_at:new Date().toISOString(),engine:'UI_ACCESSIBLE'});
              previousMonth=null;
              queryFormReady=true;
            }else if(result.status==='COVERED'){
              report.rows.push(...result.rows);
              report.coverage.push({destination:route.code,month:monthKey,days:result.days,
                flightClassRows:result.rows.length,engine:'UI_ACCESSIBLE'});
              previousMonth=monthKey;
            }else throw Error('Unknown airline public-screen result');
            report.acceleration.ui_months++;
            store.run('ICN',route.code,monthKey,new Date().toISOString(),report.source_updated_at,
              JSON.stringify({source:'UI_ACCESSIBLE',days:result.days,awards:result.rows.length}));
            save();
            console.log('OUTBOUND UI',route.code,monthKey,result.status,result.days,'days',result.rows.length,'award date/class markers');
            await sleep(intervalMs);
            success=true;
          }catch(error){
            publicAccess.throwIfBlocked();
            if(error.code==='ACCESS_LIMIT'||/ACCESS_LIMIT/.test(error.message))throw error;
            lastError=error;
            previousMonth=null;queryFormReady=false;
            console.error('OUTBOUND UI FAILURE',route.code,monthKey,attempt,error.message);
            if(attempt<maxRetries)await sleep(5000*attempt);
          }
        }
        if(!success){
          const failure={destination:route.code,month:monthKey,status:'FAILED',
            attempts:maxRetries,message:lastError?.message||'Unknown rendered calendar error',
            checked_at:new Date().toISOString()};
          report.failed.push(failure);
          report.errors.push({destination:route.code,month:monthKey,message:failure.message});
          save();
          throw lastError||Error('Public UI could not be verified');
        }
      }
    }
  }else{
  let activeGroup=null;
  for (const route of selected) {
    const group=collectionGroup(route.region);
    if(group!==activeGroup){activeGroup=group;console.log(`COLLECTION GROUP: ${group}`);}
    checkStop();
    await assertSourceStillCurrent();
    const routeMonths=months.filter(month=>!report.coverage.some(c=>c.destination===route.code&&c.month===month)&&!report.unqueryable.some(c=>c.destination===route.code&&c.month===month));
    if(!routeMonths.length) continue;
    await selectDestination(route);
    let directTemplate=null;
    let directVerified=false;
    let directDisabled=false;
    for(const monthKey of routeMonths) {
      let success=false,lastError=null;
      for(let attempt=1;attempt<=maxRetries;attempt++) {
        try {
          if(directAfterFirst&&directVerified&&directTemplate&&!directDisabled){
            try{
              await collectMonthDirect(route,monthKey,directTemplate);
            }catch(directError){
              publicAccess.throwIfBlocked();
              if(/ACCESS_LIMIT|Collection stopped by user|Public source timestamp changed/.test(directError.message))throw directError;
              report.acceleration.direct_fallbacks++;
              console.warn(`${route.code} ${monthKey}: DIRECT fallback to UI and disable acceleration for this route: ${directError.message}`);
              directTemplate=null;directVerified=false;directDisabled=true;
              await collectMonth(route,monthKey);
            }
          }else{
            directTemplate=await collectMonth(route,monthKey);
            if(directAfterFirst&&!directDisabled&&directTemplate&&lastPublicResponse?.data){
              directVerified=await verifyDirectTemplate(route,monthKey,directTemplate,lastPublicResponse.data);
              if(!directVerified){directDisabled=true;directTemplate=null;}
            }
          }
          success=true;break;
        } catch(e) {
          publicAccess.throwIfBlocked();
          if(/ACCESS_LIMIT|Collection stopped by user|Public source timestamp changed/.test(e.message))throw e;
          lastError=e;await writeFailureDiagnostic(route,monthKey,attempt,e);
          console.error(`${route.code} ${monthKey}: attempt ${attempt}/${maxRetries} failed: ${e.message}`);
          directTemplate=null;directVerified=false;
          if(attempt<maxRetries) {
            const backoff=Math.min(60000,5000*Math.pow(2,attempt-1));
            await sleep(backoff);
            await initializeSearchPage(report.source_updated_at);
            await selectDestination(route);
          }
        }
      }
      if(!success) {
        const failed={destination:route.code,month:monthKey,status:'FAILED',attempts:maxRetries,message:lastError?.message||'Unknown collection failure',checked_at:new Date().toISOString()};
        report.failed.push(failed);report.errors.push({destination:route.code,month:monthKey,message:failed.message});save();
        console.error(`${route.code} ${monthKey}: FAILED after ${maxRetries} attempts; continuing remaining route/months`);
        await initializeSearchPage(report.source_updated_at);
        await selectDestination(route);
        directTemplate=null;directVerified=false;
      }
    }
  }
  }
  // A refusal can arrive during the final pacing delay, after the last screen read.
  publicAccess.throwIfBlocked();
  report.complete=report.failed.length===0&&report.target_routes.every(code=>months.every(month=>report.coverage.some(c=>c.destination===code&&c.month===month)));
  report.attempt_complete=report.failed.length===0&&report.target_routes.every(code=>months.every(month=>[...report.coverage,...report.unqueryable].some(c=>c.destination===code&&c.month===month)));
  report.finished_at=new Date().toISOString();
  report.elapsed_ms=new Date(report.finished_at).getTime()-new Date(report.started_at).getTime();
  save();
  console.log(`ACCELERATION UI=${report.acceleration.ui_months} DIRECT=${report.acceleration.direct_months} VERIFIED=${report.acceleration.direct_templates_verified}/${report.acceleration.direct_verification_calls} FALLBACKS=${report.acceleration.direct_fallbacks} VERIFY_FAIL=${report.acceleration.direct_verification_failures} ELAPSED_MS=${report.elapsed_ms}`);
  console.log(`Saved ${report.rows.filter(r=>r.available).length} matches to ${output}`);
  if(report.failed.length) {
    report.failure=`${report.failed.length} route/month collections failed after retries`;
    save();process.exitCode=1;
  }
  }
} catch(e) {
  try{publicAccess.throwIfBlocked();}catch(accessError){e=accessError;}
  report.failure=e.message;report.finished_at=new Date().toISOString();report.elapsed_ms=new Date(report.finished_at).getTime()-new Date(report.started_at).getTime();
  if(e.code==='ACCESS_LIMIT'||/ACCESS_LIMIT/.test(e.message)){
    report.failure_code='ACCESS_LIMIT';report.access_limited_at=report.finished_at;
    report.complete=false;report.attempt_complete=false;
    const denial=await publicAccess.denialDiagnostic();
    if(denial){report.access_denial=denial;console.error('PUBLIC ACCESS DENIAL',JSON.stringify(denial));}
  }
  if(report.coverage.length||report.unqueryable.length||report.failed.length||report.failure_code)save();else writeJson('last-run-error.json',{at:new Date().toISOString(),message:e.message});
  console.error(e.message);process.exitCode=/ACCESS_LIMIT/.test(e.message)?75:1;
}
finally {
  if(queryDiagnostics){
    try{
      const diagnostic=queryDiagnostics.snapshot();
      writeJson('query-diagnostics.json',diagnostic);
      console.log('PUBLIC QUERY DIAGNOSTICS',JSON.stringify(diagnostic));
    }catch{console.error('Public query diagnostics could not be saved.');}
    finally{try{queryDiagnostics.dispose();}catch{}}
  }
  await browser.close();db.close();releaseCollection();
}
