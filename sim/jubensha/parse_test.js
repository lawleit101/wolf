// 回信解析的离线测试：node sim/jubensha/parse_test.js
// 都是真人和模型容易写出来、但不完全照格式的回信。
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const src=fs.readFileSync(path.join(__dirname,'../../public/jubensha/engine.js'),'utf8');
const pre=`const check=(ok,why)=>{if(!ok)throw Error(why)};const text=x=>typeof x==='string'&&!!x.trim();
var g={roles:['老周','小林','阿七','陈姐','零号','访客'],names:['他','Opus','Grok','豆包','大肥鱼','Gemini'],rounds:{},p:1};
const label=i=>(i+1)+'号·'+g.roles[i];const phases=['点名','自我介绍','第一轮线索','第二轮线索','最后陈述','投票','揭晓'];
function shuffle(a){return a}`;
const ctx={};vm.createContext(ctx);vm.runInContext(pre+src+';this.parse=parse;this.g=g;',ctx);
const {parse,g}=ctx;
// 本测试里交卷的是 2 号；asked([..]) 的第 j 项是 j+1 号上一轮问了几号
const asked=tos=>g.names.map((_,j)=>({ask:tos[j]?{to:tos[j],q:'你几点走的？'}:null}));
function run(p,raw,prev){g.p=p;g.rounds={};if(prev)g.rounds[p-1]=prev;try{return JSON.parse(JSON.stringify(parse(raw,1)))}catch(e){return {ERR:e.message}}}
const said=g.names.map(()=>({speech:'s',answers:[],cut:[]}));
let n=0;const eq=(a,b,why)=>{assert.deepStrictEqual(a,b,why);n++};
let r=run(1,'【回答】3号问的：十点走的；后来回去拿了伞；没见到人。\n【发言】x\n【提问】无',asked([0,0,2,0,0,0]));
eq(r.answers,[{to:3,a:'十点走的；后来回去拿了伞；没见到人。'}],'回答里的分号不能把后半句切掉');
r=run(1,'【回答】3号问的：十点走的。\n阿七当时也在，他可以作证。\n【发言】x',asked([0,0,2,0,0,0]));
eq(r.answers[0].a,'十点走的。\n阿七当时也在，他可以作证。','回答换行后的内容要留着');
r=run(1,'【回答】十点走的。\n不想答。\n【发言】x\n【提问】无',asked([0,0,2,0,2,0]));
eq(r.answers,[{to:3,a:'十点走的。'},{to:5,a:'不想答。'}],'两问都没写是答谁的，按提问顺序对上');
r=run(1,'【回答】阿七问的：十点。\n零号问的：不想答。\n【发言】x',asked([0,0,2,0,2,0]));
eq(r.answers,[{to:3,a:'十点。'},{to:5,a:'不想答。'}],'用角色名标回答');
r=run(1,'【回答】5号问的：不想答。\n【发言】x',asked([0,0,2,0,2,0]));
eq([r.answers[0].a,r.notes],['（未回答）',['漏答 3号·阿七']],'只答一问，另一问标漏答');
r=run(1,'【回答】无\n【发言】x\n【提问】@零号：你为什么删备份？',asked([0,0,0,0,0,0]));
eq(r.ask,{to:5,q:'你为什么删备份？'},'用角色名提问');
r=run(1,'【发言】我怀疑3号。\n理由：他说十点走，门禁是十一点。\n【提问】无',asked([0,0,0,0,0,0]));
eq(r.speech,'我怀疑3号。\n理由：他说十点走，门禁是十一点。','发言里另起一行写「理由：」不能被当成新的一栏');
r=run(1,'回答：3号问的：十点。\n发言：我在机房。\n提问：@3号：你呢？',asked([0,0,2,0,0,0]));
eq([r.speech,r.answers[0].a,r.ask.q],['我在机房。','十点。','你呢？'],'完全不写方括号');
r=run(3,'【回答】无\n【发言】x\n【提问】@3号：？？',asked([0,0,0,0,0,0]));
eq(r.ask,null,'第 4 步不能提问');
r=run(4,'【投票】3号，因为他和5号说法矛盾\n【理由】同上\n【猜秘密】无',said);
eq([r.vote,r.reason],[3,'同上'],'投票栏里顺带提到别的座位，不该退回');
r=run(4,'【投票】阿七：门禁对不上',said);
eq([r.vote,r.reason],[3,'门禁对不上'],'投票写角色名');
r=run(4,'【投票】3号\n【理由】x\n【猜秘密】1号：他偷改了额度；还删了记录；5号：它留了备份',said);
eq(r.guesses,[{to:1,a:'他偷改了额度；还删了记录'},{to:5,a:'它留了备份'}],'猜秘密内容里有分号');
for(const bad of ['【投票】3号或5号\n【理由】x','【投票】弃票','【投票】2号\n【理由】x','【投票】3号\n【投票】5号','我投3号，5号的说法其实站得住。'])
 eq(!!run(4,bad,said).ERR,true,'应退回：'+bad);
g.p=-1;eq(!!parse('到。',1).raw,true,'点名多一个句号');
console.log('PASS · '+n+' 项回信解析');
eq(run(1,'【回答】三点出门。\n一点回来。',asked([0,0,2,0,2,0])).answers.map(a=>a.a),['三点出门。','一点回来。'],'时间不是座位');
eq(run(1,'【发言】第一行\n问题：谁知道？\n【提问】无').speech,'第一行\n问题：谁知道？','正文问题保留');
eq(!!run(4,'【投票】3号，5号').ERR,true,'逗号隔开的双投');
eq(!!run(4,'【投票】小林').ERR,true,'按角色名自投');
console.log('PASS · 额外 4 项边界检查');
