# Kettu Planner–Executor Workflow

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![MCP 2025-03-26](https://img.shields.io/badge/MCP-2025--03--26-blue.svg)](https://modelcontextprotocol.io/)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078d4.svg)](#prerequisites)
[![Version](https://img.shields.io/badge/version-1.0.0-orange.svg)](#)

> **Strong models plan, subscription models execute.** Run Codex / Gemini (Antigravity) in [Kettu](https://www.kettu.sh/) as the planner and reviewer, and hand the real coding, rewriting, and debugging to already-subscribed Chinese models on your own machine (Huawei CodeArts Agent, and others). Everything reuses your local login state and AK/SK — **no pay-as-you-go API key required**.

Current version: **1.0.0**. This is a personal project and is not affiliated with OpenAI, Google, Huawei, or Kettu.

> **Website & full tutorial**: https://determine123.github.io/kettu-plan-exec-workflow/

---

## Table of Contents

- [Why This Exists](#why-this-exists)
- [How It Works](#how-it-works)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Usage](#usage)
- [MCP Tools Reference](#mcp-tools-reference)
- [Environment Variables](#environment-variables)
- [Verified Examples](#verified-examples)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Privacy & Permissions](#privacy--permissions)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgments](#acknowledgments)

---

## Why This Exists

Subscription-based Chinese coding agents (CodeArts, Qoder, CodeBuddy, etc.) are usually billed by credits, while strong reasoning models (Codex, Gemini) are good at planning and review — but letting them write every line of code is expensive. The industry's **Planner–Executor** pattern (Plan/Act dual-model) captures this: **the strong model makes a few high-value decisions; the cheaper or already-subscribed model does the execution.**

This project brings that pattern to a Windows machine that already has Kettu + Codex (ChatGPT Plus) + the CodeArts CLI installed, and open-sources the middle layer — an **MCP bridge** that wraps the local CodeArts CLI as a standard MCP server, so both Codex and Gemini in Kettu can delegate work to it.

> Terminology: a Chinese "subscription model" here means a model service billed by plan/credits and callable through a local login state. This project does **not** crack or bypass any billing; it only reuses the official CLI login state provided the user already has a legitimate subscription.

---

## How It Works

```
┌─────────────────────────────────────────────────────┐
│  Kettu (multi-agent orchestration GUI)              │
│                                                     │
│  Planner tier (has quota, plan mode)                 │
│    ├─ Codex (ChatGPT Plus)                          │
│    └─ Gemini / Antigravity (optional, needs credits) │
│              │  decompose tasks / review            │
│              ▼                                       │
│  Executor tier: MCP tool  codearts_run              │
│              │                                       │
└──────────────┼──────────────────────────────────────┘
               ▼
      Local CodeArts CLI + AK/SK (subscription, zero API key)
      GLM / DeepSeek / Kimi / Pangu and other Chinese models
               │  produce code / rewrite / debug
               ▼
      Planner runs local python + pytest to close the loop
```

**Division of labor**: the planner decides *what to do and how to verify it*; the executor *gets it done*. Text/code produced by the executor is returned to the planner, which actually runs the tests locally to complete verification.

---

## Features

- **Zero API key**: reuses the local CodeArts login state plus the AK/SK in `~/.codeartsdoer/cli-credentials.json`; no secret is ever sent to any relay service.
- **Two planner endpoints**: the same MCP tool is registered with both Codex (`~/.codex/config.toml`) and Gemini/Antigravity (`~/.gemini/config/mcp_config.json`) — whoever has quota takes the job.
- **Standard MCP protocol**: a zero-dependency, single-file stdio server (MCP 2025-03-26), callable by any MCP client and not tied to Kettu.
- **Chinese model selection**: `codearts_run` accepts a model ID (`glm-5.3`, `deepseek-v4.1-flash`, `kimi-k3`, `openpangu`, ...); `codearts_models` lists the available IDs.
- **End-to-end verifiable**: ships a smoke-test client and three real cases (bubble sort, quicksort, and pair_sum) proving the plan → execute → verify loop.
- **Troubleshooting included**: documents two real pitfalls — the CodeArts CLI's case-sensitive folder-trust check, and Codex's `node_repl` executor path breaking after an upgrade and causing empty command output.
- **Local-first & private**: the server runs only over stdio on your machine — no network listener, no file uploads.

---

## Prerequisites

| Component | Requirement | Notes |
|---|---|---|
| Kettu | Desktop version | Multi-agent orchestration GUI; bundles Codex / Antigravity agents |
| Codex | ChatGPT Plus (with quota) | Primary planner; `plan` mode is a natural fit for plan-then-act |
| Gemini / Antigravity | Optional, needs credits | Secondary planner; can be skipped if out of quota |
| CodeArts CLI | Installed and logged in | Huawei CodeArts Agent; AK/SK configured in `~/.codeartsdoer/cli-credentials.json` |
| Node.js | 18+ | Runs the MCP server |
| Python | 3.9+ | Used by the planner for verification tests |

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/determine123/kettu-plan-exec-workflow.git
cd kettu-plan-exec-workflow
```

### 2. Verify the CodeArts CLI works

```powershell
& "$env:USERPROFILE\.codeartsdoer\installers\codearts.cmd" -m auto "Reply with OK only"
```

An AI reply means you are good to go. If you see a "folder not trusted" message, add your project directory to `trustedFolders` in `~/.codeartsdoer/cli-data/settings.json` using the **correct letter case**.

### 3. Register the MCP server

#### For Codex

Edit `~/.codex/config.toml` and append (replace `NODE` and `SERVER` with your real paths):

```toml
[mcp_servers.codearts]
command = 'C:\path\to\node.exe'
args = ['D:\path\to\kettu-plan-exec-workflow\mcp-server\server.mjs']
env = { CODEARTS_MCP_CWD = "D:\\your\\project\\dir", CODEARTS_MCP_TIMEOUT = "300000" }
startup_timeout_sec = 30
```

#### For Gemini / Antigravity (optional)

```bash
agy mcp add --env CODEARTS_MCP_CWD=D:/your/project/dir codearts \
  "C:/path/to/node.exe" \
  "D:/path/to/kettu-plan-exec-workflow/mcp-server/server.mjs"
```

The config lands in `~/.gemini/config/mcp_config.json`; confirm with `agy mcp list` that `codearts` is enabled.

### 4. Smoke test

```powershell
$env:CODEARTS_MCP_CWD = "D:\your\project\dir"
node mcp-server\test-client.mjs
```

You should see `INIT: codearts-mcp-server`, `TOOLS: codearts_run, codearts_models`, the model list, and a real `codearts_run` returning `OK`.

### 5. Reload Kettu

In Settings → Harnesses click **Reload environment**, or restart Kettu, so it re-reads the config and discovers the new MCP tool.

---

## Usage

Open a new Codex session in Kettu and give it a task, for example:

```text
Use the codearts tool to write a Python file D:\your\project\pair_sum.py:
Implement pair_sum(nums, target) returning all unique pairs that sum to
target, sorted ascending. Standard library only, do not mutate the input,
handle duplicates. After writing it, run it with python to verify
pair_sum([1,5,5,2,3],8) and paste both the codearts response and your
actual output back to me.
```

Codex will plan → call `codearts_run` → CodeArts writes the file → Codex runs the example locally to verify. More examples are in [`examples/`](examples/).

---

## MCP Tools Reference

| Tool | Arguments | Returns |
|---|---|---|
| `codearts_run` | `prompt` (string, required) — the task/code to send; `model` (string, optional) — model ID, defaults to `auto` | The model's text output (code, explanation, etc.) |
| `codearts_models` | none | The list of currently available model IDs |

Both tools are exposed over stdio using MCP 2025-03-26. The server auto-detects the CodeArts CLI from your home directory; see [Environment Variables](#environment-variables) to override paths.

---

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `CODEARTS_CLI_PATH` | Auto-detected under `~` | Absolute path to `codearts.cmd` |
| `CODEARTS_MCP_CWD` | Current working directory | Working directory for the CLI (must be in CodeArts' trust list, correct case) |
| `CODEARTS_MCP_TIMEOUT` | `300000` | Per-call timeout in milliseconds |
| `CODEARTS_AK` / `CODEARTS_SK` | Read from `~/.codeartsdoer/cli-credentials.json` | Optional explicit credentials override |

---

## Verified Examples

Three cases in `examples/` were run in a real environment with session evidence:

| Case | Planner | Executor | Verification |
|---|---|---|---|
| Bubble sort | Codex plan | CodeArts GLM-5.3 | 12 pytest cases passed |
| Quicksort | Codex plan | CodeArts GLM-5.3 | 14 pytest cases passed |
| pair_sum | Codex plan | CodeArts GLM-5.3 | `[(3, 5)]`, local run exit 0 |

> Note: the CodeArts sub-agent may report "local terminal cannot return verification output" — a known limitation of its non-interactive output channel. It does not affect file writing; verification is performed by the planner (Codex) running tests locally. This is exactly the intended division of labor.

---

## Project Structure

```
kettu-plan-exec-workflow/
├── README.md                 # This document
├── LICENSE                   # MIT License
├── AGENTS.md                 # Maintenance conventions
├── mcp-server/
│   ├── server.mjs            # Zero-dependency stdio MCP server
│   └── test-client.mjs       # Smoke-test client
├── examples/
│   ├── README.md             # Case index
│   ├── pair_sum.py           # Real generated case
│   └── codex-config.toml     # Codex MCP config template
├── docs/
│   ├── index.html            # Project website (GitHub Pages)
│   └── 配置指南.md            # Detailed configuration guide (Chinese)
└── .github/workflows/ci.yml  # Syntax checks
```

---

## Troubleshooting

### Empty command output / python process won't start (Codex side)

**Symptom**: Codex repeatedly calls shell/python but gets empty output, so it cannot verify anything.

**One root cause**: the `node_repl` executor path in `~/.codex/config.toml` points to an old runtime hash (e.g. `5649c8f9...`) that no longer exists after a ChatGPT client upgrade. Check:

```bash
grep -n "node_repl.exe" ~/.codex/config.toml
ls ~/.codex/../AppData/Local/OpenAI/Codex/runtimes/cua_node/
```

If the hash does not match, replace every old hash in `config.toml` with the existing directory's hash, then restart Kettu.

### CodeArts says "folder not trusted"

CodeArts validates the working directory and Windows drive letters are case-sensitive. Make sure `CODEARTS_MCP_CWD` and `trustedFolders` use exactly the same case (e.g. all `D:\...`).

### CodeArts sub-agent says "local terminal cannot return verification output"

A known limitation of the CLI's non-interactive output channel. It does not affect file writing. Let the planner (Codex) run the tests locally — that is the design of this workflow.

### Gemini / Antigravity shows "Verification Required"

Antigravity requires a one-time human verification in the browser. Complete it once with the logged-in Google account, then retry the prompt. This is an account-side check, not a bridge issue.

---

## Privacy & Permissions

- The MCP server runs only over local stdio; it **does not listen on the network or upload any files**.
- It reads the AK/SK from `~/.codeartsdoer/cli-credentials.json` and injects them into the CodeArts child-process environment — **never logged or transmitted**.
- The repository contains no real keys, accounts, or machine-specific paths; example paths are for demonstration only.
- Before use, make sure you are entitled to use the relevant model subscriptions in an automated workflow.

---

## Contributing

Issues and pull requests are welcome. A few notes:

- Keep the MCP server **zero-dependency** and single-file; it is designed to be dropped into any MCP client.
- Never commit credentials, account data, or machine-specific absolute paths. Use environment variables and placeholders.
- After changing docs in `docs/`, verify the website still renders and links resolve.
- Run `node --check mcp-server/server.mjs` and the smoke-test client before opening a PR.

---

## License

Original code is released under the [MIT License](LICENSE). The plugin/bridge idea was inspired by the plugin mechanism of [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness), but the code is an independent implementation and no source was copied.

---

## Acknowledgments

- [Kettu](https://www.kettu.sh/) — multi-agent orchestration GUI
- [Model Context Protocol](https://modelcontextprotocol.io/) — the tool protocol
- [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) — plugin architecture reference
