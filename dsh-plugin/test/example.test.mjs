import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { apply, inject, name } from '../examples/custom-tool/index.js'

test('example is a separate bundle that consumes only the public service', () => {
  const pkg = JSON.parse(readFileSync(new URL('../examples/custom-tool/package.json', import.meta.url), 'utf8'))
  const patch = readFileSync(new URL('../examples/custom-tool/cordis.patch.yml', import.meta.url), 'utf8')
  assert.equal(pkg.name, '@local/designcenter-example-tools')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(inject.includes('designcenter'), true)
  assert.equal(inject.includes('mcpManager'), false)
  assert.match(patch, /name:\s*'@local\/designcenter-example-tools'/)
  assert.doesNotMatch(patch, /dsh-mcp-manager\/server|designcenter-mcp'/)
})

test('example forwards arguments and execution context to ctx.designcenter', async () => {
  let tool
  let captured
  const response = { content: [{ type: 'text', text: '[]' }] }
  const ctx = {
    tools: {
      register(definition) {
        tool = definition
      },
    },
    designcenter: {
      async callTool(rawName, args, options) {
        captured = { rawName, args, options }
        return response
      },
    },
  }
  apply(ctx)

  assert.equal(name, 'designcenter-example-tools')
  assert.equal(tool.name, 'designcenter_list_namespaces')
  assert.equal(tool.parameters.additionalProperties, false)
  const controller = new AbortController()
  const exec = { agent: { id: 'agent-1' }, signal: controller.signal }
  const args = { filter: 'NXOpen.Features' }
  assert.equal(await tool.execute(args, exec), response)
  assert.deepEqual(captured, {
    rawName: 'dcopen-list-namespaces',
    args,
    options: { agent: exec.agent, signal: controller.signal },
  })

  const blocks = tool.output.render(args, response)
  assert.deepEqual(blocks, [{ type: 'text', text: '[]' }])
})

test('example renderer falls back to JSON for non-text canonical results', () => {
  let tool
  apply({
    tools: { register(definition) { tool = definition } },
    designcenter: {},
  })
  const value = { content: [{ type: 'image', data: 'abc' }] }
  assert.deepEqual(tool.output.render({}, value), [{ type: 'text', text: JSON.stringify(value) }])
})
