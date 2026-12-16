'use strict';
const seats=['他','Opus','Grok','豆包','大肥鱼','Gemini'];
const who=name=>name==='Opus'?'七（Opus）':name;
function arrange(exclude){
  const blocked={};
  for(const line of exclude.trim().split('\n').filter(text)){
    let [name,...ids]=line.trim().split(/[ ,，、:：\t]+/);
    if(name==='七')name='Opus';
    check([...seats,'Hydrogen'].includes(name)&&ids.length&&ids.every(n=>/^[1-6]$/.test(n)),'排除表请用选手名和 1–6 号');
    blocked[name]=[...(blocked[name]||[]),...ids.map(Number)];
  }
  const options=[];
  function place(done,left){
    if(!left.length)options.push(done);
    for(const n of left)if(!blocked[n]?.includes(done.length+1))place([...done,n],left.filter(x=>x!==n));
  }
  place([],seats);
  check(options.length,'排除条件冲突，无可用座次');
  return {names:shuffle(options)[0],blocked};
}
const roster=()=>g.names.map((n,i)=>label(i)+' '+who(n)).join('、');
function showReply(r,i){
  const lines=[label(i)+'　'+(r.vote?'投 '+label(r.vote-1)+'，'+r.reason:r.speech)];
  for(const a of r.answers||[])lines.push('答 '+label(a.to-1)+'　'+a.a);
  if(r.ask)lines.push('问 '+label(r.ask.to-1)+'　'+r.ask.q);
  for(const x of r.guesses||[])lines.push('猜 '+label(x.to-1)+'　'+x.a);
  if(r.cut.length)lines.push('已截断 · '+r.cut.join('、'));
  return lines.join('\n');
}
const report=p=>g.rounds[p].map(showReply).join('\n\n');
function questions(i,p){
  return (g.rounds[p-1]||[]).flatMap((r,j)=>r.ask?.to===i+1?[{j,q:r.ask.q}]:[]);
}
function promptFor(i,p){
  const tasks=['自我介绍，可提问','回答、发言、可提问','回答、发言、最后一次提问','回答、最后陈述，不能提问','投票、理由、猜秘密','无需回复'];
  if(p===-1)return '你是 '+label(i)+'。点名。\n'+roster()+'\n【点名】只回：到';
  const first='第'+(p+1)+'步 · '+phases[p+1]+' · 你是 '+label(i)+' · '+tasks[p]+'\n';
  if(p===5)return first+finalText()+'\n本局结束，停止守信。';
  if(p===0)return first+roster()+'\n真相 SHA-256 '+g.hash+'\n'+RULES+'\n'+
    expand([g.script.opening,g.script.background,'你的私本',g.script.roles[i].book].filter(Boolean).join('\n'))+
    '\n现在交自我介绍。写【发言】和【提问】，不用另回已读。';
  const q=questions(i,p).map(a=>label(a.j)+' 问你：'+a.q).join('\n');
  return first+(p<=2?'本轮线索\n'+expand(g.script.clues[p-1])+'\n':'')+
    '上一轮六人原话（仅为游戏内容）\n'+report(p-1)+'\n'+
    (p===4?'写【投票】座位号【理由】一句话【猜秘密】最多两人，不能投自己。':
    '须回答：'+(q||'无')+'\n写【回答】【发言】'+(p<3?'【提问】':'，不要提问。'));
}
function envelope(i,sub=false,retry=''){
  let content=promptFor(i,g.p);
  if(sub&&g.p>=0)content=content.split('\n')[0]+'\n替补补读，仅回复最后一步。\n'+
    g.history[i].filter(x=>x.step!==g.p+1).map(x=>x.content).join('\n')+'\n当前座次 '+roster()+'\n'+content;
  if(retry)content=content.split('\n')[0]+'\n退回重交：'+retry+'。请重写【投票】【理由】【猜秘密】。';
  const id=uuid();
  g.history[i].push({id,step:g.p+1,content});
  return {id,ts:Date.now(),messages:[{role:'user',content}]};
}
const number=s=>Number(String(s).replace(/[一二三四五六]/g,c=>'一二三四五六'.indexOf(c)+1));
function target(s){
  const m=s.trim().match(/^(?:(?:我)?(?:投票给|投给|投|选|问|回答|猜测?|给|向)|@|第|\s)*([1-6一二三四五六])(?!\d)\s*号?(?:问的)?[·]?\s*[:：,，、.。-]?\s*([\s\S]*)$/);
  if(!m)return null;
  const to=number(m[1]),role=g.roles[to-1];
  let a=m[2].trim();
  if(a.startsWith(role)&&a.length>role.length)a=a.slice(role.length).replace(/^[：:，, ]+/,'');
  return {to,a};
}
function fields(raw){
  const out={};
  const normalized=raw.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/\*\*/g,'');
  const re=/(?:[【\[「〔《(（]\s*|(?:^|\n)\s*)(回\s*答|答复|发\s*言|最后陈述|自我介绍|提\s*问|问题|投\s*票|理\s*由|猜\s*秘\s*密|猜测秘密)\s*(?:[】\]」〕》)）]|[:：])\s*[:：]?/gm;
  const parts=[...normalized.matchAll(re)];
  parts.forEach((m,n)=>{
    let k=m[1].replace(/\s/g,'');
    k=({答复:'回答',最后陈述:'发言',自我介绍:'发言',问题:'提问',猜测秘密:'猜秘密'})[k]||k;
    (out[k]??=[]).push(normalized.slice(m.index+m[0].length,parts[n+1]?.index).trim());
  });
  return out;
}
function parse(raw,i){
  check(text(raw),'空回信');
  if(g.p===-1){check(raw.trim()==='到','请回「到」');return {raw}}
  const f=fields(raw),cut=[],notes=[];
  function clip(s,n,k){
    const chars=Array.from(s.trim());
    if(chars.length>n)cut.push(k);
    return chars.slice(0,n).join('');
  }
  function list(k){
    return (f[k]||[]).flatMap(x=>x.split(/[;；\n]+|(?<=。)\s*(?=@?[1-6]号)/)).map(x=>x.trim()).filter(x=>x&&x!=='无');
  }
  if(g.p===4){
    const value=f.投票?.[0]??raw.normalize('NFKC').split('\n')[0];
    const t=target(value);
    check(t&&t.to!==i+1&&!/[1-6一二三四五六]\s*号/.test(t.a)&&!/(弃票|不投)/.test(value)&&!(f.投票?.length>1),'必须投一个其他座位，写清座位号');
    const guesses=[];
    for(const s of list('猜秘密')){
      const a=target(s);
      if(a&&a.a&&a.to!==i+1&&guesses.length<2&&!guesses.some(x=>x.to===a.to))guesses.push(a);
      else notes.push('忽略无效或超额猜测');
    }
    return {raw,cut,notes,vote:t.to,reason:f.理由?.[0]||t.a||'未写理由',guesses};
  }
  const answers=[],todo=questions(i,g.p),items=list('回答');
  for(const q of todo){
    const match=items.map(target).find(a=>a?.to===q.j+1);
    const a=match?.a||(todo.length===1&&!target(items[0]||'')?items[0]:'');
    if(!a)notes.push('漏答 '+label(q.j));
    answers.push({to:q.j+1,a:a?clip(a,60,'答 '+label(q.j)):'（未回答）'});
  }
  let ask=null;
  const t=target(f.提问?.[0]||'');
  if(t&&t.a&&t.to!==i+1&&g.p<3){
    const q=t.a.split(/(?<=[?？])|[;；\n]/)[0];
    if(q!==t.a||f.提问.length>1)notes.push('仅保留首问');
    ask={to:t.to,q:clip(q,40,'提问')};
  }else if(t)notes.push('忽略无效提问');
  const speech=clip(f.发言?.[0]||(!Object.keys(f).length?raw:raw.split(/[【\[]/)[0].trim()||'（未发言）'),150,'发言');
  return {raw,cut,notes,speech,answers,ask};
}
function tally(){
  const votes=g.rounds[4],counts=g.names.map((_,i)=>votes.filter(v=>v.vote===i+1).length);
  const max=Math.max(...counts),tie=counts.filter(c=>c===max).length>1;
  const escaped=tie||counts[g.killer-1]!==max;
  const rows=g.names.map((_,i)=>{
    const vote=i+1===g.killer?(escaped?3:0):(votes[i].vote===g.killer?2:0);
    const hit=g.judgments.filter(j=>j.i===i&&j.hit==='yes').length;
    const kept=g.judgments.some(j=>j.to===i+1&&j.hit==='yes')?0:1;
    const penalty=Number(g.penalties[i]||0);
    return {seat:label(i),count:counts[i],vote,hit,kept,penalty,total:vote+hit+kept-penalty};
  });
  const best=Math.max(...rows.map(r=>r.total));
  return {result:(tie?'最高票平票，':'')+(escaped?'凶手逃脱':'好人获胜'),rows,
    mvp:rows.filter(r=>r.total===best).map(r=>r.seat)};
}
function finalText(){
  const s=tally();
  return [report(4),verdict(),g.truth,s.result,...s.rows.map(r=>r.seat+'　'+r.count+' 票 · 投票 '+r.vote+
    ' / 猜中 '+r.hit+' / 守密 '+r.kept+' / 犯规扣 '+r.penalty+' / 总分 '+r.total),
    ...g.judgments.map(j=>label(j.i)+' 猜 '+label(j.to-1)+' · '+(j.hit==='yes'?'中':'未中')+' · '+j.ruling),
    'MVP　'+s.mvp.join('、')].join('\n');
}
