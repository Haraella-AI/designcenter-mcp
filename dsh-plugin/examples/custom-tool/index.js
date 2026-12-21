/**
 * Example native tool built entirely on the public ctx.designcenter service.
 *
 * It imports no core-plugin internals, MCP SDK, or Designcenter executable.
 * The official MCP tool remains the source of truth for arguments and results.
 */
export const name = 'designcenter-example-tools'

export const inject = ['designcenter', 'tools']

function renderCanonicalResult(_args, value) {
  const blocks = Array.isArray(value?.content)
    ? value.content
        .filter(block => block?.type === 'text' && typeof block.text === 'string')
        .map(block => ({ type: 'text', text: block.text }))
    : []
  return blocks.length > 0 ? blocks : [{ type: 'text', text: JSON.stringify(value) }]
}

export function apply(ctx) {
  // This is intentionally a manual ToolDefinition: an external plugin needs no
  // build step or private DSH import. DSH owns registration until this plugin unloads.
  ctx.tools.register({
    name: 'designcenter_list_namespaces',
    description: 'List NXOpen namespaces through the official MCP tool. Read-only.',
    parameters: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'Optional filter forwarded to the official tool. The official tool may ignore it and return the full list.',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          content: { type: 'array', items: {} },
          structuredContent: {},
        },
        required: ['content'],
        additionalProperties: false,
      },
      render: renderCanonicalResult,
    },
    async execute(args, exec) {
      return ctx.designcenter.callTool('dcopen-list-namespaces', args ?? {}, {
        agent: exec.agent,
        signal: exec.signal,
      })
    },
  })
}
