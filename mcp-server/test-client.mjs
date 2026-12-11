#!/usr/bin/env node
/**
 * Small MCP client that smoke-tests server.mjs: initialize -> tools/list ->
 * codearts_models -> one real codearts_run call. Set CODEARTS_MCP_CWD to a
 * trusted folder before running.
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const node = process.execPath
const server = join(here, 'server.mjs')
const env = { ...process.env }
const child = spawn(node, [server], { stdio: ['pipe', 'pipe', 'pipe'], env })

let buf = ''
child.stdout.on('data', (d) => { buf += d.toString() })
child.stderr.on('data', (d) => process.stdout.write('[server] ' + d.toString()))

function send(id, method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
}
function waitFor(id, ms = 180000) {
  return new Promise((res) => {
    const t = Date.now()
    const iv = setInterval(() => {
      for (const line of buf.split('\n')) {
        if (!line.trim()) continue
        try {
          const o = JSON.parse(line)
          if (o.id === id) { clearInterval(iv); res(o); return }
        } catch {}
      }
      if (Date.now() - t > ms) { clearInterval(iv); res({ id, timeout: true, raw: buf.slice(-600) }) }
    }, 100)
  })
}

async function main() {
  send(1, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } })
  const init = await waitFor(1)
  console.log('INIT:', init.result?.serverInfo?.name || JSON.stringify(init).slice(0, 200))
  send(2, 'notifications/initialized', {})
  send(3, 'tools/list', {})
  const tools = await waitFor(3)
  console.log('TOOLS:', (tools.result?.tools || []).map((t) => t.name).join(', '))
  send(4, 'tools/call', { name: 'codearts_models', arguments: {} })
  const models = await waitFor(4)
  console.log('MODELS:', (models.result?.content?.[0]?.text || '').split('\n').length, 'models')
  console.log('--- calling codearts_run (real) ---')
  send(5, 'tools/call', { name: 'codearts_run', arguments: { prompt: '只回复 OK', model: 'auto' } })
  const run = await waitFor(5)
  const text = run.result?.content?.[0]?.text || JSON.stringify(run).slice(0, 300)
  console.log('RUN result:', JSON.stringify(text).slice(0, 400))
  child.kill()
}
main()
