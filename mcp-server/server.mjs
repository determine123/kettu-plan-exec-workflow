#!/usr/bin/env node
/**
 * codearts-mcp-server
 *
 * A dependency-free MCP (Model Context Protocol) server over stdio that
 * exposes a locally-installed Huawei CodeArts Agent (码道) CLI as an MCP tool.
 * Designed to be registered to Kettu's Codex / Gemini (Antigravity) agents
 * via ~/.codex/config.toml and ~/.gemini/config/mcp_config.json.
 *
 * No API key is stored here: it reuses the local codearts CLI login plus the
 * AK/SK already present in ~/.codeartsdoer/cli-credentials.json (or env).
 *
 * Protocol: MCP 2025-03-26 / JSON-RPC 2.0 over newline-delimited stdio.
 */
import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'

const HOME = homedir()

/** Resolve the codearts CLI path from config, env, or common install locations. */
function resolveCli() {
  if (process.env.CODEARTS_CLI_PATH) return process.env.CODEARTS_CLI_PATH
  const candidates = platform() === 'win32'
    ? [
        join(HOME, '.codeartsdoer', 'installers', 'codearts.cmd'),
        join(HOME, '.codeartsdoer', 'bin', 'codearts.cmd'),
      ]
    : [
        join(HOME, '.codeartsdoer', 'installers', 'codearts'),
        join(HOME, '.codeartsdoer', 'bin', 'codearts'),
      ]
  return candidates.find((p) => existsSync(p)) || candidates[0]
}

const CLI = resolveCli()
const TIMEOUT = Number(process.env.CODEARTS_MCP_TIMEOUT || 300000)
// codearts CLI enforces folder trust on cwd (case-sensitive drive letter on
// Windows). Point this at a directory already listed in trustedFolders.
const CWD = process.env.CODEARTS_MCP_CWD || process.cwd()

const MODELS = [
  'auto',
  'huaweicloud-maas/deepseek-v4.1-flash-1017',
  'huaweicloud-maas/GLM-5.2',
  'huaweicloud-maas/glm-5.3',
  'huaweicloud-maas/glm-5.3-flash',
  'huaweicloud-maas/kimi-k3',
  'huaweicloud-maas/kimi-k3.1-pro',
  'huaweicloud-maas/openpangu-2.1-pro',
  'huaweicloud-maas/speed',
]

function loadEnv() {
  const env = { ...process.env }
  try {
    const creds = JSON.parse(readFileSync(join(HOME, '.codeartsdoer', 'cli-credentials.json'), 'utf8'))
    if (creds.CODEARTS_CLI_AK && !env.CODEARTS_CLI_AK) env.CODEARTS_CLI_AK = creds.CODEARTS_CLI_AK
    if (creds.CODEARTS_CLI_SK && !env.CODEARTS_CLI_SK) env.CODEARTS_CLI_SK = creds.CODEARTS_CLI_SK
  } catch {}
  return env
}

function log(msg) { process.stderr.write(`[codearts-mcp] ${msg}\n`) }

async function runCodeArts(prompt, model) {
  const args = ['run']
  if (model && model !== 'auto') args.push('-m', model)
  args.push('-')
  const needsShell = /\.(cmd|bat)$/i.test(CLI)
  return await new Promise((resolve) => {
    let out = '', err = ''
    let child
    try {
      child = spawn(CLI, args, {
        cwd: CWD,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: needsShell,
        env: loadEnv(),
      })
    } catch (e) {
      return resolve(`CodeArts CLI 启动失败：${e.message}`)
    }
    const timer = setTimeout(() => { try { child.kill() } catch {} }, TIMEOUT)
    child.stdout.on('data', (d) => { out += d.toString() })
    child.stderr.on('data', (d) => { err += d.toString() })
    child.on('error', (e) => { clearTimeout(timer); resolve(`CodeArts CLI 启动失败：${e.message}`) })
    child.on('close', () => {
      clearTimeout(timer)
      const text = (out || err || '').trim()
      if (/不是内部或外部命令|not recognized as an internal|command not found|ENOENT/i.test(text)) {
        return resolve(`CodeArts CLI 未找到：${CLI}。请确认已安装码道 CLI，或设置 CODEARTS_CLI_PATH。`)
      }
      resolve(text || '(码道未返回内容)')
    })
    try { child.stdin.write(prompt); child.stdin.end() } catch {}
  })
}

const TOOLS = [
  {
    name: 'codearts_run',
    description:
      '调用本机华为 CodeArts Agent（码道）执行一个编程/文本任务，返回它的完整回答。' +
      '复用本机订阅登录态与 AK/SK，无需 API Key。' +
      '适合把具体的实现、改写、排错、生成代码等“干活”任务交给国产模型执行。' +
      '传入 model 可指定国产模型；不传则用 auto。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '发给码道的任务/问题全文' },
        model: {
          type: 'string',
          description: '可选模型 ID。auto 或形如 huaweicloud-maas/glm-5.3',
          enum: MODELS,
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'codearts_models',
    description: '列出本机码道可用的国产模型 ID。',
    inputSchema: { type: 'object', properties: {} },
  },
]

function send(obj) { process.stdout.write(JSON.stringify(obj) + '\n') }
function reply(id, result) { send({ jsonrpc: '2.0', id, result }) }
function fail(id, code, message) { send({ jsonrpc: '2.0', id, error: { code, message } }) }

async function handle(msg) {
  const { id, method, params } = msg
  switch (method) {
    case 'initialize':
      reply(id, {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'codearts-mcp-server', version: '1.0.0' },
      })
      break
    case 'notifications/initialized':
    case 'initialized':
      break
    case 'ping':
      reply(id, {})
      break
    case 'tools/list':
      reply(id, { tools: TOOLS })
      break
    case 'tools/call': {
      const name = params?.name
      const args = params?.arguments || {}
      try {
        if (name === 'codearts_models') {
          reply(id, { content: [{ type: 'text', text: MODELS.join('\n') }] })
        } else if (name === 'codearts_run') {
          if (!args.prompt || typeof args.prompt !== 'string') {
            reply(id, { content: [{ type: 'text', text: '缺少 prompt 参数' }], isError: true })
            break
          }
          log(`run model=${args.model || 'auto'} prompt=${args.prompt.length} chars`)
          const text = await runCodeArts(args.prompt, args.model)
          reply(id, { content: [{ type: 'text', text }] })
        } else {
          fail(id, -32601, `Unknown tool: ${name}`)
        }
      } catch (e) {
        reply(id, { content: [{ type: 'text', text: `执行失败：${e.message}` }], isError: true })
      }
      break
    }
    case 'resources/list':
      reply(id, { resources: [] })
      break
    case 'prompts/list':
      reply(id, { prompts: [] })
      break
    default:
      if (id !== undefined) fail(id, -32601, `Method not found: ${method}`)
  }
}

log(`ready. cli=${CLI} cwd=${CWD}`)
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const s = line.trim()
  if (!s) return
  let msg
  try { msg = JSON.parse(s) } catch { return }
  handle(msg).catch((e) => log(`handler error: ${e.message}`))
})
