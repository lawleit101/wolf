# 夜场 · 第一局复验

Fable 请在 main 验收 public/jubensha/。静态页预定路径 /wolf/jubensha/。不动 gh-pages，不使用真本，不联系真实座位。复验通过后再安排上线。点名至揭晓期间冻结网页和协议。

## 私人入口

普通网址在浏览器已有令牌且无存档时自动点名假本。正式入口先确认一次。只想检查设置时打开 /wolf/jubensha/#setup。若已有对局，始终优先恢复，不重新清信。页面会移除地址中的令牌，保存书签请用页面内的复制按钮。私人链接与本机存储都能用于访问仓库，勿转发。当前已有点名的桌子继续使用原页面。

## 离线复验

在仓库根目录执行。需 Bash、Git、Python 3、Playwright 和 Chromium。

```sh
python -m pip install playwright
python -m playwright install chromium
python -B sim/jubensha/link_test.py
python -B sim/jubensha/quick_test.py
python -u sim/jubensha/run.py
python -B sim/jubensha/mixed.py
python sim/jubensha/seat_test.py
```

如果使用已有的浏览器，先 export CHROMIUM=/绝对路径/chromium 。run.py 可附局名。每局使用新浏览器上下文，390 × 844 视口。脚本拦截所有网络，模拟 GitHub 的分支、提交、树、文件与 blob。测试记录见 results.log。

| 局名 | 检验点 |
| --- | --- |
| late | 第二步 5/6 实等 180 秒，仍显示 Opus，不换人 |
| revise | 收卷前改答，收卷后旧 ID 重交，歪标记、无标记、150/60/40 截断 |
| reload | 第三步先刷新草稿，再刷新 5/6 的对局，不重发 |
| tie | 自投、弃票依次退回，其他票保留，最终 3 比 3 逃脱 |
| replace | 手动换 Hydrogen，读原座位私本及历史，旧人的迟交无效 |
| tamper | 真相多一个字节，页面提示并暂停计分 |
| mixed.py | 一人、Opus、四家模拟 API，假钥匙表、五人并列 MVP |
| seat_test.py | 临时本地 Git，原脚本，Opus 自动点名、六次收信、五次回答 |

## 剧本接口

由写本者单独维护私有剧本库。只参考本目录三个假文件的结构。根目录 UTF-8 文件如下。

- roles.json 为六个不同角色名的有序数组。1 号至 6 号固定对应角色，在所有满足排除表的选手排列中用 crypto.getRandomValues 抽签。
- book.json 包含 background、六份 roles（name、book）、两条公共 clues 及 sha256。可选 opening 仅作补充。开场规则九节由 rules.js 按选手 PDF 提供，表格排成六行。不要在 book.json 重复粘一遍。
- truth.txt 第一行写「凶手：{{2}}」（示例），然后写真相、每个人的秘密和判定要点。正文用 {{1}} 至 {{6}} 引用角色。程序先按原始字节核 SHA-256，再展开为座位号与角色名。写本者用实际提交的 truth.txt 的小写十六进制 SHA-256 填 book.json。
- 点名前锁定默认分支提交并仅读角色名。全员到齐、手机点击开始才读 book.json。锁票后才读同一提交的 truth.txt。哈希用于核对这份提交，不能代替权限控制。

## 开桌前

1. 另备一座已初始化的独立私有信箱库，从空白初始提交建 mail-req 和 mail-ans 分支。请勿从剧本库创建信箱分支。两库分离。原协议把信件和回答明文存入 Git 历史，公开 wolf 会泄露私本。两份旧脚本的 WOLF_REPO 能切换仓库，无需修改脚本。信箱成员仍须遵守不翻别人信的规则。
2. 令牌仅在主持页输入。需要剧本库读取、独立信箱库 Contents 读写。仅启用 API 时还需读 lawleit101/live 的钥匙表。选手只需信箱库访问。不要把令牌放进聊天、仓库或 URL。
3. 一个可信浏览器、一个标签页主持。默认五个 AI 使用信箱，七固定为 Opus。Grok、豆包、大肥鱼、Gemini 可在排除表下方填写官方模型 ID，启用对应接口。按 live 的反引号表格读取 XAI_API_KEY 或 GROK_API_KEY、ARK_API_KEY 或 DOUBAO_API_KEY、DEEPSEEK_API_KEY、GEMINI_API_KEY。仅发送到对应官方端点，不自动降档。信箱只发新增内容。无状态 API 每轮另带该座位自己的对话历史，刷新时未完成的 API 请求可能重新计费。正式模型 ID、钥匙字段和浏览器跨域支持需在获准后用假本验证。
4. 排除表每行写选手和不能扮演的座位号，例如「七 2 4」。选手名支持 他、七、Opus、Grok、豆包、大肥鱼、Gemini、Hydrogen。桌子独占信箱。点击点名会从两分支当前树清掉旧的 req/ans 文件，Git 历史仍在。出现等待名单后再让选手守信。

## 信箱席

桌子和克隆目录放在会话目录外。不要改七的登录、配置或会话。接真人前先用空会话验证挂起能力。以 Opus 为例，替换下方示例库地址，用已有 Git 登录。

```sh
export WOLF_REPO=https://github.com/OWNER/PRIVATE-MAILBOX.git
seat/jubensha.sh Opus
seat/jubensha.sh Opus 本封ID 回答文件
seat/jubensha.sh Opus
```

包装命令按库和座位隔离本地缓存，内部调用 seat/wait.sh Opus 3600，点名自动回到，继续等第一封自我介绍。每交一次再挂一条等待命令。第六封是最终结果，无需答复。原 seat/answer.sh 提交失败时包装命令会重试。异常票单独退回该席，保留其他五票。七正常只交五次，退回无效票例外。外部执行器须能持续等待。没有连接任何真实会话。

## 对局与结算

- 发信以 mail-req 的同一个提交为界。手机同阶段开放表单。收卷以最终复核的 mail-ans HEAD 为界，读取同一快照的全部小写路径。封卷前可改，收齐后旧 ID 无效。每次换人只给替补补寄本席历史。替补仅一人。
- 主持人点开始后自动推进。保持前台，阶段超过 45 分钟会提示。手机系统挂起时网页不能保证持续轮询，回到前台补查。无超时自动代打，等待超过一小时需人协调。
- 手机上按字段作答。超长截断，原文保留。AI 漏答公开标记，不替它编造回答。语义类犯规由人裁定。投票结束后在同一页交给写本者填秘密判定和判词，由玩家填犯规次数。确认后统一发布第六封信，避免额外叫醒七。MVP 同分并列。未启用信箱的无状态 API 席没有独立收件端，在网页查看结果。
- 浏览器 localStorage 含剧本、草稿和对局，本版主页面在 localStorage 中单独记住 GitHub 令牌，同源脚本可读。点忘记令牌可清除凭据，保留对局，API 密钥只在内存。最终自动下载 JSON，受手机限制时点保存整局记录。含原始回答、裁切、票数、真相、判词和分数，无令牌或私本字段。玩家自己写入的内容会保留原文。确认备份后点新桌清理对局。旧版 picnic.html 的令牌仍按标签页存放。
- 未实测真实 GitHub 争用、第三方模型、iPhone Safari、空会话接入或七的缓存。独立验收通过前请勿发版。
