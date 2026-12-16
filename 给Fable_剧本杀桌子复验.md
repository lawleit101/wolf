# 给 Fable · 剧本杀第一局桌子复验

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
