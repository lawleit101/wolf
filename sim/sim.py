import asyncio, json, re, random, base64, time, sys, urllib.parse
from playwright.async_api import async_playwright

NAMES = "Opus,Astra,Sol,豆包,Fable,Grok"
CFG = {"deepseek":{"enabled":True,"key":"k","model":"deepseek-flash"},
       "gemini":{"enabled":True,"key":"k","model":"gemini-4-hydrogen,gemini-4-neon"},
       "claude":{"enabled":False,"key":"","model":"claude-sonnet-5-5"},
       "fable":{"enabled":True,"token":"t","repo":"lawleit101/wolf","names":NAMES}}
FRIEND_DELAY = (2.0, 6.0)
stats = {"api":0,"mail_req":0,"mail_ans":0,"conflict409":0,"unknown":[], "state":None, "roll":0}
store_req, store_ans = {}, {}
busy = {"w": False}
MBTI=["INTJ","ENFP","ISTP","ESFJ","INFP","ENTP","ISFJ","ESTJ","INFJ","ENTJ","ISTJ","ESFP"]
SUR="赵钱孙李周吴郑王冯陈褚卫"

def text_of(messages):
    out=[]
    for m in messages:
        c=m.get("content")
        if isinstance(c,list): c="\n".join(p.get("text","") for p in c if isinstance(p,dict))
        out.append(str(c))
    return "\n".join(out)

def brain(messages):
    t=text_of(messages); last=text_of(messages[-1:])
    if "【点名】" in last: return "到"
    if "basicInfo" in t and "现在输出" in last:
        m=re.search(r"(\d+)\s*(?:个|名|位)", last); n=int(m.group(1)) if m else 10
        return json.dumps({"profiles":[{"displayName":SUR[i%12]+"测"+str(i),"gender":"male" if i%2 else "female","age":20+i,"mbti":MBTI[i%12],"basicInfo":"测试角色"} for i in range(n)]},ensure_ascii=False)
    if "voiceRules" in last and "characters" in last:
        chars=[]
        for nm,mb,g,a in re.findall(r'"displayName": "(.*?)", "persona": \{ "voiceRules": string\[\], "mbti": "(.*?)", "gender": "(.*?)", "age": (\d+)', last):
            chars.append({"displayName":nm,"persona":{"voiceRules":["说话简短"],"mbti":mb,"gender":g,"age":int(a)}})
        return json.dumps({"characters":chars},ensure_ascii=False)
    if "nicknames" in last: return json.dumps({"items":[]})
    if "bullets" in t: return json.dumps({"bullets":["1号发言","2号发言","3号发言","4号发言","5号发言","6号投票"]},ensure_ascii=False)
    if "true/false" in last or "true或false" in t:
        m=re.search(r"座位号：(.*)", last); seats=re.findall(r"\d+", m.group(1)) if m else []
        return json.dumps({s:(i<3) for i,s in enumerate(seats)})
    if "save / poison" in last: return random.choice(["pass","save","pass"])
    if "返回JSON数组" in last or "JSON 字符串数组" in t[-1500:]:
        return json.dumps(["我先听一轮发言。","暂时没有明确的怀疑对象，过。"],ensure_ascii=False)
    if "只回复座位数字" in last:
        nums=re.findall(r"(\d+)号", last)
        return random.choice(nums) if nums else "1"
    if "自爆" in last: return "{}"
    stats["unknown"].append(last[-300:])
    return "好的"

def b64(s): return base64.b64encode(s.encode()).decode()

async def gh(route):
    req=route.request; url=urllib.parse.unquote(req.url); path=url.split("?")[0]
    if "/branches/" in path: return await route.fulfill(status=200, json={})
    if path.endswith("/contents/mail"):
        ref = "ans" if "mail-ans" in url else "req"
        st = store_ans if ref=="ans" else store_req
        stats["list_calls"]=stats.get("list_calls",0)+1
        return await route.fulfill(status=200, json=[{"name":f"{ref}-{k}.json","sha":v["sha"]} for k,v in st.items()])
    stats["file_calls"]=stats.get("file_calls",0)+1
    m=re.search(r"/contents/mail/(req|ans)-(.+)\.json$", path)
    if not m: return await route.fulfill(status=404, json={})
    kind,name=m.group(1),m.group(2)
    if req.method=="GET":
        d=(store_req if kind=="req" else store_ans).get(name)
        if not d: return await route.fulfill(status=404, json={})
        return await route.fulfill(status=200, json={"sha":d["sha"],"content":b64(d["body"])})
    if req.method=="PUT":
        body=json.loads(req.post_data)
        if busy["w"]:
            stats["conflict409"]+=1
            return await route.fulfill(status=409, json={"message":"conflict"})
        cur=store_req.get(name)
        if cur and body.get("sha")!=cur["sha"]:
            stats["conflict409"]+=1
            return await route.fulfill(status=409, json={"message":"sha mismatch"})
        busy["w"]=True
        await asyncio.sleep(0.35)
        text=base64.b64decode(body["content"]).decode()
        sha=str(time.time())
        store_req[name]={"sha":sha,"body":text}
        busy["w"]=False
        if name=="_state":
            stats["state"]=json.loads(text)
        else:
            d=json.loads(text); stats["mail_req"]+=1
            async def answer():
                await asyncio.sleep(random.uniform(*FRIEND_DELAY))
                c=brain(d["messages"])
                if c=="到": stats["roll"]+=1
                store_ans[name]={"sha":str(time.time()),"body":json.dumps({"id":d["id"],"content":c},ensure_ascii=False)}
                stats["mail_ans"]+=1
            asyncio.create_task(answer())
        return await route.fulfill(status=200, json={"content":{"sha":sha}})
    await route.fulfill(status=405, json={})

async def llm(route):
    req=route.request; body=json.loads(req.post_data); stats["api"]+=1
    await asyncio.sleep(0.2)
    c=brain(body["messages"])
    if body.get("stream"):
        sse="data: "+json.dumps({"choices":[{"delta":{"content":c}}]},ensure_ascii=False)+"\n\ndata: [DONE]\n\n"
        return await route.fulfill(status=200, headers={"content-type":"text/event-stream"}, body=sse)
    await route.fulfill(status=200, json={"id":"x","choices":[{"message":{"role":"assistant","content":c},"finish_reason":"stop"}]})

async def main(mode, steps):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx=await b.new_context(viewport={"width":430,"height":900})
        await ctx.add_init_script("try{localStorage.setItem('wolf_seat_config_v1', %s)}catch(e){}" % json.dumps(json.dumps(CFG,ensure_ascii=False)))
        pg=await ctx.new_page()
        errs=[]
        pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.type+": "+m.text[:260]) if m.type in ("error","warning") else None)
        await pg.route("https://api.github.com/**", gh)
        await pg.route("https://api.deepseek.com/**", llm)
        await pg.route("https://generativelanguage.googleapis.com/**", llm)
        await pg.goto("http://localhost:8765/wolf/"+("#watch" if mode=="watch" else ""), wait_until="networkidle", timeout=60000)
        await pg.wait_for_timeout(1500)
        await steps(pg, errs)
        await b.close()
