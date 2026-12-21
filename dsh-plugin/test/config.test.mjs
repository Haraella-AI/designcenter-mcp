import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DEFAULTS,
  LIMITS,
  buildRegistration,
  normalizeConfig,
} from '../src/config.js'
import { API_VERSION, SERVER_NAME, TOOL_PREFIX } from '../src/constants.js'

test('identity and namespace are pinned', () => {
  assert.equal(SERVER_NAME, 'designcenter')
  assert.equal(TOOL_PREFIX, 'mcp__designcenter__')
  assert.equal(API_VERSION, 1)
})

test('defaults reproduce the legacy profile registration', () => {
  assert.deepEqual(buildRegistration(), {
    transport: 'stdio',
    command: 'C:\\Program Files\\Siemens\\Designcenter2612\\UGII\\dcmcpserver\\DcMcpServer.exe',
    args: ['--server', 'designcenter'],
    cwd: 'C:\\Program Files\\Siemens\\Designcenter2612\\UGII\\dcmcpserver',
    startupTimeoutMs: 30000,
    toolCallTimeoutMs: 120000,
  })
})

test('normalization accepts plain and volatile values and trims text', () => {
  const values = normalizeConfig({
    command: { get: () => '  C:/DC/DcMcpServer.exe  ' },
    args: { get: () => ['--server', 'designcenter', '--verbose'] },
    cwd: { get: () => ' C:/DC ' },
    startupTimeoutMs: { get: () => '45000' },
    toolCallTimeoutMs: { get: () => 180000 },
  })
  assert.deepEqual(values, {
    command: 'C:/DC/DcMcpServer.exe',
    args: ['--server', 'designcenter', '--verbose'],
    cwd: 'C:/DC',
    startupTimeoutMs: 45000,
    toolCallTimeoutMs: 180000,
  })
})

test('timeouts clamp to supported ranges and invalid values use defaults', () => {
  const low = normalizeConfig({ startupTimeoutMs: 1, toolCallTimeoutMs: -1 })
  assert.equal(low.startupTimeoutMs, LIMITS.startupTimeoutMs.min)
  assert.equal(low.toolCallTimeoutMs, LIMITS.toolCallTimeoutMs.min)

  const high = normalizeConfig({ startupTimeoutMs: 9e9, toolCallTimeoutMs: 9e9 })
  assert.equal(high.startupTimeoutMs, LIMITS.startupTimeoutMs.max)
  assert.equal(high.toolCallTimeoutMs, LIMITS.toolCallTimeoutMs.max)

  const invalid = normalizeConfig({ startupTimeoutMs: 'n/a', toolCallTimeoutMs: '' })
  assert.equal(invalid.startupTimeoutMs, DEFAULTS.startupTimeoutMs)
  assert.equal(invalid.toolCallTimeoutMs, DEFAULTS.toolCallTimeoutMs)
})

test('blank text and empty args fall back to the current bridge configuration', () => {
  const values = normalizeConfig({ command: ' ', cwd: null, args: [] })
  assert.equal(values.command, DEFAULTS.command)
  assert.equal(values.cwd, DEFAULTS.cwd)
  assert.deepEqual(values.args, [...DEFAULTS.args])
  assert.notEqual(values.args, DEFAULTS.args)
})

test('args normalization creates a fresh array', () => {
  const input = { args: ['--server', 'designcenter'] }
  const first = normalizeConfig(input)
  first.args.push('--changed')
  const second = normalizeConfig(input)
  assert.deepEqual(second.args, ['--server', 'designcenter'])
})
