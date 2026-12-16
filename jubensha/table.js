'use strict';
const $ = id => document.getElementById(id);
const KEY='wolf.jubensha.v2', phases=['点名','自我介绍','第一轮线索','第二轮线索','最后陈述','投票','揭晓'];
const TOKEN_KEY='wolf.jubensha.credential.v1';
const practiceRepo='lawleit101/frostridge', liveRepo='lawleit101/blg-game';
const defaultMail='lawleit101/zhixie-weiji';
let formal=false;
function mode(real){
  if(busy||g)return;
  if(real&&!formal&&!confirm('切换到正式剧本？点名会清除上一局的信件。全员到齐后仍须你点开始。'))return false;
  formal=real;
  $('book').value=real?liveRepo:practiceRepo;
  $('practice').setAttribute('aria-pressed',String(!real));
  $('live').setAttribute('aria-pressed',String(real));
  $('modeHint').textContent=real?'正式剧本 · 请确认所有选手都已准备好。':'春游假本 · 练习收发信、投票和保存记录。';
  $('modeHint').className=real?'warn':'ok';
  draw();
  return true;
}
const check=(ok,why)=>{if(!ok)throw Error(why)};
const uuid=()=>crypto.randomUUID();
const text=x=>typeof x==='string' && !!x.trim();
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
const providers={
  Grok:['https://api.x.ai/v1','XAI_API_KEY','GROK_API_KEY'],
  豆包:['https://ark.cn-beijing.volces.com/api/v3','ARK_API_KEY','DOUBAO_API_KEY'],
  大肥鱼:['https://api.deepseek.com','DEEPSEEK_API_KEY'],
  Gemini:['https://generativelanguage.googleapis.com/v1beta/openai','GEMINI_API_KEY']
};
let keys={},jobs=new Map();
async function loadKeys(){
  if(!Object.keys(g.models).length)return;
  const f=await api('lawleit101/live','/contents/'+encodeURIComponent('钥匙.md'));
  const rows=[...utf(decode(f.content)).matchAll(/\x60([A-Z][A-Z0-9_]+)\x60[^|\x60]*\|\s*\x60([^\x60\s]{16,})\x60/g)].reverse();
  for(const n of Object.keys(g.models)){
    keys[n]=rows.find(m=>providers[n].slice(1).includes(m[1]))?.[2];
  }
}
function launchModels(){
  if(g.p>=5||g.pending.length)return;
  g.names.forEach((n,i)=>{
    const id=g.env[i].id;
    if(!g.models[n]||g.got[i]||jobs.has(id)||g.errors[i])return;
    const messages=[];
    for(const item of g.history[i]){
      if(item.step===0&&g.p>=0)continue;
      messages.push({role:'user',content:item.content});
      const r=g.rounds[item.step-1]?.[i];
      if(r)messages.push({role:'assistant',content:r.raw});
    }
    const task=(async()=>{
      try{
        check(keys[n],'钥匙表未找到对应字段');
        const resp=await fetch(providers[n][0]+'/chat/completions',{
          method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+keys[n]},
          body:JSON.stringify({model:g.models[n],messages})
        });
        check(resp.ok,'模型 HTTP '+resp.status);
        const content=(await resp.json()).choices[0].message.content;
        return {content};
      }catch(e){return {error:e.message}}
    })();
    jobs.set(id,null);
    task.then(result=>{jobs.set(id,result);if(!busy)run()});
  });
}
const isMail=i=>g.names[i]!=='他'&&!g.models[g.names[i]];
const indices=()=>g.names.map((_,i)=>i);
function stage(p){
  g.p=p;g.since=Date.now();g.got={};g.errors={};g.seen='';g.draft={};
  g.env=indices().map(i=>envelope(i));
  g.pending=indices().filter(isMail);
  if(p===-1)g.got[g.names.indexOf('他')]={raw:'到'};
  save();
}
async function send(){
  if(g.p===-1&&!g.cleaned){
    await publish('mail-ans',[],true);
    g.cleaned=true;save();
  }
  await publish('mail-req',g.pending.map(i=>[g.names[i],g.env[i]]),g.p===-1);
  g.pending=[];save();
}
async function blob(sha){
  if(!cache.has(sha))cache.set(sha,utf(decode((await mail('/git/blobs/'+sha)).content)));
  return cache.get(sha);
}
function accept(i,raw){
  delete g.got[i];
  try{
    g.got[i]=parse(raw,i);
    delete g.errors[i];
  }catch(e){
    g.errors[i]=e.message;
    if(g.p===4){
      g.returned.push({seat:label(i),raw,why:e.message});
      g.env[i]=envelope(i,false,e.message);
      if(isMail(i))g.pending.push(i);
    }
  }
}
async function poll(){
  const sha=await head('mail-ans');
  if(g.seen!==sha){
    const {files}=await snapshot(sha);
    const replies=await Promise.all(indices().filter(isMail).map(async i=>{
      const f=files.find(f=>f.path==='mail/ans-'+g.names[i].toLowerCase()+'.json');
      if(!f)return;
      const raw=await blob(f.sha);
      try{
        const d=JSON.parse(raw);
        if(d.id===g.env[i].id)return {i,content:d.content};
      }catch{return {i,content:''}}
    }));
    for(const r of replies)if(r)accept(r.i,r.content);
    g.seen=sha;
  }
  for(const i of indices()){
    const id=g.env[i].id,r=jobs.get(id);
    if(!r)continue;
    jobs.delete(id);
    if(r.error)g.errors[i]=r.error;
    else accept(i,r.content);
  }
  save();
  if(Object.keys(g.got).length!==6||await head('mail-ans')!==sha)return;
  g.closed[g.p]=sha;
  if(g.p>=0)g.rounds[g.p]=indices().map(i=>g.got[i]);
  if(g.p>=0&&g.p<4)stage(g.p+1);
  else save();
}
function verdict(){return (g.actual===g.hash?'✓ 真相校验一致':'⚠ 真相校验失败，暂停计分')+'\n开局 '+g.hash+'\n实测 '+g.actual}
async function reveal(){
  await privateRepo(g.book);
  const bytes=await file(g.book,'truth.txt',g.ref);
  g.actual=await digest(bytes);g.truth=expand(utf(bytes));
  g.killer=Number(g.truth.match(/^\s*凶手\s*[:：]?\s*([1-6])号/m)?.[1]);
  g.judgments=g.rounds[4].flatMap((r,i)=>r.guesses.map(a=>({i,...a,hit:'',ruling:''})));
  g.penalties=g.names.map(()=>0);
  g.p=5;save();
}
async function start(){
  await privateRepo(g.book);
  const b=JSON.parse(utf(await file(g.book,'book.json',g.ref)));
  check(text(b.background)&&b.roles?.length===6&&b.roles.every((r,i)=>r.name===g.roles[i]&&text(r.book))&&b.clues?.length===2&&b.clues.every(text)&&/^[a-f0-9]{64}$/.test(b.sha256),'请核对 book.json 格式、角色顺序及 sha256');
  g.hash=b.sha256;g.script=b;g.started=Date.now();stage(0);
}
async function setup(){
  const book=$('book').value.trim(),mail=$('mail').value.trim();
  check(repoName(book)&&repoName(mail)&&book.toLowerCase()!==mail.toLowerCase(),'需要两个不同的私库');
  check(formal||book.toLowerCase()!==liveRepo,'请先切换到正式开局并确认');
  check(!formal||book.toLowerCase()!==practiceRepo,'假本请使用假本试跑');
  const {names,blocked}=arrange($('exclude').value);
  const meta=await privateRepo(book);
  const box=await privateRepo(mail);
  check(meta.id!==box.id,'信箱须独立');
  const ref=(await api(book,'/commits/'+encodeURIComponent(meta.default_branch))).sha;
  const roles=JSON.parse(utf(await file(book,'roles.json',ref)));
  check(Array.isArray(roles)&&roles.length===6&&roles.every(text)&&new Set(roles).size===6,'roles.json 需有六个不同角色名');
  await Promise.all(['mail-req','mail-ans'].map(b=>api(mail,'/git/ref/heads/'+b)));
  const models={};
  for(const n of Object.keys(providers))if($('model'+n).value.trim())models[n]=$('model'+n).value.trim();
  g={book,mail,formal,names,blocked,models,roles,ref,id:uuid(),rounds:{},closed:{},changes:[],returned:[],history:names.map(()=>[])};
  await loadKeys();stage(-1);
}
function replace(i){
  if(g.got[i])return;
  check(!g.names.includes('Hydrogen')&&!g.blocked.Hydrogen?.includes(i+1),'替补不可用');
  if(!confirm('确定让 Hydrogen 接替 '+label(i)+'？'))return;
  g.changes.push({seat:label(i),from:g.names[i],to:'Hydrogen',phase:phases[g.p+1],time:Date.now()});
  g.names[i]='Hydrogen';g.env[i]=envelope(i,true);g.pending=[i];g.seen='';delete g.errors[i];save();
}
function adjudicate(){
  check(g.actual===g.hash&&g.killer,'真相校验或凶手行有误');
  check(g.judgments.every(j=>['yes','no'].includes(j.hit)),'请选择猜中或未中，判词可不写');
  check(g.penalties.every(n=>Number.isSafeInteger(+n)&&+n>=0),'犯规次数须为非负整数');
  g.finished=true;stage(5);
}
function download(){
  const record={id:g.id,started:g.started,source:g.ref,cast:roster(),changes:g.changes,returned:g.returned,
    closed:g.closed,opening:RULES+'\n'+expand(g.script.opening||''),background:expand(g.script.background),clues:g.script.clues.map(expand),
    rounds:Object.values(g.rounds).map((rs,p)=>({step:phases[p+1],public:report(p),
      replies:rs.map((r,i)=>({seat:label(i),...r}))})),verification:verdict(),truth:g.truth,
    judgments:g.judgments.map(j=>({...j,from:label(j.i),target:label(j.to-1)})),scores:g.finished?tally():null};
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  a.download='夜场-'+g.id+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function add(tag,s,parent=$('game'),cls=''){
  const el=document.createElement(tag);el.textContent=s;el.className=cls;parent.append(el);return el;
}
function button(title,fn,parent,cls){
  const b=add('button',title,parent,cls);const id=g.id,phase=g.p,finished=g.finished;
  b.onclick=()=>run(()=>{if(g.id===id&&g.p===phase&&g.finished===finished)return fn()});
  return b;
}
function detail(title,s,parent,open=false){
  const d=add('details','',parent);add('summary',title,d);add('p',s,d);d.open=open;
}
function field(parent,id,title,obj,key,options=null,type='textarea'){
  const l=add('label',title,parent),el=add(options?'select':type,'',l);
  el.id=id;
  if(options)for(const [value,title] of options)add('option',title,el).value=value;
  else if(type==='input'){el.type='number';el.min='0';el.inputMode='numeric'}
  el.value=obj[key]??'';
  el.oninput=()=>{obj[key]=el.value;save()};
  return el;
}
function submit(i){
  const d=g.draft;
  let raw;
  if(g.p===4){
    check(d.vote&&text(d.reason),'请选投票对象并说一句理由');
    const guesses=[];
    for(const n of [1,2]){
      const to=d['to'+n],a=d['guess'+n];
      if(!to&&!text(a))continue;
      check(to&&text(a)&&!(n===2&&to===d.to1),'请补全猜测，并选择不同的人');
      guesses.push(to+'号：'+a);
    }
    raw='【投票】'+d.vote+'号\n【理由】'+d.reason+'\n【猜秘密】'+(guesses.join('；')||'无');
  }else{
    const answers=questions(i,g.p).map(({j})=>{
      check(text(d['a'+j]),'请逐条回答，也可以说不想答');
      return (j+1)+'号问的：'+d['a'+j];
    });
    check(text(d.speech),'请填发言');
    check(!!d.to===!!text(d.q),'提问请同时选人和填写问题');
    raw='【回答】'+(answers.join('\n')||'无')+'\n【发言】'+d.speech+'\n【提问】'+(d.to?'@'+d.to+'号：'+d.q:'无');
  }
  g.got[i]=parse(raw,i);save();
}
function player(){
  const el=$('player'),i=g.names.indexOf('他');
  const key=g.p+':'+!!token+':'+!!g.got[i]+':'+!!g.closed[g.p]+':'+!!g.pending.length;
  if(el.dataset.key===key)return;
  el.dataset.key=key;el.replaceChildren();
  if(g.p<0||g.p>4||g.closed[g.p]||g.pending.length||!token)return;
  detail('真相指纹 · SHA-256',g.hash,el);
  const d=g.draft,opts=[['','请选择'],...indices().filter(j=>j!==i).map(j=>[String(j+1),label(j)])];
  add('h2',label(i)+' · '+phases[g.p+1],el);
  detail('你的私本',expand(g.script.roles[i].book),el,g.p===0);
  detail('开场规则与公共背景',RULES+'\n'+expand([g.script.opening,g.script.background].filter(Boolean).join('\n')),el);
  for(let k=0;k<Math.min(2,g.p);k++)detail('第 '+(k+1)+' 轮线索',expand(g.script.clues[k]),el,k===g.p-1);
  if(g.p>0)detail('上一轮六人的话',report(g.p-1),el,true);
  if(g.p===4){
    field(el,'vote','投给谁',d,'vote',opts);
    field(el,'reason','一句理由',d,'reason');
    for(const n of [1,2]){
      field(el,'to'+n,'猜秘密 '+n+'（可选）',d,'to'+n,opts);
      field(el,'guess'+n,'你的猜测',d,'guess'+n);
    }
  }else{
    for(const {j,q} of questions(i,g.p))field(el,'a'+j,label(j)+' 问你 · '+q+'（60 字）',d,'a'+j);
    field(el,'speech',(g.p===0?'我是谁、跟死者的关系、当时在哪':g.p===3?'最后陈述 · 怀疑谁或为自己辩护':'你的发言')+'（150 字）',d,'speech');
    if(g.p<3){
      field(el,'to','提问对象（可选）',d,'to',opts);
      field(el,'q','一个问题（40 字）',d,'q');
    }
  }
  add('small','超出字数会截断。六份收齐前可以改交。',el);
  button(g.got[i]?'已交 · 更新答案':'交卷',()=>submit(i),el,'go').id='submit';
}
function judge(){
  add('h2','票数与理由');add('p',report(4));
  add('p',verdict(),$('game'),g.actual===g.hash?'ok':'warn');
  add('h2','真相与秘密');add('p',g.truth);
  if(!g.killer||g.actual!==g.hash){
    add('p','暂停结算。请核对指纹及真相首行「凶手：{{座位号}}」。',$('game'),'warn');
    button('导出异常记录',download);return;
  }
  const s=tally();
  add('h2',s.result);
  for(const r of s.rows)add('article',r.seat+'　'+r.count+' 票 · 投票得分 +'+r.vote);
  add('h2','写本者 Astra · 判秘密');
  g.judgments.forEach((j,k)=>{
    field($('game'),'hit'+k,label(j.i)+' 猜 '+label(j.to-1)+' · '+j.a,j,'hit',[['','待判'],['yes','猜中'],['no','未中']]);
    field($('game'),'ruling'+k,'公开判词（可不写）',j,'ruling');
  });
  add('h2','你的裁定 · 每次犯规扣 1 分');
  g.names.forEach((_,i)=>field($('game'),'penalty'+i,label(i),g.penalties,i,null,'input'));
  button('确认判词 · 公布总分与 MVP',adjudicate,$('game'),'go').id='finish';
}
function draw(){
  $('setup').hidden=!!g;$('auth').hidden=!!token&&!!g;
  $('keyEntry').hidden=!!token;
  $('credentials').hidden=!(localStorage.getItem(TOKEN_KEY)||sessionStorage.getItem(KEY));
  $('bookmarks').hidden=!token||!localStorage.getItem(TOKEN_KEY);
  $('enter').textContent=g?'恢复主持':formal?'正式开局 · 点名':'假本试跑 · 点名';
  if(!g)return;
  player();
  const area=$('game'),opened=Array.from(area.querySelectorAll('details[open] summary'),e=>e.textContent);
  area.replaceChildren();
  const waiting=indices().filter(i=>!g.got[i]);
  $('status').textContent=((g.formal??(g.book.toLowerCase()===liveRepo))?'正式 · ':'试跑 · ')+'桌次 '+g.id.slice(0,8)+' · '+phases[g.p+1]+' · '+(g.pending.length?'正在发信':g.p===5?(g.finished?'已结束':'待判词'):(6-waiting.length)+'/6 已交')+
    (g.p<5&&waiting.length?' · 还差 '+waiting.map(i=>label(i)+' '+who(g.names[i])).join('、'):'');
  if(g.book.toLowerCase()===practiceRepo&&!g.formal){
    const switchLive=add('button','退出试跑，转正式开局',area);
    switchLive.onclick=()=>location.assign(location.pathname+'?switch=live#mode=live');
  }
  if(g.p<5){
    if(g.p===-1&&g.closed[-1]&&token)button('全员到齐 · 开始',start,area,'go').id='start';
    const grid=add('div','');grid.id='wrap';
    g.names.forEach((n,i)=>{
      const row=add('article',label(i)+'　'+who(n)+'\n'+(g.got[i]?'✓ 已交':g.errors[i]||'等待中'),grid,g.got[i]?'ok':'');
      if(!g.got[i]&&token&&!g.pending.length&&n!=='他'){
        if(!g.names.includes('Hydrogen')&&!g.blocked.Hydrogen?.includes(i+1))
          button('换人',()=>replace(i),row).id='replace'+i;
        if(g.models[n]&&g.errors[i])button('重试',async()=>{await loadKeys();delete g.errors[i];save()},row);
      }
    });
    if(g.p===4&&g.closed[4])add('p',report(4));
  }else if(!g.finished)judge();
  else{
    add('h2','MVP · '+tally().mvp.join('、'));add('p',finalText());
    button('保存整局记录',download,area,'go');
    if(!g.pending.length)button('新桌',()=>{if(confirm('已保存记录？清除本机本局存档。')){localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);history.replaceState(null,'',location.pathname+'#setup');location.reload()}});
  }
  for(let p=3;p>=0;p--)if(g.rounds[p]){
    const title=phases[p+1]+' · 六份发言';
    detail(title,report(p),area,opened.includes(title));
  }
  if(g.hash)add('p','开局 SHA-256\n'+g.hash);
  if(g.started&&g.p<5&&Date.now()-g.since>45*60000)add('p','本阶段已超过 45 分钟，请联系未交座位。',area,'warn');
}
async function run(action){
  if(busy){
    if(action)setTimeout(()=>run(action),200);
    return;
  }
  if(localStorage.getItem(KEY)!==saved){$('err').textContent='另一标签页更新了存档，请关闭本页。';return}
  busy=true;$('enter').disabled=true;$('forget').disabled=true;clearTimeout(timer);$('notice').textContent='';$('err').textContent='';
  try{
    if(action)await action();
    if(g.pending.length)await send();
    if(g.p<5&&!g.closed[g.p]){
      launchModels();await poll();
    }
    if(g.p===4&&g.closed[4]){draw();await reveal()}
    if(g.pending.length)await send();
    launchModels();
    if(g.finished&&!g.exported){download();g.exported=true;save()}
  }catch(e){
    if(JSON.stringify(g)!==saved){g=JSON.parse(saved);$('player').dataset.key=''}
    $('err').textContent=e.message+'。可重新尝试。';
    if(/GitHub 401/.test(e.message)&&localStorage.getItem(TOKEN_KEY)===token)localStorage.removeItem(TOKEN_KEY);
    if(/GitHub 40[134]/.test(e.message)||(!g&&!localStorage.getItem(TOKEN_KEY)))token='';
  }finally{
    draw();busy=false;$('enter').disabled=false;$('forget').disabled=false;
    if(g&&token&&(g.pending.length||g.p!==5&&!(g.p===-1&&g.closed[-1])))
      timer=setTimeout(()=>run(),4500);
  }
}
for(const n of Object.keys(providers))add('input','',add('label',n,$('models'))).id='model'+n;
function forget(){
  clearTimeout(timer);
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem('wolf.jubensha.picnic.v1');
  token='';keys={};$('token').value='';$('bookmarks').open=false;
  draw();
  $('notice').textContent='令牌已从此浏览器移除，对局与草稿已保留。';
}
$('forget').onclick=forget;
window.addEventListener('storage',e=>{
  if(e.key===TOKEN_KEY&&!e.newValue){
    clearTimeout(timer);token='';keys={};sessionStorage.removeItem(KEY);$('token').value='';draw();
  }
});
$('practice').onclick=()=>mode(false);
$('live').onclick=()=>mode(true);
function enter(){
  if(busy)return;
  const entered=$('token').value.trim();
  if(!entered&&!token){$('err').textContent='请输入令牌';return}
  token=entered||token;
  $('token').value='';
  run(async()=>{
    if(g){
      await privateRepo(g.mail);
      await loadKeys();
    }else await setup();
    // Never write credentials into the game snapshot or exported record.
    localStorage.setItem(TOKEN_KEY,token);
    sessionStorage.removeItem(KEY);
  });
};
$('enter').onclick=enter;
async function copyPrivate(route){
  const current=localStorage.getItem(TOKEN_KEY);
  if(!current||!token||current!==token)return;
  const link=new URL(location.pathname,location.origin);
  link.hash=new URLSearchParams({t:current,mode:route}).toString();
  try{
    await navigator.clipboard.writeText(link.href);
    $('notice').textContent=(route==='live'?'正式':'假本')+'链接已复制。请存到自己的书签。';
  }catch{
    $('notice').textContent='浏览器未允许复制。请允许剪贴板访问后再试。';
  }
}
$('copyPractice').onclick=()=>copyPrivate('practice');
$('copyLive').onclick=()=>copyPrivate('live');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&g&&token&&(g.p!==5||g.pending.length))run()});
$('mail').value=defaultMail;
function boot(){
  const incoming=launch.incoming;
  launch.incoming='';
  if(incoming)localStorage.setItem(TOKEN_KEY,incoming);
  token=localStorage.getItem(TOKEN_KEY)||sessionStorage.getItem(KEY)||'';
  // Keep the saved snapshot until setup validates the new book and mailbox.
  if(g&&!g.formal&&g.book.toLowerCase()===practiceRepo&&!launch.invalid&&launch.route==='live'){
    if(confirm('退出当前假局，切换到正式剧本？正式点名将清除旧信件和假局存档。全员到齐后仍须你点开始。')){
      g=null;
      formal=true;
      mode(true);
      if(token)enter();
      return;
    }
    history.replaceState(null,'',location.pathname+'#mode=practice');
    launch.explicit=false;
  }
  if(!g)mode(false);
  else draw();
  if(launch.invalid){
    $('err').textContent='私人链接格式有误，未自动点名。';
    return;
  }
  if(g){
    // A new link can renew access, but it must never replace a running game.
    if(incoming)enter();
    else if(token)run(loadKeys);
    if(launch.explicit&&((launch.route==='live')!==(g.formal??(g.book.toLowerCase()===liveRepo))))
      $('notice').textContent='已保留本机原有对局，没有切换模式或重新点名。';
    return;
  }
  if(launch.setup)return;
  if(launch.route==='live'&&!mode(true)){
    draw();
    $('notice').textContent='已取消正式开局，没有发送点名。';
    return;
  }
  if(token)enter();
}
boot();
