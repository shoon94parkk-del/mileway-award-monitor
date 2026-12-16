import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {randomBytes,createCipheriv,publicEncrypt,constants} from 'node:crypto';
import {validateShardPlan} from '../outbound-shards.mjs';
import {assertReturnShards} from '../europe-return-shards.mjs';
import {collect} from './monitor.mjs';
const routes=[...validateShardPlan().map(k=>'ICN-'+k),...assertReturnShards().map(k=>k+'-ICN')];
if(routes.length!==47||new Set(routes).size!==47)throw Error('Unexpected route list');
const scan=await collect({routes});
if(scan.stop||!routes.every(r=>scan.results[r]?.complete&&scan.results[r].rows.length===scan.results[r].total)){
 console.error('Incomplete routes',routes.filter(r=>!scan.results[r]?.complete).join(','),'pages',scan.pages,'stop',scan.stop||'none');
 throw Error('Incomplete independent scan. Preserving the previous encrypted result.');
}
const rows=Object.values(scan.results).flatMap(r=>r.rows);
const now=Date.parse(scan.end);
if(!rows.some(r=>Date.parse(r.checked)<=now&&now-Date.parse(r.checked)<86400000))throw Error('No recent evidence. Keeping prior result.');
const key=randomBytes(32),iv=randomBytes(12);
const cipher=createCipheriv('aes-256-gcm',key,iv);
const body=Buffer.concat([cipher.update(gzipSync(JSON.stringify(scan))),cipher.final(),cipher.getAuthTag()]);
const wrapped=publicEncrypt({key:fs.readFileSync(new URL('reader.pub',import.meta.url)),oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},key);
fs.writeFileSync('watch.enc',Buffer.concat([wrapped,iv,body]));
console.log('Verified all 47 routes and encrypted the result. Official inventory is unchanged.');
