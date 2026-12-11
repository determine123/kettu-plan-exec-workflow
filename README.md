# Kettu 规划—执行工作流

> **强模型规划 + 国产订阅模型干活**：在 Kettu 里让 Codex / Gemini（Antigravity）负责拆解与验收，把真正的编码、改写、排错任务交给本机已订阅的国产模型（华为码道 CodeArts Agent 等）——全程复用本机登录态与 AK/SK，**不需要任何按量 API Key**。

当前版本：**1.0.0**。本项目由个人维护，与 OpenAI、Google、华为、Kettu 官方无隶属关系。

> **官网与完整教程**：https://determine123.github.io/kettu-plan-exec-workflow/

## 为什么做这个

订阅制的国产 coding agent（码道 / Qoder / CodeBuddy 等）通常按积分计费，而强推理模型（Codex、Gemini）适合做规划和验收，但让它们逐字写全部代码很贵。业界的 Planner–Executor（Plan/Act 双模型）思路是：**强模型只做少量高价值决策，便宜/已订阅的模型承担执行**。

这里把这条思路落到一台已经装好 Kettu + Codex（ChatGPT Plus）+ 码道 CLI 的 Windows 机器上，并且把中间那层「MCP 桥」开源出来——它把本机码道 CLI 包装成一个标准 MCP server，让 Kettu 里的 Codex 和 Gemini 都能把活派给它。

## 工作流

```
┌─────────────────────────────────────────────────────┐
│  Kettu（多 Agent 调度 GUI）                          │
│                                                     │
│  规划层（有额度、plan 模式）                          │
│    ├─ Codex（ChatGPT Plus）                          │
│    └─ Gemini / Antigravity（可选，需有 credits）      │
│              │ 拆解任务 / 验收                        │
│              ▼                                       │
│  执行层：MCP 工具 codearts_run                        │
│              │                                       │
└──────────────┼──────────────────────────────────────┘
               ▼
      本机码道 CLI + AK/SK（订阅制、零 API Key）
      GLM / DeepSeek / Kimi / 盘古 等国产模型
               │ 产出代码 / 改写 / 排错
               ▼
      规划层用本机 python + pytest 验收闭环
```

**分工原则**：规划层负责「做什么、怎么验收」，执行层负责「把它做出来」。执行层生成的文本/代码回传给规划层，由规划层在本机真正运行测试完成验收。

## 功能

- **零 API Key**：复用本机码道登录态 + `~/.codeartsdoer/cli-credentials.json` 里的 AK/SK，不向任何中转服务发送密钥。
- **双规划端**：同一套 MCP 工具同时挂给 Codex（`~/.codex/config.toml`）与 Gemini/Antigravity（`~/.gemini/config/mcp_config.json`），谁有额度谁上。
- **标准 MCP 协议**：零依赖、单文件 stdio server（MCP 2025-03-26），可被任何 MCP 客户端调用，不绑定 Kettu。
- **国产模型可选**：`codearts_run` 支持指定模型（`glm-5.3`、`deepseek-v4.1-flash`、`kimi-k3`、`openpangu` 等），`codearts_models` 列出可用 ID。
- **端到端可验证**：附带 smoke test 客户端与两个真实案例（快排、二分查找的姊妹篇 pair_sum），证明「规划 → 执行 → 验收」闭环。
- **故障排查文档**：记录了两个真实踩过的坑——codearts CLI 的文件夹信任大小写敏感、Codex 的 node_repl 执行器路径在升级后失效导致命令空输出。

## 前置条件

| 组件 | 要求 | 说明 |
|---|---|---|
| Kettu | 桌面版 | 多 Agent 调度 GUI，内置 Codex / Antigravity agent |
| Codex | ChatGPT Plus（有额度） | 作为规划主力；`plan` 模式天然适合先规划后动手 |
| Gemini / Antigravity | 可选，需有 credits | 作为第二规划端；无额度可不用 |
| 码道 CLI | 已安装并登录 | 华为 CodeArts Agent；AK/SK 已配置到 `~/.codeartsdoer/cli-credentials.json` |
| Node.js | 18+ | 运行 MCP server |
| Python | 3.9+ | 规划层验收测试用 |

> 术语说明：国产「订阅模型」指按套餐/积分计费、可用本机登录态调用的模型服务。本项目不破解、不绕过任何计费，仅在用户已有合法订阅的前提下复用其官方 CLI 登录态。

## 安装

### 1. 克隆仓库

```bash
git clone https://github.com/determine123/kettu-plan-exec-workflow.git
cd kettu-plan-exec-workflow
```

### 2. 确认码道 CLI 可用

```powershell
& "$env:USERPROFILE\.codeartsdoer\installers\codearts.cmd" -m auto "只回复OK"
```

能返回 AI 回复即可。若提示「文件夹未被信任」，把你的项目目录按**正确大小写**加入 `~/.codeartsdoer/cli-data/settings.json` 的 `trustedFolders`。

### 3. 注册 MCP server

#### 挂给 Codex

编辑 `~/.codex/config.toml`，追加（把 `NODE` 与 `SERVER` 换成你的实际路径）：

```toml
[mcp_servers.codearts]
command = 'C:\path\to\node.exe'
args = ['D:\path\to\kettu-plan-exec-workflow\mcp-server\server.mjs']
env = { CODEARTS_MCP_CWD = "D:\\你的项目目录", CODEARTS_MCP_TIMEOUT = "300000" }
startup_timeout_sec = 30
```

#### 挂给 Gemini / Antigravity（可选）

```bash
agy mcp add --env CODEARTS_MCP_CWD=D:/你的项目目录 codearts \
  "C:/path/to/node.exe" \
  "D:/path/to/kettu-plan-exec-workflow/mcp-server/server.mjs"
```

配置会落到 `~/.gemini/config/mcp_config.json`，用 `agy mcp list` 确认 `codearts` 已 enabled。

### 4. 冒烟测试

```bash
set CODEARTS_MCP_CWD=D:\你的项目目录
node mcp-server\test-client.mjs
```

应看到 `INIT: codearts-mcp-server`、`TOOLS: codearts_run, codearts_models`、模型列表，以及真实 `codearts_run` 返回 `OK`。

### 5. 重启 Kettu

在设置 → Harnesses 点「重新加载环境」，或直接重启 Kettu，让它重读配置并发现新的 MCP 工具。

## 使用

在 Kettu 里新开一个 Codex 会话，直接下达任务，例如：

```
用 codearts 工具写一个 Python 文件 D:\你的项目\pair_sum.py:
实现 pair_sum(nums, target)，返回所有和为 target 的不重复二元组，按升序排列。
要求纯标准库、不修改输入、处理重复元素。
写完后用 python 运行验证 pair_sum([1,5,5,2,3],8) 的结果，
把码道的返回和你实际跑出来的输出都贴给我。
```

Codex 会规划 → 调用 `codearts_run` → 码道写出文件 → Codex 在本机运行示例验收。更多示例见 [`examples/`](examples/)。

## 验证记录

仓库 `examples/` 下保留了两个在真实环境跑通的案例，含会话证据说明：

| 案例 | 规划层 | 执行层 | 验收 |
|---|---|---|---|
| 冒泡排序 | Codex plan | 码道 GLM-5.3 | 12 个 pytest 用例通过 |
| 快速排序 | Codex plan | 码道 GLM-5.3 | 14 个 pytest 用例通过 |
| pair_sum | Codex plan | 码道 GLM-5.3 | `[(3, 5)]`，本机运行 exit 0 |

## 故障排查

### 命令空输出、python 进程拉不起来（Codex 侧）

现象：Codex 连续多次调用 shell/python 都返回空输出，无法验证。

根因之一：`~/.codex/config.toml` 里 `node_repl` 执行器路径指向了旧 runtime hash（例如 `5649c8f9...`），而 ChatGPT 客户端升级后该目录已不存在。检查：

```bash
grep -n "node_repl.exe" ~/.codex/config.toml
ls ~/.codex/../AppData/Local/OpenAI/Codex/runtimes/cua_node/
```

若路径 hash 不匹配，把 config.toml 里所有旧 hash 替换为现存目录的 hash，然后重启 Kettu。

### 码道提示「文件夹未被信任」

码道对 cwd 做信任校验，且 Windows 盘符大小写敏感。确认 `CODEARTS_MCP_CWD` 与 `trustedFolders` 里的大小写完全一致（例如都用 `D:\...`）。

### 码道子代理说「本机终端无法回传验证输出」

这是码道 CLI 非交互输出通道的已知限制，不影响它写文件。验收交给规划层（Codex）在本机执行测试完成，这正是本工作流的分工设计。

## 隐私与权限

- 本项目的 MCP server 只在本机 stdio 运行，**不监听网络、不上传任何文件**。
- 它读取 `~/.codeartsdoer/cli-credentials.json` 的 AK/SK 注入码道 CLI 子进程环境，**不记录、不外发**密钥。
- 仓库不含任何真实密钥、账号或本机路径；示例中的路径仅作演示。
- 使用前请确认你有权在自动化流程中使用相应模型的订阅。

## 许可

原创代码采用 [MIT License](LICENSE)。本项目的「插件/桥」思路受 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) 的 plugin 机制启发，但代码为独立实现，未复制其源码。

## 致谢

- [Kettu](https://www.kettu.sh/) —— 多 Agent 调度 GUI
- [Model Context Protocol](https://modelcontextprotocol.io/) —— 工具协议
- [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) —— plugin 架构参考
