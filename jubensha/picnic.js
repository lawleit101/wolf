'use strict';
const PICNIC={
  "book": {
    "background": "春游合照少了纸花。六人都在草地上。大家戴着草帽，轮到每个人说说自己。把花拿走的人算本局凶手。\n",
    "roles": [
      {
        "name": "阿禾",
        "book": "1号阿禾\n在草地\n秘密偷吃饼干\n要找花\n你不是凶手\n\n春游。\n时间线\n九点到。\n"
      },
      {
        "name": "田田",
        "book": "2号田田\n在草地\n秘密藏了气球\n要找花\n你不是凶手\n\n春游。\n时间线\n九点到。\n"
      },
      {
        "name": "老丘",
        "book": "3号老丘\n在草地\n秘密弄湿帽子\n要藏好\n你是凶手\n\n你拿花。\n时间线\n九点到。\n"
      },
      {
        "name": "苏苏",
        "book": "4号苏苏\n在草地\n秘密踩了花坛\n要找花\n你不是凶手\n\n春游。\n时间线\n九点到。\n"
      },
      {
        "name": "木子",
        "book": "5号木子\n在草地\n秘密撕了地图\n要找花\n你不是凶手\n\n春游。\n时间线\n九点到。\n"
      },
      {
        "name": "小孟",
        "book": "6号小孟\n在草地\n秘密睡了懒觉\n要找花\n你不是凶手\n\n春游。\n时间线\n九点到。\n"
      }
    ],
    "clues": [
      "九点纸花还在。\n",
      "合照拍到三号拿走纸花。\n"
    ],
    "sha256": "e0834e94b19698663d0534e852599a6184c457b96eeb13d46cc07ebb9811a667"
  },
  "truth": "5Ye25omLM+WPt+iAgeS4mOOAguS5neeCueWIsO+8jOS5neeCueS4gOWIhuaLv+i1sOe6uOiKseOAguenmOWvhuS+neasoeaYr+WBt+WQg+mlvOW5suOAgeiXj+awlOeQg+OAgea5v+W4veWtkOOAgei4qeiKseWdm+OAgeaSleWcsOWbvuOAgeedoeaHkuinieOAggo="
};
// Only accept a current, untouched roll call. No mailbox is cleared on the phone.
async function joinPicnic(repo){
  await privateRepo(repo);
  const ref=(await api(repo,'/git/ref/heads/mail-req')).object.sha;
  const data=JSON.parse(utf(await file(repo,'mail/req-_picnic.json',ref)));
  const roles=PICNIC.book.roles.map(r=>r.name);
  check(data.version===1 && data.hash===PICNIC.book.sha256 &&
    data.names.length===6 && seats.every(n=>data.names.includes(n)) &&
    data.ids.length===6 && new Set(data.ids).size===6 && data.ids.every(text),
    '春游点名不匹配');
  const env=await Promise.all(data.names.map(async(n,i)=>{
    if(n==='他')return {id:data.ids[i],messages:[]};
    const path='mail/req-'+encodeURIComponent(n.toLowerCase())+'.json';
    const e=JSON.parse(utf(await file(repo,path,ref)));
    check(e.id===data.ids[i]&&e.messages[0].content.endsWith('【点名】只回：到'),
      '点名已结束或已换桌，请回原浏览器恢复');
    return e;
  }));
  check((await api(repo,'/git/ref/heads/mail-req')).object.sha===ref,'点名已更新，请重新接管');
  g={id:data.id,book:'lawleit101/wolf',ref:PICNIC.book.sha256,mail:repo,roles,names:data.names,
    models:{},blocked:{},rounds:{},closed:{},changes:[],returned:[],p:-1,since:Date.now(),
    env,history:env.map(e=>e.messages.map(m=>({id:e.id,step:0,content:m.content}))),
    got:{[data.names.indexOf('他')]:{raw:'到'}},errors:{},pending:[],draft:{},seen:'',cleaned:true};
  save();
}
