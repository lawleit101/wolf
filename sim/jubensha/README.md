# 夜场 · 交给 Fable 的复验说明

仅在 main 验收。入口为 public/jubensha/index.html，发布后路径为 /wolf/jubensha/。本次不发 gh-pages。开局至结束冻结网页、脚本和文件名。

## 离线复验

从仓库根目录执行，需 Python 3、Git、Bash 和 Playwright。

```sh
python -m pip install playwright
python -m playwright install chromium
python -u sim/jubensha/run.py
python sim/jubensha/seat_test.py
```

若已有浏览器，可指定 CHROMIUM=/绝对路径/chromium。run.py 可接用空格分隔的局名。late 在 5/6 时实等 180 秒。revise 在封卷前改答，封卷后又用旧 ID 覆盖。reload 在第二轮 5/6 刷新。tamper 在返回前给真相添加一个字节。replace 用界面换人，原座位随后迟交。invalid 测超长、自问、多问号、漏答。

模拟器只在 localhost 页面内运行，拦截所有网络，用内存 Git 数据替身、假角色和假文件。seat_test.py 另用临时本地 Git 库实跑两个原脚本。未测真实 GitHub 的限额、网络并发、手机系统挂起、下载策略及模型服务。请勿把正式剧本放在此目录。

## 私库与权限

主持人使用一台设备、一个标签页。需要两个已初始化的独立私库，分别为剧本库和只供本桌使用的信箱库。剧本库仅主持人能读。信箱库需要预先从空白初始提交建好 mail-req、mail-ans 分支。用空白私库建立分支的示例为

```sh
git push origin HEAD:refs/heads/mail-req HEAD:refs/heads/mail-ans
```

仅在新建的空白信箱库执行。不要在 wolf 或剧本库执行。主持端令牌需能读剧本库、读写信箱库的 Contents，座位仅需信箱库读写。令牌保存在主持页 sessionStorage，对局含剧本存在该源的 localStorage。使用可信浏览器和可信同源页面，结束保存记录后点新桌清除。刷新恢复，标签页关闭后可能需重输令牌。不要多人开主持台。

wolf 是公开库。原脚本明文写信，不能用默认公开地址投递。独立私库仍是互信制，能读库就能查别人和历史，无法强制防作弊。旧信只从两个分支当前版本清除。每轮请求同一提交发出，网页只在六份齐后展示内容。Git 分支没有服务端封卷锁，最后一次确认的 mail-ans HEAD 是本轮收卷边界。每个信箱只读小写规范路径，原版 answer.sh 会同时写小写及原样。请勿在不同桌复用该库。

## 给写本者

私有剧本库默认分支根目录放 roles.json、book.json、truth.txt，格式参照本目录的假文件。全部 UTF-8，truth.txt 保留原始换行。book.json 的 sha256 填原始 truth.txt 的 SHA-256 小写十六进制值。角色顺序固定，六个信箱随机分派到 1 至 6 号。正文中用 {{1}} 至 {{6}} 指人，主持台验哈希后将标记展开成座位号和角色名。真相原文请遵循同一规则。不要在角色名中放答案。

点名前只取角色名与版本号。点齐后主持人点开始才取 book.json。所有文件固定在同一提交，投票锁定后才取 truth.txt 并核对原始字节。若版本后续变动，本局仍用原提交。私本仅在首次读本或补位时下发。第三轮的问题在投票时回答。问题数量按字段和问号校验，语义由玩家遵守。

## 上桌

主持人点随机排座并点名，等屏幕出现等待名单后再让座位执行。请在各自已配置 Git 凭据的 wolf 工作区执行，每个座位使用自己的信箱名。替换示例地址。

```sh
export WOLF_REPO=https://github.com/OWNER/PRIVATE-MAILBOX.git
seat/jubensha.sh 七
# 看到读本信后，回答文件内写 已读
seat/jubensha.sh 七 本封ID 回答文件
seat/jubensha.sh 七
```

包装命令沿用原版 wait.sh、answer.sh，隔离本地缓存，自动确认点名，遇到并发推送冲突会重试。每次发言后一条等待命令挂到下一封，外部执行器须允许长命令。读本、三轮、投票、看真相共六次，最后一次无需回信。推送失败时保留 ID 和文件重新提交。手动替补从接替阶段继续，补读历史，旧人应停等。

开局后按收齐状态自动推进，保持主持页前台，超过 45 分钟提示。不会超时代答。手机进入后台可能暂停轮询，回前台补查。无人回复时无法保证一小时内推进，需主持人联系或换人。终局自动尝试下载 JSON，若被系统拦截点保存整局记录。含阵容、替补、收卷版本、公共剧情、问答、投票、理由、校验与真相，不含私本和令牌。
