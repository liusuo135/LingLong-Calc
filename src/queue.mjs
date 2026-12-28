// One queue per running page. Recheck the source and installation before committing.
const jobs = new Map();
let transferring = false;
const pendingJob = job => job && ["waiting","fetching","verifying"].includes(job.status);
function queueLabel(status) {
  return {waiting:L("等待中","Waiting"),fetching:L("下载中","Downloading"),
    verifying:L("校验中","Verifying"),done:L("已完成","Completed"),
    failed:L("失败","Failed"),cancelled:L("已取消","Cancelled")}[status];
}
function queueStatus() {
  const rows=[...jobs.values()];
  const n=rows.filter(pendingJob).length, failed=rows.filter(j=>j.status==="failed").length;
  const button=$('header [data-do="queue"]');
  if(button) {
    button.dataset.badge=String(n || failed || "");
    button.classList.toggle("failed",!n && !!failed);
    button.ariaLabel=L("安装队列","Install queue")+" · "+n+L(" 进行中，"," in progress, ")+failed+L(" 失败"," failed");
  }
  if(!dialog.open || !$("#jobs"))return;
  $("#jobs").innerHTML=rows.map(j=>{
    const status=j.status;
    return '<div class="job '+status+'"><div><strong>'+esc(local(j.item).name)+'</strong><small>'+
      (j.update?L("更新","Update"):L("安装","Install"))+" · v"+esc(j.item.version)+" · "+queueLabel(status)+
      (j.error?" · "+esc(j.error):"")+'</small></div>'+
      (status==="waiting"?btn("cancelJob",L("取消","Cancel"),"","soft",j.item.id):
        status==="failed"?btn("retryJob",L("重试","Retry"),"","soft",j.item.id):"")+"</div>";
  }).join("") || '<p>'+L("暂无安装或更新任务","No installations or updates")+'</p>';
  $("#clearJobs").hidden=!rows.some(j=>!pendingJob(j));
}
function showQueue(){
  pop(L("安装队列","Install queue"),'<div id="jobs" aria-live="polite"></div><div id="clearJobs">'+
    btn("clearJobs",L("清除已结束任务","Clear finished jobs"),"","soft")+'</div>');
  queueStatus();
}
function settle(job,status,error=""){
  job.status=status;
  job.error=error;
  job.resolve(job);
  queueStatus();
}
function eligible(job){
  const {item,source,before,update,automatic}=job;
  return source && source===state.feed && marketMap().get(item.id)===item &&
    compatible(item) && item.paths.every(path=>validPath(path)) && installed(item.id)===before &&
    (update ? newer(item) && !pref(item.id).locked &&
      (!automatic || (pref(item.id).auto ?? state.auto)) : !before);
}
async function runQueue(){
  if(transferring)return;
  transferring=true;
  try {
    for(const job of jobs.values()){
      if(job.status!=="waiting")continue;
      try {
        const stale=L("目录或安装状态已变更","Catalog or installation changed");
        must(eligible(job),stale);
        job.status="fetching";
        queueStatus();
        const pkg=await resolvePackage(job.item,job.source,()=>{
          job.status="verifying";
          queueStatus();
        });
        must(eligible(job),stale);
        install(pkg,job.source);
        await save();
        settle(job,"done");
      } catch(e){settle(job,"failed",localError(e.message));}
      sidebar();
      if(route==="market") {
        listing();
        updateCount();
      }
    }
  } finally {transferring=false;resumeRefresh();}
}
async function transfer(items,update,automatic=false) {
  const results=[];
  for(const item of items){
    if(!item || pendingJob(jobs.get(item.id)))continue;
    const job={item,source:state.feed,before:installed(item.id),update,automatic,status:"waiting"};
    if(!eligible(job))continue;
    results.push(new Promise(resolve=>job.resolve=resolve));
    jobs.delete(item.id);
    jobs.set(item.id,job);
    chosen.delete(item.id);
  }
  runQueue();
  if(results.length && route==="market")listing();
  const rows=await Promise.all(results);
  return {count:rows.filter(j=>j.status==="done").length,
    failed:rows.filter(j=>j.status==="failed").map(j=>local(j.item).name+" · "+j.error)};
}
async function applySelection(items,update=false){
  if(dialog.open && !$("#jobs"))dialog.close();
  const result=await transfer(items,update);
  if(result.failed.length) {
    toast(L("安装队列中有失败任务，可重试","Check the queue to retry failed tasks"));
  } else if(result.count) toast((update?L("已更新 ","Updated "):L("已安装 ","Installed "))+result.count+L(" 项"," items"));
}
