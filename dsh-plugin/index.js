/**
 * Designcenter MCP core plugin — Host entry.
 *
 * The DSH MCP manager owns the stdio connection and publishes the official
 * tools unchanged as mcp__designcenter__*. This plugin wraps that connection
 * in a plugin row and publishes ctx.designcenter for native tool authors.
 */
import { buildRegistration } from './src/config.js'
import { PLUGIN_NAME, SERVER_NAME } from './src/constants.js'
import { createDesigncenterService } from './src/service.js'

export { API_VERSION } from './src/constants.js'
export { DesigncenterError } from './src/errors.js'

export const name = PLUGIN_NAME

/** The manager owns the connection; the tool registry is the public call path. */
export const inject = ['mcpManager', 'tools']

/**
 * Register the official MCP server and expose its developer-facing service.
 *
 * Both registrations are effects of this plugin's context. Disabling or
 * uninstalling the plugin removes ctx.designcenter and asks mcpManager to
 * unmount the server and withdraw its tools.
 *
 * @param {object} ctx DSH Host plugin context.
 * @param {object} [config] Plugin row configuration.
 */
export function apply(ctx, config = {}) {
  const registration = buildRegistration(config)

  try {
    // The returned disposer belongs to this plugin's lifetime. mcpManager
    // records the registration through ctx.effect, so it is not duplicated here.
    ctx.mcpManager.register(SERVER_NAME, registration)
  } catch (error) {
    throw new Error(`designcenter-mcp: cannot register MCP server "${SERVER_NAME}"`, { cause: error })
  }

  // ctx.provide registers a Cordis service owned by the current plugin fiber.
  // Consumers declare inject: ['designcenter'] and receive this object as ctx.designcenter.
  ctx.provide('designcenter', createDesigncenterService(ctx))
}
