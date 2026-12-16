// Common guard for retired/optional server dispatchers. It never contacts the airline.
// A failed full attempt is not permission to repeat a scan every ten minutes.
export function automaticDispatchBlockReason({cycle,status,runs,now=new Date()}){
 if(status?.cycle_id===cycle.cycle_id&&status?.collector_status==='succeeded'&&status?.source_status==='current'){
  return 'current cycle already has a fresh successful published snapshot';
 }
 for(const run of runs||[]){
  if(run.status==='queued'||run.status==='in_progress')return `collector run ${run.id} is already ${run.status}`;
 }
 if(status?.collector_status==='failed'&&status?.error_code==='ACCESS_LIMIT'){
  const retryAfter=Date.parse(status.retry_after_at||'');
  if(!Number.isFinite(retryAfter))return 'source access-limit retry time unverified; automatic dispatch blocked';
  if(now.getTime()<retryAfter)return 'source access-limit cooldown is active';
 }
 const start=Date.parse(cycle.cycle_start_utc),end=start+86400000;
 if(!Number.isFinite(start))return 'collection cycle unverified; automatic dispatch blocked';
 for(const run of runs||[]){
  const created=Date.parse(run.created_at);
  if(!Number.isFinite(created)||created<start||created>=end)continue;
  if(run.status==='completed'){
   if(run.conclusion==='success')return `collector run ${run.id} already succeeded for this cycle`;
   return `collector run ${run.id} already attempted this cycle; automatic repeated dispatch is blocked`;
  }
 }
 return '';
}
