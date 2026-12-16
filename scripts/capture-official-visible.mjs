// Read the already displayed official calendar; no browser launch or query.
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {validateExpectedVisibleQuery,validateStableVisibleCaptures,VisibleCaptureError} from '../src/official-visible-capture.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const run=promisify(execFile);
export function parseCaptureArguments(args){
  const expected={};
  for(let i=0;i<args.length;i+=2){
    if(!['--origin','--destination','--month'].includes(args[i])||!args[i+1]||Object.hasOwn(expected,args[i].slice(2)))
      throw new VisibleCaptureError('INVALID_ARGUMENTS','--origin ICN --destination LHR --month YYYY-MM 형식만 지원합니다.');
    expected[args[i].slice(2)]=args[i+1];
  }
  return validateExpectedVisibleQuery(expected);
}
async function readScreen(){
  const script=path.join(root,'scripts','Read-KoreanAirPublicCalendar.ps1');
  let result;
  try{
    result=await run('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],
      {cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:1024*1024,timeout:25000});
  }catch{
    throw new VisibleCaptureError('UIA_READ_FAILED','Windows 접근성 읽기를 완료하지 못했습니다. 기존 Chrome/Edge의 공식 결과 화면을 확인해 주세요.');
  }
  let value;
  try{value=JSON.parse(result.stdout.trim().replace(/^\uFEFF/,''));}
  catch{throw new VisibleCaptureError('UIA_FORMAT_UNSUPPORTED','Windows가 지원하는 형태의 화면 진단을 반환하지 않았습니다.');}
  if(value?.status==='unverified'){
    const code=/^[A-Z_]{1,60}$/.test(value.code||'')?value.code:'UIA_UNVERIFIED';
    throw new VisibleCaptureError(code,'공식 화면 접근성 구조를 확인하지 못했습니다. 이 코드는 Windows 실제 화면에서 추가 검증이 필요합니다.');
  }
  return value;
}
export async function main(args=process.argv.slice(2)){
  if(args.length===1&&args[0]==='--help'){
    console.log('node scripts/capture-official-visible.mjs --origin ICN --destination LHR --month YYYY-MM\n'+
      'Windows에서 이미 정상 표시된 대한항공 공식 월간 달력만 읽습니다. 브라우저를 열거나 조회하지 않습니다.\n'+
      '출력: data/official-visible-capture.json. 단일 화면 확인이며 전체 수집·게시 복구를 뜻하지 않습니다.\n'+
      '현재 PC의 실제 UIA 구조는 실행으로 검증해야 하며 지원하지 않는 구조는 중단합니다.');
    return;
  }
  const expected=parseCaptureArguments(args);
  if(process.platform!=='win32')throw new VisibleCaptureError('WINDOWS_REQUIRED','기존 공식 결과 창이 열린 Windows PC에서 실행해야 합니다.');
  const first=await readScreen();await delay(350);const second=await readScreen();
  const verified=validateStableVisibleCaptures(first,second,expected);
  const directory=path.join(root,'data');fs.mkdirSync(directory,{recursive:true});
  const output=path.join(directory,'official-visible-capture.json');
  const temporary=path.join(directory,'official-visible-capture.'+process.pid+'.tmp');
  try{fs.writeFileSync(temporary,JSON.stringify(verified,null,2)+'\n',{flag:'wx'});fs.renameSync(temporary,output);}
  finally{fs.rmSync(temporary,{force:true});}
  console.log(JSON.stringify({status:verified.status,output:'data/official-visible-capture.json',
    observed_dates:verified.observed_dates.length,explicit_positive_observations:verified.rows.length,
    publication_eligible:false,full_collection_verified:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  try{await main();}catch(error){
    console.error(JSON.stringify({status:'capture unverified',code:error instanceof VisibleCaptureError?error.code:'CAPTURE_FAILED',
      message:error instanceof VisibleCaptureError?error.message:'화면 확인을 완료하지 못했습니다.',
      output_updated:false,publication_eligible:false,full_collection_verified:false}));process.exitCode=1;
  }
}
