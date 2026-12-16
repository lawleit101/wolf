'use strict';
// First blocking script in the document. Never echo or log the fragment.
const launch = (()=>{
  const args=new URLSearchParams(location.hash.slice(1));
  const setup=location.hash==='#setup';
  const route=args.get('mode')??'practice';
  const supplied=args.has('t');
  const value=args.get('t')?.trim();
  const invalid=args.getAll('t').length>1||args.getAll('mode').length>1||
    !['live','practice'].includes(route)||(supplied&&!/^[A-Za-z0-9._~-]{1,512}$/.test(value));
  const clean=location.pathname+location.search;
  if(supplied||setup||invalid){
    history.replaceState(null,'',clean+(!invalid&&!setup&&args.has('mode')?'#mode='+route:''));
  }
  // A bookmark opened in the same tab may cause only a hashchange.
  addEventListener('hashchange',()=>{
    const next=new URLSearchParams(location.hash.slice(1));
    if(next.has('t')||next.has('mode'))location.reload();
  });
  return {route,setup,invalid,explicit:args.has('mode'),incoming:invalid?'':value||''};
})();
