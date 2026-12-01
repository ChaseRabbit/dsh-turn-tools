# dsh-turn-tools

DeepSeek Harness（DSH）Web 会话的**本轮工具调用查看器**：每轮回复末尾的图标操作行内（copy / 分支按钮旁、与 token 用量 pill 同行平级，形式与 mnemon 的「存入记忆」按钮一致）增加一个扳手图标按钮；点开按工具分组查看本轮全部根调用，逐次展示参数摘要、状态、耗时、格式化参数 JSON、结果预览与失败原因，并按线名标注来源（内置 / Cordis 扩展 / Mnemon 记忆 / Agent 团队 / Office / `MCP · 服务器`）。

纯客户端插件：入口渲染在 `conversation.chat.assistant-actions` 槽位，数据由 Conversation Node Definition 折叠会话日志的 `tool/call` / `tool/result`（append 表面）事件按回合发布；只读、不落盘、不发送，卸载即完全移除。

## 功能

- **入口**：28px 圆形扳手按钮，hover / active / 焦点环与宿主图标行同规格，Tooltip 悬停提示。
- **面板**：CSS anchor 锚定弹层（复用宿主 stat-dialog 皮肤），Esc / 点击外部关闭，`prefers-reduced-motion` 下动效全关。
- **分组默认收起**，分组行即扫读摘要：工具线名（等宽字体）+ 来源徽标 + 次数 ×N + 累计耗时 + 失败数；点击展开逐次调用详情。
- **逐次调用详情**：状态圆点（成功/失败/运行中，颜色之外始终有文字）/ 参数摘要（悬停看原始 JSON）/ `#事件序号 · 耗时`；`步骤 N · 绝对时刻` 事实行；格式化参数 JSON 块（截 2000 字符，内部可滚动）；成功附结果预览（600 字符），失败附矢量警示图标 + `错误名 · 错误码` + 原因（400 字符）。
- **标题统计簇**：总调用 · 工具数，失败红色 / 运行中琥珀色。
- 固定字阶（13/12/11.5/11）、4/8px 间距节奏、深浅色主题全部走宿主 token。

## 安装

### 方式一：本地目录（最直接）

```powershell
git clone https://github.com/<你的用户名>/dsh-turn-tools.git
```

然后在 DSH 的 **Plugins（插件）** 面板 → **Add plugin（添加插件）**，选择克隆出的 `dsh-turn-tools` 目录即可。

### 方式二：助手代装（本机已装 DSH、会话里可用 plugin_manager 时）

把仓库克隆到任意目录后，让助手执行等价于 `install_bundle <目录绝对路径>` 的安装；助手也可以直接走插件管理器安装 npm 包名或 git 规格。

### 方式三：npm（发布后可用）

若你将本包发布到 npm，其他设备无需克隆：

```
Plugins → Add plugin → 输入 dsh-turn-tools@<版本>
# 或让助手通过 plugin_manager 安装 dsh-turn-tools@<版本>
```

### 安装后

刷新 DSH Web 页面（新装 bundle 需页面重新加载）。历史会话同样生效：数据从会话日志回放。

## 数据与边界

- 仅统计**根调用**（`tool/call` 事件即根调用）；工作流/子代理的 PTC 子调用由父工具卡片承载，面板内只显示 `子调用 ×N` 计数。
- 「来源」按线名约定识别：会话日志不记录工具注册来源；MCP 按 `mcp__<server>__<tool>` 前缀识别，其余按已知插件族前缀（`cordis_*` / `mnemon_*` / `agent_teams_*` / `team_task_*` / `office_*`），再其余归为「内置」。
- 历史会话中若加载窗口截断了 `turn/start`（极老回合），该回合不显示入口，与官方交付物卡片行为一致。
- 详情数据（参数原文、结果预览、失败原因）仅驻留客户端内存，不落盘、不发送。

## 源码结构

```
dsh-turn-tools/
├─ package.json        # dsh.bundle.patch + dsh.client（web 立即加载，注入 chat/conversation）
├─ cordis.patch.yml    # 插件行（id: turn-tools）
├─ index.js            # Host 半（空 apply，渲染全在 Client）
├─ client.js           # Client 模块：回合数据定义 + assistant-actions 入口 + 锚定面板
├─ locale/zh.json      # 插件管理器展示元数据（title/description/detail）
├─ locale/en.json
├─ docs/DETAIL.md      # 插件详情页文档
└─ icon.svg
```

## License

[MIT](LICENSE)
