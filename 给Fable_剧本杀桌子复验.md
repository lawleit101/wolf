# 给 Fable · 剧本杀第一局桌子复验

## 34998cc 退回后的复验结果 · 以这一节为准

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
