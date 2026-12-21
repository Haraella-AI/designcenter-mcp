import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DEFAULT_TOOL_SWITCHES,
  TOOL_CATALOG,
  disabledCatalogNames,
  isToolEnabled,
  normalizeToolSwitches,
} from '../src/tool-config.js'

const FAILED = [
  'explore-model-structure',
  'read-model-data',
  'dcopen-run-snippet-tool',
  'dcopen-run-journal-tool',
]

test('catalog covers all 13 exposed tools and disables exactly the four failed ones', () => {
  assert.equal(TOOL_CATALOG.length, 13)
  assert.equal(new Set(TOOL_CATALOG.map(tool => tool.name)).size, 13)
  assert.deepEqual(
    Object.entries(DEFAULT_TOOL_SWITCHES).filter(([, enabled]) => !enabled).map(([name]) => name).sort(),
    [...FAILED].sort(),
  )
  for (const name of FAILED) assert.equal(DEFAULT_TOOL_SWITCHES[name], false)
  for (const name of ['dc_connection_status', 'dcopen-execute-tool', 'dcopen-semantic-search-tool']) {
    assert.equal(DEFAULT_TOOL_SWITCHES[name], true)
  }
})

test('overrides merge over defaults, accept volatile references, and preserve unknown booleans', () => {
  const switches = normalizeToolSwitches({
    get: () => ({
      'explore-model-structure': true,
      'dcopen-list-classes': false,
      'future-tool': true,
      'dcopen-class-info': 'not-a-boolean',
    }),
  })
  assert.equal(switches['explore-model-structure'], true)
  assert.equal(switches['dcopen-list-classes'], false)
  assert.equal(switches['future-tool'], true)
  assert.equal(switches['dcopen-class-info'], true)
  assert.equal(switches['read-model-data'], false)
})

test('unknown tools fail closed unless explicitly enabled', () => {
  assert.equal(isToolEnabled('future-tool', DEFAULT_TOOL_SWITCHES), false)
  assert.equal(isToolEnabled('future-tool', normalizeToolSwitches({ 'future-tool': true })), true)
  assert.equal(isToolEnabled('future-tool', normalizeToolSwitches({ 'future-tool': false })), false)
  assert.equal(isToolEnabled('dcopen-class-info', {}), false)
})

test('disabled catalog names are full DSH registered names', () => {
  assert.deepEqual(disabledCatalogNames(DEFAULT_TOOL_SWITCHES).sort(), FAILED.map(name => `mcp__designcenter__${name}`).sort())
  assert.deepEqual(
    disabledCatalogNames(normalizeToolSwitches({ 'explore-model-structure': true, 'dcopen-class-info': false })).sort(),
    [
      'mcp__designcenter__dcopen-class-info',
      'mcp__designcenter__dcopen-run-journal-tool',
      'mcp__designcenter__dcopen-run-snippet-tool',
      'mcp__designcenter__read-model-data',
    ],
  )
})

test('invalid switch containers fall back to safe defaults', () => {
  for (const value of [undefined, null, [], 'bad', 42]) {
    assert.deepEqual(normalizeToolSwitches(value), DEFAULT_TOOL_SWITCHES)
  }
})
