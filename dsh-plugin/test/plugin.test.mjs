import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

import { Config, apply, inject, name } from '../index.js'
import { DEFAULTS } from '../src/config.js'
import { TOOL_PREFIX } from '../src/constants.js'
import { DEFAULT_TOOL_SWITCHES } from '../src/tool-config.js'
import { fullToolNames, makeAgent, makeHost } from './_helpers.mjs'

const root = new URL('../', import.meta.url)
const FAILED = [
  'explore-model-structure',
  'read-model-data',
  'dcopen-run-snippet-tool',
  'dcopen-run-journal-tool',
]

function read(relative) {
  return readFileSync(new URL(relative, root), 'utf8')
}

function officialTools(rawNames) {
  return rawNames.map(toolName => ({
    name: `${TOOL_PREFIX}${toolName}`,
    description: toolName,
    parameters: {},
  }))
}

test('bundle manifest points at Host and Client entries and supported DSH range', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, '@local/designcenter-mcp')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.exports['.'].default, './index.js')
  assert.equal(pkg.exports['.'].types, './types/index.d.ts')
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.deepEqual(pkg.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-plugin-manager'])
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.4')
  for (const required of ['index.js', 'client.js', 'src', 'types', 'cordis.patch.yml', 'docs', 'examples', 'icon.svg', 'README.md']) {
    assert.ok(pkg.files.includes(required), `files must include ${required}`)
  }
})

test('bundle inserts the plugin itself, not a raw MCP server or user profile edit', () => {
  const patch = read('cordis.patch.yml')
  assert.match(patch, /id:\s*designcenter-mcp/)
  assert.match(patch, /name:\s*'@local\/designcenter-mcp'/)
  assert.doesNotMatch(patch, /name:\s*['"]@deepseek-ai\/dsh-mcp-manager\/server['"]/)
  assert.doesNotMatch(patch, /serverName:/)
})

test('metadata files and original SVG icon are present and valid', () => {
  const zh = JSON.parse(read('locale/zh.json'))
  const en = JSON.parse(read('locale/en.json'))
  assert.ok(zh.meta.title && zh.meta.description && zh.meta.detail === 'docs/DETAIL.md')
  assert.ok(en.meta.title && en.meta.description && en.meta.detail === 'docs/DETAIL.md')
  assert.ok(read('docs/DETAIL.md').length > 100)
  const icon = read('icon.svg')
  assert.match(icon, /^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.ok(statSync(new URL('icon.svg', root)).size < 256 * 1024)
})

test('Host Config schema exposes volatile per-tool booleans with failed tools off', () => {
  assert.ok(Config, 'schemastery should load from the running DSH installation')
  const resolved = Config({})
  assert.equal(resolved.startupTimeoutMs, 30000)
  assert.equal(resolved.toolCallTimeoutMs, 120000)
  assert.equal(typeof resolved.tools?.get, 'function')
  const switches = resolved.tools.get()
  for (const toolName of FAILED) assert.equal(switches[toolName], false)
  assert.equal(switches['dc_connection_status'], true)
  assert.equal(switches['dcopen-execute-tool'], true)
})

test('Host entry registers the same server and hides disabled tools from the model', async () => {
  const a = makeAgent('agent-a')
  const allRaw = [...Object.keys(DEFAULT_TOOL_SWITCHES), 'future-tool']
  const host = makeHost({ agents: [a], officialTools: officialTools(allRaw) })
  apply(host.ctx, {})

  assert.equal(name, 'designcenter-mcp')
  assert.deepEqual(inject, ['mcpManager', 'tools', 'agents'])
  assert.equal(host.registrations.length, 1)
  assert.equal(host.registrations[0].serverName, 'designcenter')
  assert.deepEqual(host.registrations[0].entry, {
    transport: 'stdio',
    command: DEFAULTS.command,
    args: ['--server', 'designcenter'],
    cwd: DEFAULTS.cwd,
    startupTimeoutMs: 30000,
    toolCallTimeoutMs: 120000,
  })

  assert.equal(a.restrictions.length, 1)
  assert.deepEqual(a.restrictions[0].filter.deny, fullToolNames([...FAILED, 'future-tool']).sort())

  const guard = host.guards[0]
  for (const rawName of [...FAILED, 'future-tool']) {
    assert.match(guard({ name: `${TOOL_PREFIX}${rawName}` }), /disabled by the plugin configuration/)
  }
  assert.equal(guard({ name: `${TOOL_PREFIX}dcopen-execute-tool` }), undefined)
  assert.equal(guard({ name: 'pwsh' }), undefined)

  const provided = host.provided.find(entry => entry.serviceName === 'designcenter')
  assert.ok(provided)
  assert.equal(provided.value.apiVersion, 1)
  const listed = provided.value.listTools().map(tool => tool.name)
  assert.equal(listed.length, 9)
  for (const rawName of FAILED) assert.equal(listed.includes(rawName), false)
  assert.equal(listed.includes('future-tool'), false)
  assert.equal(listed.includes('dcopen-execute-tool'), true)
  await assert.rejects(provided.value.callTool('explore-model-structure'), { code: 'TOOL_DISABLED' })
})

test('explicit true re-enables a failed tool and explicit false disables any other tool', () => {
  const host = makeHost({ agents: [makeAgent('agent-a')], officialTools: officialTools(Object.keys(DEFAULT_TOOL_SWITCHES)) })
  apply(host.ctx, {
    tools: {
      'explore-model-structure': true,
      'dcopen-class-info': false,
    },
  })
  const deniedRaw = host.agentRecords[0].restrictions[0].filter.deny.map(toolName => toolName.slice(TOOL_PREFIX.length))
  assert.deepEqual(deniedRaw.sort(), [
    'dcopen-class-info',
    'dcopen-run-journal-tool',
    'dcopen-run-snippet-tool',
    'read-model-data',
  ])
  const guard = host.guards[0]
  assert.equal(guard({ name: `${TOOL_PREFIX}explore-model-structure` }), undefined)
  assert.match(guard({ name: `${TOOL_PREFIX}dcopen-class-info` }), /disabled/)
  const service = host.provided.find(entry => entry.serviceName === 'designcenter').value
  const listed = service.listTools().map(tool => tool.name)
  assert.equal(listed.includes('explore-model-structure'), true)
  assert.equal(listed.includes('dcopen-class-info'), false)
})

test('volatile switch updates replace restrictions live and apply to new agents', async () => {
  let toolsState = { ...DEFAULT_TOOL_SWITCHES }
  const first = makeAgent('agent-a')
  const host = makeHost({ agents: [first], officialTools: officialTools(Object.keys(DEFAULT_TOOL_SWITCHES)) })
  apply(host.ctx, { tools: { get: () => toolsState } })

  const original = first.restrictions[0]
  assert.equal(original.disposed, false)

  toolsState = {
    ...toolsState,
    'explore-model-structure': true,
    'dcopen-class-info': false,
  }
  host.emit('loader/volatile-update')
  assert.equal(original.disposed, true)
  assert.equal(first.restrictions.length, 2)
  const live = first.restrictions[1]
  assert.deepEqual(
    live.filter.deny.map(toolName => toolName.slice(TOOL_PREFIX.length)).sort(),
    ['dcopen-class-info', 'dcopen-run-journal-tool', 'dcopen-run-snippet-tool', 'read-model-data'],
  )
  const service = host.provided.find(entry => entry.serviceName === 'designcenter').value
  assert.equal(service.listTools().some(tool => tool.name === 'explore-model-structure'), true)
  assert.equal(service.listTools().some(tool => tool.name === 'dcopen-class-info'), false)
  await assert.rejects(service.callTool('dcopen-class-info'), { code: 'TOOL_DISABLED' })

  const second = makeAgent('agent-b')
  host.agentRecords.push(second)
  host.emit('agent/created', { agent: second.agent })
  assert.equal(second.restrictions.length, 1)
  assert.deepEqual(second.restrictions[0].filter.deny, live.filter.deny)

  host.cleanup()
  assert.equal(live.disposed, true)
  assert.equal(second.restrictions[0].disposed, true)
})

test('explicit boolean override can enable an unknown future upstream tool', () => {
  const host = makeHost({
    agents: [makeAgent('agent-a')],
    officialTools: officialTools([...Object.keys(DEFAULT_TOOL_SWITCHES), 'future-tool']),
  })
  apply(host.ctx, { tools: { 'future-tool': true } })
  const deniedRaw = host.agentRecords[0].restrictions[0].filter.deny.map(toolName => toolName.slice(TOOL_PREFIX.length))
  assert.equal(deniedRaw.includes('future-tool'), false)
  const service = host.provided.find(entry => entry.serviceName === 'designcenter').value
  assert.equal(service.listTools().some(tool => tool.name === 'future-tool'), true)
})

test('Host entry passes configured connection overrides to mcpManager', () => {
  const host = makeHost()
  apply(host.ctx, {
    command: 'D:/Custom/DcMcpServer.exe',
    args: ['--server', 'designcenter', '--trace'],
    cwd: 'D:/Custom',
    startupTimeoutMs: 45000,
    toolCallTimeoutMs: 90000,
  })
  assert.deepEqual(host.registrations[0].entry, {
    transport: 'stdio',
    command: 'D:/Custom/DcMcpServer.exe',
    args: ['--server', 'designcenter', '--trace'],
    cwd: 'D:/Custom',
    startupTimeoutMs: 45000,
    toolCallTimeoutMs: 90000,
  })
})

test('registration failure is visible and does not publish a dangling service', () => {
  const host = makeHost()
  host.ctx.mcpManager.register = () => {
    throw new Error('server name already exists')
  }
  assert.throws(
    () => apply(host.ctx, {}),
    error => error.message.includes('cannot register MCP server "designcenter"')
      && error.cause?.message === 'server name already exists',
  )
  assert.equal(host.provided.length, 0)
})
