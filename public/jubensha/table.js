'use strict';
const $ = id => document.getElementById(id);
const KEY='wolf.jubensha.v1', phases=['点名','读本','第一轮','第二轮','第三轮','投票','揭晓'];
const check=(ok,why)=>{if(!ok)throw Error(why)};
const uuid=()=>crypto.randomUUID();
const text=x=>typeof x==='string' && !!x.trim();
const seatName=x=>/^[a-zA-Z0-9_\u4e00-\u9fff-]{1,32}$/.test(x);
const repoName=x=>/^[\w-]+\/[\w.-]+$/.test(x)&&!x.endsWith('/.')&&!x.endsWith('/..');
function shuffle(a){
  for(let n=a.length;n>1;n--){
    let r;
    do{r=crypto.getRandomValues(new Uint32Array(1))[0]}while(r>=2**32-(2**32%n));
    const j=r%n;
    [a[n-1],a[j]]=[a[j],a[n-1]];
  }
  return a;
}
let saved=localStorage.getItem(KEY),g=JSON.parse(saved), token='', busy=false, timer, cache=new Map();
function save(){
  check(localStorage.getItem(KEY)===saved,'存档已变动，请刷新');
  const next=JSON.stringify(g);
  localStorage.setItem(KEY,next);saved=next;
}
function decode(b64){return Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}
const utf=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function digest(bytes){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function api(repo,path='',body,method='POST'){
  const ctrl=new AbortController(), limit=setTimeout(()=>ctrl.abort(),20000);
  try{
    const r=await fetch('https://api.github.com/repos/'+repo+path,{
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
      method:body?method:'GET',body:JSON.stringify(body),signal:ctrl.signal,cache:'no-store',redirect:'error'
    });
    check(r.ok,'GitHub '+r.status+' · '+repo+path+'，请检查授权、分支和网络');
    return await r.json();
  }finally{clearTimeout(limit)}
}
async function file(repo,name,sha){
  const f=await api(repo,'/contents/'+name+'?ref='+sha);
  check(f.encoding==='base64'&&f.content,'文件为空或超过 1 MB');
  return decode(f.content);
}
async function privateRepo(repo){
  const meta=await api(repo);
  check(meta.private===true,'拒绝使用公开仓库');
  return meta;
}
const mail=(path,body,method)=>api(g.mail,path,body,method);
const head=async branch=>(await mail('/git/ref/heads/'+branch)).object.sha;
async function snapshot(sha){
  const commit=await mail('/git/commits/'+sha);
  const tree=await mail('/git/trees/'+commit.tree.sha+'?recursive=1');
  check(!tree.truncated,'信箱过大');
  return {sha,base:commit.tree.sha,files:tree.tree.filter(f=>f.type==='blob')};
}
// One fast-forward publishes the whole batch. Never force a ref.
async function publish(branch,entries,clean=false){
  await privateRepo(g.mail);
  const snap=await snapshot(await head(branch));
  check(localStorage.getItem(KEY)===saved,'请只保留一个主持页面');
  const tree=entries.map(([name,data])=>({path:'mail/req-'+name.toLowerCase()+'.json',mode:'100644',type:'blob',content:JSON.stringify(data)}));
  if(clean){
    for(const f of snap.files){
      if(/^mail\/(req|ans)-[^/]+\.json$/i.test(f.path)&&!tree.some(t=>t.path===f.path))
        tree.push({path:f.path,mode:f.mode,type:'blob',sha:null});
    }
  }
  if(!tree.length)return;
  const next=await mail('/git/trees',{base_tree:snap.base,tree});
  if(next.sha===snap.base)return;
  const c=await mail('/git/commits',{message:'桌次 '+g.id.slice(0,8)+' · '+phases[g.p+1],tree:next.sha,parents:[snap.sha]});
  await mail('/git/refs/heads/'+branch,{sha:c.sha,force:false},'PATCH');
}
const label=i=>(i+1)+'号·'+g.roles[i];
const expand=s=>s.replace(/\{\{([1-6])\}\}/g,(_,n)=>label(n-1));
const roster=()=>g.roles.map((_,i)=>label(i)).join('、');
function showReply(r,i){
  const lines=[label(i)+'　'+(r.vote?'投给 '+label(r.vote-1)+'。'+r.reason:r.speech)];
  if(r.ask)lines.push('问 '+label(r.ask.to-1)+'　'+r.ask.q);
  for(const a of r.answers)lines.push('答 '+label(a.to-1)+'　'+a.a);
  return lines.join('\n');
}
function report(p){return g.rounds[p].map(showReply).join('\n\n')}
function questions(i,p){
  return (g.rounds[p-1]||[]).flatMap((r,j)=>r.ask?.to===i+1?[{j,q:r.ask.q}]:[]);
}
function promptFor(i,p){
  const self='你是 '+label(i)+'。'+phases[p+1]+'。\n';
  if(p===-1)return self+'【点名】只回：到';
  if(p===0)return self+roster()+'\n真相 SHA-256 '+g.hash+'\n'+expand(g.script.opening+'\n'+g.script.background+'\n你的私本\n'+g.script.roles[i].book)+'\n只回：已读';
  if(p===5)return self+'投票与理由\n'+report(4)+'\n'+verdict()+'\n'+g.truth+'\n本局结束，停止守信，无需回信。';
  const prev=p>1?'上一轮公开记录\n'+report(p-1)+'\n':'';
  const q=questions(i,p).map(a=>label(a.j)+' 问你：'+a.q).join('\n');
  return self+(p<4?'本轮线索\n'+expand(g.script.clues[p-1])+'\n':'')+prev+
    '须回答：'+(q||'无')+'\n只交一次纯 JSON。数字为 1 起座位号，answers 按提问者逐人回答，无人问填 []。'+
    (p===4?'投票附理由。格式 {"vote":2,"reason":"理由","answers":[{"to":1,"a":"回答"}]}':
    '说人话，发言不超过150字。最多问另一人一个问题，不问填 null。格式 {"speech":"发言","ask":{"to":2,"q":"问题"},"answers":[{"to":1,"a":"回答"}]}');
}
function envelope(i,sub=false){
  let content=promptFor(i,g.p);
  if(sub&&g.p>0)content='替补补读，前文无需回复。\n'+Array.from({length:g.p},(_,p)=>promptFor(i,p)).join('\n')+'\n仅回复以下这封信：\n'+content;
  return {id:uuid(),ts:Date.now(),messages:[{role:'user',content}]};
}
function stage(p){
  g.p=p; g.since=Date.now();g.got={};g.errors={};g.seen='';
  g.env=g.names.map((_,i)=>envelope(i));
  g.pending=[0,1,2,3,4,5];save();
}
async function send(){
  if(g.p===-1&&!g.cleaned){
    await publish('mail-ans',[],true);
    g.cleaned=true;save();
  }
  await publish('mail-req',g.pending.map(i=>[g.names[i],g.env[i]]),g.p===-1);
  g.pending=[];save();
}
function parse(content,i){
  check(text(content),'空回信');
  if(g.p<1){
    check(content.trim()===(g.p===-1?'到':'已读'),g.p===-1?'请回「到」':'请回「已读」');
    return content.trim();
  }
  const x=JSON.parse(content), valid=n=>Number.isInteger(n)&&n>=1&&n<=6;
  const todo=questions(i,g.p).map(q=>q.j+1);
  check(Array.isArray(x.answers)&&x.answers.length===todo.length&&todo.every(n=>x.answers.some(a=>a.to===n&&text(a.a))),'回答缺失或重复');
  const answers=x.answers.map(({to,a})=>({to,a}));
  if(g.p===4){
    check(valid(x.vote)&&text(x.reason),'需投票并说明理由');
    return {vote:x.vote,reason:x.reason,answers};
  }
  check(text(x.speech)&&Array.from(x.speech).length<=150,'发言须为 1–150 字');
  const a=x.ask;
  check(a==null||(valid(a.to)&&a.to!==i+1&&text(a.q)&&(a.q.match(/[?？]/g)||[]).length<=1),'只能问其他一人一个问题');
  return {speech:x.speech,ask:a?{to:a.to,q:a.q}:null,answers};
}
async function blob(sha){
  if(!cache.has(sha))cache.set(sha,utf(decode((await mail('/git/blobs/'+sha)).content)));
  return cache.get(sha);
}
async function poll(){
  const sha=await head('mail-ans');
  if(g.seen===sha)return;
  const {files}=await snapshot(sha), got={},errors={};
  await Promise.all(g.names.map(async(name,i)=>{
    const f=files.find(f=>f.path==='mail/ans-'+name.toLowerCase()+'.json');
    if(!f)return;
    const raw=await blob(f.sha);
    try{
      const d=JSON.parse(raw);
      if(d.id===g.env[i].id)got[i]=parse(d.content,i);
    }catch(e){errors[i]=e instanceof SyntaxError?'JSON 格式错误':e.message}
  }));
  // Close at one immutable answer snapshot, including revisions by early seats.
  if(Object.keys(got).length===6&&await head('mail-ans')!==sha)return;
  g.got=got;g.errors=errors;g.seen=sha;
  if(Object.keys(got).length===6){
    g.closed[g.p]=sha;
    if(g.p>=1)g.rounds[g.p]=g.names.map((_,i)=>got[i]);
    if(g.p>=0&&g.p<4){stage(g.p+1);return}
  }
  save();
}
function verdict(){return (g.actual===g.hash?'✓ 真相校验一致':'⚠ 真相校验失败，请勿采信')+'\n开局 '+g.hash+'\n实测 '+g.actual}
async function reveal(){
  await privateRepo(g.book);
  const bytes=await file(g.book,'truth.txt',g.ref);
  g.actual=await digest(bytes);g.truth=expand(utf(bytes));
  stage(5);
}
async function start(){
  await privateRepo(g.book);
  const b=JSON.parse(utf(await file(g.book,'book.json',g.ref)));
  check(text(b.opening)&&text(b.background)&&b.roles?.length===6&&b.roles.every((r,i)=>r.name===g.roles[i]&&text(r.book))&&b.clues?.length===3&&b.clues.every(text)&&/^[a-f0-9]{64}$/.test(b.sha256),'请核对 book.json 格式、角色顺序及 sha256');
  g.hash=b.sha256;g.script=b;g.started=Date.now();stage(0);
}
async function setup(){
  const book=$('book').value.trim(),mail=$('mail').value.trim(),names=$('names').value.split(/[,，]/).map(s=>s.trim());
  check(repoName(book)&&repoName(mail)&&book.toLowerCase()!==mail.toLowerCase(),'需要两个不同的私库');
  check(names.length===6&&names.every(seatName)&&new Set(names.map(n=>n.toLowerCase())).size===6,'请填六个不同的信箱名');
  const meta=await privateRepo(book);
  const box=await privateRepo(mail);
  check(meta.id!==box.id,'信箱须独立');
  const ref=(await api(book,'/commits/'+encodeURIComponent(meta.default_branch))).sha;
  const roles=JSON.parse(utf(await file(book,'roles.json',ref)));
  check(Array.isArray(roles)&&roles.length===6&&roles.every(text)&&new Set(roles).size===6,'roles.json 需有六个不同角色名');
  await Promise.all(['mail-req','mail-ans'].map(b=>api(mail,'/git/ref/heads/'+b)));
  g={book,mail,names:shuffle(names),roles,ref,id:uuid(),rounds:{},closed:{},changes:[]};
  stage(-1);
}
function add(tag,s,parent=$('game'),cls=''){
  const el=document.createElement(tag);el.textContent=s;el.className=cls;parent.append(el);return el;
}
function button(title,fn,parent,cls){
  const b=add('button',title,parent,cls);b.onclick=()=>run(fn);return b;
}
function replace(i){
  const name=prompt('由谁接替 '+label(i)+'？输入新的信箱名')?.trim();
  if(!name)return;
  check(seatName(name)&&!g.names.some(n=>n.toLowerCase()===name.toLowerCase()),'信箱名重复或无效');
  g.changes.push({seat:label(i),from:g.names[i],to:name,phase:phases[g.p+1],time:Date.now()});
  g.names[i]=name;g.env[i]=envelope(i,true);g.pending=[i];g.seen='';delete g.errors[i];save();
}
function download(){
  const record={id:g.id,started:g.started,source:g.ref,cast:g.names.map((n,i)=>[label(i),n]),changes:g.changes,
    closed:g.closed,opening:expand(g.script.opening),background:expand(g.script.background),clues:g.script.clues.map(expand),
    rounds:[1,2,3,4].map(report),verification:verdict(),truth:g.truth};
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  a.download='夜场-'+g.id+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function draw(){
  const area=$('game'),opened=Array.from(area.querySelectorAll('details[open] summary'),e=>e.textContent);
  area.replaceChildren();
  $('setup').hidden=!!g;$('auth').hidden=!!token&&!!g;
  $('enter').textContent=g?'恢复主持':'随机排座并点名';
  if(!g)return;
  const waiting=g.names.filter((_,i)=>!g.got[i]);
  $('status').textContent='桌次 '+g.id.slice(0,8)+'　·　'+phases[g.p+1]+'　'+(g.pending.length?'正在发信':g.p===5?'已结束':(6-waiting.length)+'/6 已交');
  if(g.p<5){
    add('h2',waiting.length?'还差 '+waiting.join('、'):g.p===-1?'全员已到':'已收齐');
    const grid=add('div','');grid.id='wrap';
    g.names.forEach((n,i)=>{
      const row=add('article',label(i)+'　'+n+'\n'+(g.got[i]?'✓ 已交':g.errors[i]||'等待中'),grid,g.got[i]?'ok':'');
      if(!g.got[i]&&token&&!g.pending.length)button('换人',()=>replace(i),row);
    });
    if(g.p===-1&&g.closed[-1]&&token)button('开始 · 发放六份私本',start,area,'go');
    if(g.p===4&&g.closed[4])add('p',report(4));
  }else{
    add('h2','终局 · 投票与理由');add('p',report(4));
    add('p',verdict(),area,g.actual===g.hash?'ok':'warn');add('h2','真相');add('p',g.truth);
    if(!g.pending.length){
      button('保存整局记录',download,area,'go');
      button('新桌',()=>{if(confirm('已保存记录？清除本机本局存档。')){localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);location.reload()}});
    }
  }
  for(let p=3;p>=1;p--)if(g.rounds[p]){
    const d=add('details',''),title=phases[p+1]+' · 六份发言';
    add('summary',title,d);add('p',expand(g.script.clues[p-1])+'\n\n'+report(p),d);d.open=opened.includes(title);
  }
  if(g.p>=0&&g.p<5){
    const d=add('details',''),title='公共背景与当前线索';
    add('summary',title,d);add('p',expand([g.script.opening,g.script.background,...g.script.clues.slice(0,g.p)].join('\n')),d);d.open=opened.includes(title);
  }
  if(g.hash)add('p','开局 SHA-256\n'+g.hash);
  if(g.started&&g.p<5&&Date.now()-g.since>45*60000)add('p','本阶段已超过 45 分钟，请联系未交座位。',area,'warn');
}
async function run(action){
  if(busy)return;
  if(localStorage.getItem(KEY)!==saved){$('err').textContent='另一标签页更新了存档，请关闭本页。';return}
  busy=true;clearTimeout(timer);$('err').textContent='';
  try{
    if(action)await action();
    if(g.pending.length)await send();
    if(g.p<5&&!g.closed[g.p])await poll();
    if(g.p===4&&g.closed[4]){draw();await reveal()}
    if(g.pending.length)await send();
    if(g.p===5&&!g.exported){download();g.exported=true;save()}
  }catch(e){
    g=JSON.parse(saved);
    $('err').textContent=e.message+'。可重新尝试。';
    if(!g||/GitHub 40[13]/.test(e.message))token='';
  }finally{
    draw();busy=false;
    if(g&&token&&(g.pending.length||g.p!==5&&!(g.p===-1&&g.closed[-1])))
      timer=setTimeout(()=>run(),4500);
  }
}
$('enter').onclick=()=>{
  token=$('token').value.trim();
  if(!token){$('err').textContent='请输入令牌';return}
  $('token').value='';sessionStorage.setItem(KEY,token);
  run(g?null:setup);
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&g&&token)run()});
draw();
if(g&&(token=sessionStorage.getItem(KEY)))run();
