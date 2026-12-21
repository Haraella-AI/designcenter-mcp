/**
 * Public developer API. It is deliberately a thin facade over the official
 * tools already registered by DSH: no second MCP client or upstream URL is
 * owned here.
 */
import { randomUUID } from 'node:crypto'
import { API_VERSION, SERVER_NAME, TOOL_PREFIX } from './constants.js'
import { DesigncenterError } from './errors.js'
import { DEFAULT_TOOL_SWITCHES, isToolEnabled as isEnabledByDefault } from './tool-config.js'

function summarizeStatus(view) {
  if (!view) {
    return { serverName: SERVER_NAME, state: 'unregistered', ready: false, toolCount: 0 }
  }

  const status = view.status
  const summary = {
    serverName: SERVER_NAME,
    state: status.state,
    ready: status.state === 'connected',
    toolCount: status.state === 'connected' ? status.toolCount : 0,
  }

  const lastError = typeof status.lastError === 'string'
    ? status.lastError
    : status.state === 'failed' && status.reason === 'cleanup'
      ? status.result?.cleanupError
      : undefined
  if (lastError) summary.lastError = lastError
  return summary
}

function registeredName(name) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new DesigncenterError('Tool name must be a non-empty string.', 'INVALID_ARGUMENT')
  }

  const trimmed = name.trim()
  if (trimmed.startsWith('mcp__') && !trimmed.startsWith(TOOL_PREFIX)) {
    throw new DesigncenterError(`Only tools in the ${TOOL_PREFIX}* namespace are callable.`, 'INVALID_ARGUMENT')
  }

  const fullName = trimmed.startsWith(TOOL_PREFIX) ? trimmed : `${TOOL_PREFIX}${trimmed}`
  if (fullName === TOOL_PREFIX) {
    throw new DesigncenterError('Tool name must name one official MCP tool.', 'INVALID_ARGUMENT')
  }
  return fullName
}

/**
 * Create the immutable object exposed as ctx.designcenter.
 *
 * @param {object} ctx Host context carrying mcpManager and tools services.
 * @param {{ isToolEnabled?: (rawName: string) => boolean }} [options]
 */
export function createDesigncenterService(ctx, options = {}) {
  const enabled = typeof options.isToolEnabled === 'function'
    ? options.isToolEnabled
    : rawName => isEnabledByDefault(rawName, DEFAULT_TOOL_SWITCHES)

  return Object.freeze({
    apiVersion: API_VERSION,

    /**
     * Return a small, stable view of this plugin's MCP server state.
     * The full mcpManager status stays owned by DSH.
     */
    status() {
      const view = ctx.mcpManager.list().find(item => item.name === SERVER_NAME)
      return summarizeStatus(view)
    },

    /**
     * List enabled official tools currently visible in the DSH tool registry.
     *
     * @param {object} [scope] Optional DSH viewing scope, normally an Agent.
     */
    listTools(scope) {
      return ctx.tools.getAll(scope)
        .filter(tool => tool.name.startsWith(TOOL_PREFIX))
        .filter(tool => enabled(tool.name.slice(TOOL_PREFIX.length)))
        .map(tool => ({
          name: tool.name.slice(TOOL_PREFIX.length),
          registeredName: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        }))
    },

    /**
     * Invoke one official tool through DSH's public tool execution pipeline.
     * Passing the calling tool's agent and signal keeps scoped policy,
     * approvals and cancellation on the execution path.
     *
     * @param {string} name Official raw name or its mcp__designcenter__ name.
     * @param {Record<string, unknown>} [args]
     * @param {{ agent?: object, signal?: AbortSignal }} [options]
     */
    async callTool(name, args = {}, options = {}) {
      const fullName = registeredName(name)
      const rawName = fullName.slice(TOOL_PREFIX.length)
      if (!enabled(rawName)) {
        throw new DesigncenterError(
          `Designcenter tool "${rawName}" is disabled by the plugin configuration.`,
          'TOOL_DISABLED',
        )
      }
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        throw new DesigncenterError('Tool arguments must be a JSON object.', 'INVALID_ARGUMENT')
      }

      let serialized
      try {
        serialized = JSON.stringify(args)
      } catch (error) {
        throw new DesigncenterError('Tool arguments must be JSON-serializable.', 'INVALID_ARGUMENT', { cause: error })
      }

      const callId = `designcenter_${randomUUID()}`
      const input = {
        calls: [{ type: 'tool-call', id: callId, name: fullName, arguments: serialized }],
        signal: options.signal ?? new AbortController().signal,
      }
      if (options.agent !== undefined) input.agent = options.agent

      const batch = await ctx.tools.execute(input)
      const outcome = batch?.results?.find(item => item.callId === callId)?.result
      if (!outcome) {
        throw new DesigncenterError(`DSH returned no result for tool "${fullName}".`, 'INVALID_RESULT')
      }
      if (outcome.isError) {
        throw new DesigncenterError(
          outcome.error?.message || `Official tool "${fullName}" failed.`,
          'UPSTREAM_ERROR',
          { cause: outcome.error },
        )
      }
      return outcome.value
    },
  })
}
