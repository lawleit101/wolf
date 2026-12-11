import asyncio, sys, json, time
sys.path.insert(0,'/home/claude/test')
import sim
sim.FRIEND_DELAY=(1.0,3.5)
MODE=sys.argv[1] if len(sys.argv)>1 else "watch"
MAXMIN=float(sys.argv[2]) if len(sys.argv)>2 else 18
LOG=open("/home/claude/test/run3.log","w")
def log(*a):
    print(time.strftime("%H:%M:%S"),*a,file=LOG,flush=True)
async def steps(pg, errs):
    await pg.locator("input").first.fill("裁判")
    await pg.wait_for_timeout(600)
    btns = await pg.locator("button").all()
    await btns[6].click()
    t0=time.time(); last=None; lastchange=time.time()
    while time.time()-t0 < MAXMIN*60:
        await pg.wait_for_timeout(1200)
        try:
            st=await pg.evaluate("""()=>{try{const s=JSON.parse(localStorage.getItem('wolfcha.game_state'));const g=s.state||s; return {phase:g.phase,day:g.day,winner:g.winner,msgs:(g.messages||[]).length,alive:(g.players||[]).filter(p=>p.alive).length,names:(g.players||[]).map(p=>p.displayName+':'+(p.agentProfile&&p.agentProfile.modelRef?p.agentProfile.modelRef.model:'H')),last:(g.messages||[]).slice(-1).map(m=>m.playerName+':'+(m.content||'').slice(0,30))[0]}}catch(e){return {err:String(e)}}}""")
        except Exception as e:
            st={"err":str(e)}
        key=(st.get("phase"),st.get("day"),st.get("msgs"),st.get("alive"))
        if key!=last:
            log("STATE",st.get("phase"),"day",st.get("day"),"alive",st.get("alive"),"msgs",st.get("msgs"),"|",st.get("last"),"| api",sim.stats["api"],"mailreq",sim.stats["mail_req"],"ans",sim.stats["mail_ans"],"409",sim.stats["conflict409"])
            last=key; lastchange=time.time()
        if st.get("winner"):
            log("WINNER",st.get("winner")); break
        if time.time()-lastchange>120:
            log("STALLED at",key); await pg.screenshot(path="/home/claude/test/stall.png"); lastchange=time.time()
            log("NAMES",st.get("names"))
            for k,v in sim.store_req.items():
                if k=="_state": continue
                d=json.loads(v["body"]); a=sim.store_ans.get(k); aid=json.loads(a["body"])["id"] if a else None
                log("  REQ",k,d["id"],"ans:", "MATCH" if aid==d["id"] else aid, "|", sim.text_of(d["messages"][-1:])[-40:].replace("\n"," "))
            log("  stats",json.dumps({k:v for k,v in sim.stats.items() if k not in("state","unknown")}))
            for e in errs[-25:]:
                if "404" in e or "Narrator" in e: continue
                log("  CONSOLE",e)
            break
        # tap to continue if the game is waiting for a tap
        try:
            body=await pg.inner_text("body")
            if "继续" in body[-400:] or "点击或按" in body or "轻触继续" in body:
                await pg.keyboard.press("Enter")
        except Exception: pass
    log("NAMES",st.get("names"))
    log("STATS",json.dumps({k:v for k,v in sim.stats.items() if k not in("state","unknown")}))
    log("UNKNOWN",len(sim.stats["unknown"]), sim.stats["unknown"][:3])
    log("ERRS",len(errs)); 
    seen=set()
    for e in errs:
        k=e[:80]
        if k in seen or "404" in e or "Narrator" in e: continue
        seen.add(k); log("  ",e)
    await pg.screenshot(path="/home/claude/test/end.png")
asyncio.run(sim.main(MODE, steps))
log("DONE")
