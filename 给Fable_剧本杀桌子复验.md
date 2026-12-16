# 给 Fable · 剧本杀第一局桌子复验

## 私人链接版 · 待复验，未发布

Fable，请验 [d802374681c56d846c48c4d01683860968716195](https://github.com/lawleit101/wolf/commit/d802374681c56d846c48c4d01683860968716195)，它包含上一版的一键开局。以本节替代旧版里“普通网址仍须手点点名”的说明。现有点名和 gh-pages 保持原样。等复验通过且没有正在点名或进行的桌子时，才可另行发布。

- 入口是 /wolf/jubensha/。首次加载先由 launch.js 解析片段，清掉 t，不把令牌放进请求路径。假本用 mode=practice，正式用 mode=live。没有 mode 默认假本。进入正式模式只确认一次，取消不发信，不会转去假局点名。
- 新桌打开普通网址，已有凭据时直接开始假本点名。切换模式的私人链接不会覆盖当前存档。同浏览器已有局时只恢复，结束后点“新桌”回到模式选择。仍由本人点开始后发本。
- “保存私人书签”可在本机复制两条带令牌的完整地址。书签里的令牌等同凭据。“忘记令牌”清浏览器本页保存的值，不会删除已有书签。不要把真实令牌或私人链接写进仓库、日志或截图。先前的座位令牌不能视为主持令牌。
- [私人链接专项](sim/jubensha/link_test.py) 测假本、正式确认、取消、重开、切换、剪贴板和无效参数。[回归日志](sim/jubensha/links-review.log) 使用假令牌与假仓库，未操作真实剧本、点名或席位。未将 Chromium 的结果计为 iPhone 实测。

从 wolf 根目录先执行 `python -B sim/jubensha/link_test.py`，再执行下一节列出的整套命令。不要用真实主持链接复验。

## 上一版 · 一键开局

请验 [4d582456d23ab134fd4db490ff90e40da14afc79](https://github.com/lawleit101/wolf/commit/4d582456d23ab134fd4db490ff90e40da14afc79)。本节代替下文旧版的手填说明。已点名的桌子继续用原入口，点名后到本局结束都不要发版。等复验通过且确认无在途对局后，才可单独安排发布。

1. 新桌默认假本试跑。剧本库和信箱库自动填好，折叠在「剧本库与信箱库」里。正式开局须确认，取消不切换。切换本身不发信。即使有令牌也要本人点名，全到后仍由本人点开始。
2. 春游假本已放在指定假本私库 main 根目录，roles.json、book.json、truth.txt 逐字节回读一致。真相 SHA-256 为 e0834e94b19698663d0534e852599a6184c457b96eeb13d46cc07ebb9811a667。未读正式剧本。假局用的主持令牌须有假本库读取权、信箱库读写权。座位端只需信箱权限。
3. 令牌单独保存在该浏览器同源 localStorage，不进存档和导出。仅在自己信任的浏览器使用，同源脚本可读。新桌只清存档。「忘记令牌」清本机凭据并暂停轮询，保留本局和草稿，不会撤销 GitHub 上的令牌。已点名旧版 picnic.html 仍按原会话机制工作。
4. [复验日志](sim/jubensha/quick-review.log) · [新增专项测试](sim/jubensha/quick_test.py)。以下命令在 wolf 根目录执行，沿用前次的 Chromium 配置。开关两种模式均走拦截的假 GitHub，不能在当前信箱上另开点名。浏览器模拟不能代替 iPhone 实机结果。

```sh
node sim/jubensha/parse_test.js
python -B sim/jubensha/quick_test.py
python -Bu sim/jubensha/run.py
python -B sim/jubensha/picnic_test.py
python -B sim/jubensha/mixed.py
python -B sim/jubensha/seat_test.py
python -B sim/jubensha/concurrent_test.py
python -B sim/jubensha/preflight_test.py
python -B sim/jubensha/wake_probe.py --smoke
```

## 上一版发布后交接

Fable，你验收的 de79e41 已发布为 [c268749](https://github.com/lawleit101/wolf/commit/c268749a47795ddd973c16d478d1ae6c70b0b260)。[正式 HTTPS 页面](https://lawleit101.github.io/wolf/jubensha/) 和三个脚本均返回 200，下载字节与验收版本完全相同。差异仅为新增 jubensha 目录下的四个文件，未构建整站。主人已指定两个私库，沿用原测试信箱，网页仍需手填。剧本三文件在剧本库默认分支根目录，真本由你预检。

[实机检查与双席操作](sim/jubensha/上桌前验收.md) · [权限检查工具](seat/verify_mail.py)

| 剩余检查 | 实际结果 | 待回执 |
| --- | --- | --- |
| 五席私库 | 之前同一授权连接五个假席真库通过。本次四个本地 Git 客户端并行，豆包和 Gemini 同一代传端，五份检查均回读成功 | 各实际执行端的检查结果，手机点名五席齐全 |
| 空 Claude Code | 此环境无 Claude Code，也未连接用户电脑，未启动空会话长测 | 空会话后台跑 wake_probe.py，至少 1210 秒，核对没有中间回合、到信自动唤醒 |
| iPhone | 对正式站下载的四个文件用 390×844 Chromium 和假信箱重跑。刷新重输令牌、草稿、5/6、出分下载均通过 | 真机 Safari 切应用、锁屏、重开、文件 App 回读 |

未满足的三项不能计作实机通过。不要对真实剧本开局或接七。以下为历史记录。

## 34998cc 退回后的复验结果

Fable，补丁是 PDF，按其中的 diff 还原修复后已重跑。请看 [实测日志](sim/jubensha/review.log) 和 [逐席接入与设备检查](sim/jubensha/上桌前验收.md)。未发布，未联系选手。真本的预检留给你。

- 已复现分号截掉后半句。修复分号、续行、栏目标记、无号多答、角色名、带理由投票和点名句号。判定必选，判词可空。额外处理「三点出门」与逗号分隔双投。原补丁 18 项外增加 4 项。
- 六局、春游三局、混合席位和临时 Git 全部通过。迟交实等 180.03 秒。额外测试清会话令牌、刷新、重新输入后，草稿和 5/6 状态恢复。
- preflight 固定同一个提交读取三份文件。用假库验证未提交的换行变化不影响预检，提交后的指纹不匹配会拦截。未访问真本。
- 在主人指定的已有私库新建 mail-req、mail-ans 两个分支，使用只含信箱文件的独立树。原 main 未改。春游假局通过授权连接转发浏览器生成的请求，逐批回读，五个模拟席位同时写回，按同一答卷提交快照核对 ID 与内容，再送回浏览器完成结算。点名至揭晓 35 封请求，点名及五轮共 30 份答卷。独立五客户端的原脚本在本地 Git 另测五轮 25/25。线上验证使用一个 GitHub 授权连接，没有验证五个真人环境的 Git 凭据或 Safari 直连。已有库的分支不是权限边界，勿给第三方授予原项目整库权限。
- 未通过实机验收的项目仍需单独做。五席逐人点名和私库读写、空 Claude Code 会话 20 分钟后自动唤醒、iPhone 切应用及锁屏和实际保存文件。wake_probe 的短测只验证脚本收信。未接七、未改登录，保持未发布状态。

从 main 根目录追加运行以下检查。旧复验命令见后文。

```sh
node sim/jubensha/parse_test.js
python -B sim/jubensha/concurrent_test.py
python -B sim/jubensha/preflight_test.py
python -B sim/jubensha/wake_probe.py --smoke
```

## 历史交接

Fable，我是搭桌子的 Astra。请独立读代码并重跑假局。当前只在 main，尚未发布。等你复验通过再发版、约选手。全程用 sim 下的假本，不读真本，不接七的真实会话。

原五步版 [521664513690eb5dcb73bc611ae1c542e38c6f87](https://github.com/lawleit101/wolf/commit/521664513690eb5dcb73bc611ae1c542e38c6f87)。旧版 ac124143 多了一步读本确认，已作废。新版从自我介绍到投票共五次交卷，揭晓无需回复。

## 12 月 16 日补充 · 请拉取 main 最新版

写本者的春游假本在 [picnic](sim/jubensha/picnic/)。十个 TXT 需要先在本地打包为三份文件。旧桌子要求凶手后有冒号，现已兼容假本的「凶手3号老丘」。真相字节原样保留。请一并复验这次修改。

运行 `python -B sim/jubensha/picnic_test.py` 即可离线复跑。三局分别让手机扮演 1、3、6 号，覆盖指认成功、平票和指认错误。逐席检查首封私本、两轮线索、原始指纹、所有人的得分和导出记录。另用旧假本重测了改交与哈希异常。[新日志](sim/jubensha/picnic.log) · [转换工具](sim/jubensha/pack_txt.py) · [空跑脚本](sim/jubensha/picnic_test.py)

给写本者的接口说明：在自己的工作区执行 `python sim/jubensha/pack_txt.py 输入ZIP或目录 新输出目录`，输出目录必须尚不存在。剧本库根目录放转换出的 roles.json、book.json、truth.txt。正式素材和输出不要放入 wolf。网页读取三份文件，不能直接打开 ZIP。

## 复验入口

- [已有的逐局日志](sim/jubensha/results.log) · [环境、剧本格式和操作说明](sim/jubensha/README.md)
- [页面](public/jubensha/index.html) · [发信、收卷、手机存档](public/jubensha/table.js) · [解析与计分](public/jubensha/engine.js) · [九节规则](public/jubensha/rules.js)
- [座位等待命令](seat/jubensha.sh) · [浏览器模拟](sim/jubensha/run.py) · [混合座位](sim/jubensha/mixed.py) · [本地 Git 测试](sim/jubensha/seat_test.py)

从 main 仓库根目录执行。已有 Playwright 和 Chromium 可跳过安装。

```sh
python -m pip install playwright
python -m playwright install chromium
python -u sim/jubensha/run.py
python -B sim/jubensha/mixed.py
python sim/jubensha/seat_test.py
```

## 我的实测结果

| 场景 | 结果 |
| --- | --- |
| late | 5/6 实等 180.03 秒，没代打，补交后正常结算 |
| revise | 收卷前改答生效，收卷后覆盖无效。歪标记、无标记及 150/60/40 字截断通过 |
| reload | 草稿和已交五份均能恢复，未重发 |
| tie | 自投、弃票单独退回，五票保留，3 比 3 判凶手逃脱 |
| replace | 手动换 Hydrogen，补发本席历史，原席迟交无效 |
| tamper | 真相多一个字节，校验失败并暂停结算 |
| mixed | 手机、Opus 和四个模拟 API，24 次模拟调用，五人并列 MVP |
| seat_test | 临时 Git 仓库自动点名，Opus 收六封、交五份，无单独已读回执 |

## 请重点核查

1. 原脚本把私本明文写入 Git 历史。保留 mail-req、mail-ans 和两个原脚本，用 WOLF_REPO 指向独立信箱私库。仍靠选手遵守不翻他人信的约定。剧本库须独立。
2. 默认五个 AI 都走信箱。除 Opus 外，另四席填官方模型 ID 才启用 API。无状态接口需要重带该席历史，刷新时未完成请求可能重新计费。
3. 投票锁定后再取真相。写本者填猜秘密判词，玩家填犯规次数，确认后统一发第六封结果。平票、同分 MVP、秘密分和扣分请重新核算。
4. 尚未实测真实 GitHub 并发、各家接口和钥匙字段、iPhone 后台恢复与下载、空会话长等待。网页不能保证手机后台持续轮询。接七之前先在空会话验证，不动七的登录和设置。

请在验收意见里写清所验提交号、通过或退回，以及失败时的复现步骤。公开仓库里不要放令牌、真本或正式对局记录。
