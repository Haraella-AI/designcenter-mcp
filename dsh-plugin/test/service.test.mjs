import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SERVER_NAME, TOOL_PREFIX } from '../src/constants.js'
import { DesigncenterError } from '../src/errors.js'
import { createDesigncenterService } from '../src/service.js'

function connectedView(overrides = {}) {
  return {
    name: SERVER_NAME,
    configured: false,
    status: { state: 'connected', toolCount: 12, connectedAt: 1 },
    ...overrides,
  }
}

test('status summarizes only this plugin server and stays stable', () => {
  const ctx = {
    mcpManager: { list: () => [{ name: 'pump', status: { state: 'closed' } }, connectedView()] },
  }
  const service = createDesigncenterService(ctx)
  assert.deepEqual(service.status(), {
    serverName: 'designcenter',
    state: 'connected',
    ready: true,
    toolCount: 12,
  })

  ctx.mcpManager.list = () => [{
    name: SERVER_NAME,
    status: { state: 'reconnecting', attempt: 2, maxAttempts: 10, nextRetryAtMs: 2, lastError: 'bridge exited' },
  }]
  assert.deepEqual(service.status(), {
    serverName: 'designcenter',
    state: 'reconnecting',
    ready: false,
    toolCount: 0,
    lastError: 'bridge exited',
  })

  ctx.mcpManager.list = () => []
  assert.deepEqual(service.status(), {
    serverName: 'designcenter',
    state: 'unregistered',
    ready: false,
    toolCount: 0,
  })
})

test('service is immutable and lists only official Designcenter tools', () => {
  const scope = { id: 'agent-1' }
  let seenScope
  const ctx = {
    tools: {
      getAll(requestedScope) {
        seenScope = requestedScope
        return [
          { name: 'pwsh', description: 'unrelated', parameters: {} },
          {
            name: `${TOOL_PREFIX}explore-model-structure`,
            description: 'Disabled failed tool.',
            parameters: { type: 'object', properties: {} },
          },
          {
            name: `${TOOL_PREFIX}dcopen-list-namespaces`,
            description: 'List namespaces.',
            parameters: { type: 'object', properties: {} },
          },
        ]
      },
    },
  }
  const service = createDesigncenterService(ctx)
  assert.equal(Object.isFrozen(service), true)
  assert.deepEqual(service.listTools(scope), [{
    name: 'dcopen-list-namespaces',
    registeredName: `${TOOL_PREFIX}dcopen-list-namespaces`,
    description: 'List namespaces.',
    parameters: { type: 'object', properties: {} },
  }])
  assert.equal(seenScope, scope)
})

test('callTool uses DSH tools.execute with the prefixed official name and execution context', async () => {
  const agent = { id: 'agent-1' }
  const controller = new AbortController()
  let captured
  const value = { content: [{ type: 'text', text: '[]' }] }
  const ctx = {
    tools: {
      async execute(input) {
        captured = input
        return {
          results: [{ callId: input.calls[0].id, result: { isError: false, value, content: [] } }],
          additionalContexts: [],
          concluded: false,
        }
      },
    },
  }
  const service = createDesigncenterService(ctx)

  const result = await service.callTool(
    'dcopen-list-namespaces',
    { filter: 'NXOpen.Features' },
    { agent, signal: controller.signal },
  )

  assert.equal(result, value)
  assert.equal(captured.calls.length, 1)
  assert.equal(captured.calls[0].type, 'tool-call')
  assert.equal(captured.calls[0].name, `${TOOL_PREFIX}dcopen-list-namespaces`)
  assert.deepEqual(JSON.parse(captured.calls[0].arguments), { filter: 'NXOpen.Features' })
  assert.equal(captured.signal, controller.signal)
  assert.equal(captured.agent, agent)
  assert.equal(captured.log, undefined)
  assert.equal(captured.toolStep, undefined)
})

test('callTool accepts an already-qualified official name and defaults omitted arguments', async () => {
  let captured
  const ctx = {
    tools: {
      async execute(input) {
        captured = input
        return {
          results: [{ callId: input.calls[0].id, result: { isError: false, value: { content: [] }, content: [] } }],
        }
      },
    },
  }
  const service = createDesigncenterService(ctx)
  await service.callTool(`${TOOL_PREFIX}dc_connection_status`)
  assert.equal(captured.calls[0].name, `${TOOL_PREFIX}dc_connection_status`)
  assert.deepEqual(JSON.parse(captured.calls[0].arguments), {})
  assert.ok(captured.signal instanceof AbortSignal)
  assert.equal(captured.agent, undefined)
})

test('callTool rejects malformed names and arguments before dispatch', async () => {
  let dispatched = false
  const service = createDesigncenterService({
    tools: { async execute() { dispatched = true } },
  })

  for (const name of ['', '   ', 42, `${TOOL_PREFIX}`, 'mcp__pump__search_book']) {
    await assert.rejects(
      service.callTool(name),
      error => error instanceof DesigncenterError && error.code === 'INVALID_ARGUMENT',
    )
  }
  await assert.rejects(service.callTool('dc_connection_status', null), { code: 'INVALID_ARGUMENT' })
  await assert.rejects(service.callTool('dc_connection_status', []), { code: 'INVALID_ARGUMENT' })

  const cyclic = {}
  cyclic.self = cyclic
  await assert.rejects(service.callTool('dc_connection_status', cyclic), { code: 'INVALID_ARGUMENT' })
  assert.equal(dispatched, false)
})

test('callTool rejects a configured-off tool before dispatching to DSH', async () => {
  let dispatched = false
  const service = createDesigncenterService({
    tools: { async execute() { dispatched = true } },
  })
  await assert.rejects(
    service.callTool('explore-model-structure', {}),
    error => error instanceof DesigncenterError
      && error.code === 'TOOL_DISABLED'
      && error.message.includes('explore-model-structure'),
  )
  await assert.rejects(service.callTool(`${TOOL_PREFIX}dcopen-run-snippet-tool`), { code: 'TOOL_DISABLED' })
  assert.equal(dispatched, false)
})

test('custom switch resolver controls both listing and invocation', async () => {
  const toolName = `${TOOL_PREFIX}explore-model-structure`
  let dispatched = false
  const service = createDesigncenterService({
    tools: {
      getAll: () => [
        { name: toolName, description: 'enabled explicitly', parameters: {} },
        { name: `${TOOL_PREFIX}dcopen-class-info`, description: 'disabled explicitly', parameters: {} },
      ],
      async execute(input) {
        dispatched = true
        return {
          results: [{ callId: input.calls[0].id, result: { isError: false, value: { content: [] }, content: [] } }],
        }
      },
    },
  }, { isToolEnabled: name => name === 'explore-model-structure' })
  assert.deepEqual(service.listTools().map(tool => tool.name), ['explore-model-structure'])
  await service.callTool('explore-model-structure')
  assert.equal(dispatched, true)
  await assert.rejects(service.callTool('dcopen-class-info'), { code: 'TOOL_DISABLED' })
})

test('upstream tool failures become structured DesigncenterError values', async () => {
  const ctx = {
    tools: {
      async execute(input) {
        return {
          results: [{
            callId: input.calls[0].id,
            result: {
              isError: true,
              error: { message: 'session is not connected', info: { name: 'McpToolError', code: 'MCP_SERVER_UNAVAILABLE' } },
              content: [{ type: 'text', text: 'session is not connected' }],
            },
          }],
        }
      },
    },
  }
  const service = createDesigncenterService(ctx)
  await assert.rejects(
    service.callTool('dc_connection_status'),
    error => error instanceof DesigncenterError
      && error.code === 'UPSTREAM_ERROR'
      && error.message === 'session is not connected'
      && error.cause?.info?.code === 'MCP_SERVER_UNAVAILABLE',
  )
})

test('a missing tool outcome is reported as an invalid result', async () => {
  const service = createDesigncenterService({
    tools: { async execute() { return { results: [] } } },
  })
  await assert.rejects(service.callTool('dc_connection_status'), { code: 'INVALID_RESULT' })
})
