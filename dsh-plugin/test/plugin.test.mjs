import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

import { apply, inject, name } from '../index.js'
import { DEFAULTS } from '../src/config.js'

const root = new URL('../', import.meta.url)

function read(relative) {
  return readFileSync(new URL(relative, root), 'utf8')
}

test('bundle manifest points at a local Host entry and supported DSH range', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, '@local/designcenter-mcp')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.exports['.'].default, './index.js')
  assert.equal(pkg.exports['.'].types, './types/index.d.ts')
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.4')
  for (const required of ['index.js', 'src', 'types', 'cordis.patch.yml', 'docs', 'examples', 'icon.svg', 'README.md']) {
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

test('Host entry registers the same server name and derives its config from the legacy row', () => {
  let registration
  let provided
  const disposer = () => {}
  const ctx = {
    mcpManager: {
      register(serverName, entry) {
        registration = { serverName, entry }
        return disposer
      },
    },
    tools: {},
    provide(serviceName, value) {
      provided = { serviceName, value }
    },
  }

  apply(ctx, {})

  assert.equal(name, 'designcenter-mcp')
  assert.deepEqual(inject, ['mcpManager', 'tools'])
  assert.equal(registration.serverName, 'designcenter')
  assert.deepEqual(registration.entry, {
    transport: 'stdio',
    command: DEFAULTS.command,
    args: ['--server', 'designcenter'],
    cwd: DEFAULTS.cwd,
    startupTimeoutMs: 30000,
    toolCallTimeoutMs: 120000,
  })
  assert.equal(provided.serviceName, 'designcenter')
  assert.equal(provided.value.apiVersion, 1)
  assert.equal(typeof provided.value.status, 'function')
  assert.equal(typeof provided.value.listTools, 'function')
  assert.equal(typeof provided.value.callTool, 'function')
})

test('Host entry passes configured overrides to mcpManager', () => {
  let registration
  const ctx = {
    mcpManager: {
      register(serverName, entry) {
        registration = { serverName, entry }
      },
    },
    tools: {},
    provide() {},
  }
  apply(ctx, {
    command: 'D:/Custom/DcMcpServer.exe',
    args: ['--server', 'designcenter', '--trace'],
    cwd: 'D:/Custom',
    startupTimeoutMs: 45000,
    toolCallTimeoutMs: 90000,
  })
  assert.deepEqual(registration.entry, {
    transport: 'stdio',
    command: 'D:/Custom/DcMcpServer.exe',
    args: ['--server', 'designcenter', '--trace'],
    cwd: 'D:/Custom',
    startupTimeoutMs: 45000,
    toolCallTimeoutMs: 90000,
  })
})

test('registration failure is visible and does not publish a dangling service', () => {
  let provided = false
  const ctx = {
    mcpManager: {
      register() {
        throw new Error('server name already exists')
      },
    },
    tools: {},
    provide() {
      provided = true
    },
  }
  assert.throws(
    () => apply(ctx, {}),
    error => error.message.includes('cannot register MCP server "designcenter"')
      && error.cause?.message === 'server name already exists',
  )
  assert.equal(provided, false)
})
