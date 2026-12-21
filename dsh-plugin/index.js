/**
 * Designcenter MCP core plugin — Host entry.
 *
 * The DSH MCP manager owns the stdio connection and publishes the official
 * tools unchanged as mcp__designcenter__*. This plugin wraps that connection
 * in a plugin row and publishes ctx.designcenter for native tool authors.
 */
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { DEFAULTS, LIMITS, buildRegistration } from './src/config.js'
import { PLUGIN_NAME, SERVER_NAME, TOOL_PREFIX } from './src/constants.js'
import { createDesigncenterService } from './src/service.js'
import {
  DEFAULT_TOOL_SWITCHES,
  disabledCatalogNames,
  isToolEnabled,
  normalizeToolSwitches,
} from './src/tool-config.js'

export { API_VERSION } from './src/constants.js'
export { DesigncenterError } from './src/errors.js'

export const name = PLUGIN_NAME

/** The manager owns the connection; tools and agents own the per-agent exposure policy. */
export const inject = ['mcpManager', 'tools', 'agents']

/** Candidate CLI package directories used to load the Loader's schemastery instance. */
function installCandidates() {
  const out = []
  const fromEnv = String(process.env.DSH_INSTALL_DIR || '').trim()
  if (fromEnv) out.push(fromEnv)
  const resources = String(process.resourcesPath || '').trim()
  if (resources) out.push(join(resources, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
  const exe = String(process.execPath || '').trim()
  if (exe) out.push(join(dirname(exe), 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh'))
  const seen = new Set()
  return out.filter((dir) => {
    const key = dir.toLowerCase()
    if (seen.has(key) || !existsSync(join(dir, 'package.json'))) return false
    seen.add(key)
    return true
  })
}

async function loadSchema() {
  const candidates = installCandidates()
  for (const dir of candidates) {
    try {
      const cjs = createRequire(join(dir, 'package.json')).resolve('@deepseek-ai/schemastery')
      const esm = cjs.replace(/([\\/])index\.cjs$/, '$1index.mjs')
      if (esm === cjs) continue
      const mod = await import(pathToFileURL(esm).href)
      return mod.default ?? mod
    } catch {
      // Try the next installation anchor.
    }
  }
  return null
}

const z = await loadSchema()

/**
 * Host Config schema. Connection fields require a plugin reload; the volatile
 * tools dictionary is projected into the plugin settings page and changes are
 * applied live through loader/volatile-update.
 */
export const Config = z ? z.object({
  command: z.string().default(DEFAULTS.command)
    .description('Official Designcenter MCP stdio bridge executable.'),
  args: z.array(z.string()).default([...DEFAULTS.args])
    .description('Arguments passed to the stdio bridge.'),
  cwd: z.string().default(DEFAULTS.cwd)
    .description('Working directory for the stdio bridge.'),
  startupTimeoutMs: z.number().step(1).min(LIMITS.startupTimeoutMs.min).max(LIMITS.startupTimeoutMs.max)
    .default(DEFAULTS.startupTimeoutMs)
    .description('Connection and initial tool discovery budget in milliseconds.'),
  toolCallTimeoutMs: z.number().step(1).min(LIMITS.toolCallTimeoutMs.min).max(LIMITS.toolCallTimeoutMs.max)
    .default(DEFAULTS.toolCallTimeoutMs)
    .description('Per-call timeout in milliseconds.'),
  tools: z.dict(z.boolean()).default({ ...DEFAULT_TOOL_SWITCHES }).volatile()
    .description('Per-tool switches keyed by the official MCP tool name. Failed tools default to false.'),
}) : undefined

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
  const currentSwitches = () => normalizeToolSwitches(config.tools)

  try {
    // The returned disposer belongs to this plugin's lifetime. mcpManager
    // records the registration through ctx.effect, so it is not duplicated here.
    ctx.mcpManager.register(SERVER_NAME, registration)
  } catch (error) {
    throw new Error(`designcenter-mcp: cannot register MCP server "${SERVER_NAME}"`, { cause: error })
  }

  // Disabled catalog tools must be denied even before the manager finishes its
  // asynchronous tool sync. Registered unknown upstream tools fail closed too.
  const deniedNames = () => {
    const switches = currentSwitches()
    const denied = new Set(disabledCatalogNames(switches))
    try {
      for (const tool of ctx.tools.getAll()) {
        if (!tool.name.startsWith(TOOL_PREFIX)) continue
        const rawName = tool.name.slice(TOOL_PREFIX.length)
        if (!isToolEnabled(rawName, switches)) denied.add(tool.name)
      }
    } catch {
      // Catalog-only denies still cover all known tools during startup.
    }
    return [...denied].sort()
  }

  // Model exposure is per-agent: restrictions hide disabled official tools
  // from each Agent's tool schema. Keep each restriction keyed so volatile
  // switch changes and plugin disposal remove exactly what this plugin added.
  const restrictions = new Map()
  let syncing = false
  const syncAll = () => {
    if (syncing) return
    syncing = true
    try {
      const liveAgents = ctx.agents.list()
      const liveIds = new Set(liveAgents.map(agent => agent.id))
      for (const [id, record] of [...restrictions]) {
        if (liveIds.has(id) && liveAgents.includes(record.agent)) continue
        try {
          record.dispose()
        } catch {
          // The agent context normally already disposed this restriction.
        }
        restrictions.delete(id)
      }

      const deny = deniedNames()
      const key = deny.join('\n')
      for (const agent of liveAgents) {
        const existing = restrictions.get(agent.id)
        if (existing && existing.agent === agent && existing.key === key) continue
        if (existing) {
          try {
            existing.dispose()
          } catch {
            // Disposing stale restrictions is best-effort before re-applying.
          }
          restrictions.delete(agent.id)
        }
        if (deny.length === 0) continue
        try {
          const dispose = agent.ctx.tools.restrict({ deny })
          restrictions.set(agent.id, { agent, key, dispose })
        } catch (error) {
          console.error('[designcenter-mcp] failed to apply tool switches for an agent', error)
        }
      }
    } finally {
      syncing = false
    }
  }

  ctx.on('agent/created', () => {
    // Synchronous listener: register the restriction before the agent's first step.
    syncAll()
  })
  ctx.on('tools/change', syncAll)
  ctx.on('loader/volatile-update', syncAll)

  // Monotonic execution guard is the second line of defence for stale steps
  // and agentless programmatic calls. Enabled tools are unaffected.
  ctx.tools.guard((execution) => {
    if (typeof execution.name !== 'string' || !execution.name.startsWith(TOOL_PREFIX)) return undefined
    const rawName = execution.name.slice(TOOL_PREFIX.length)
    if (isToolEnabled(rawName, currentSwitches())) return undefined
    return `Designcenter tool "${rawName}" is disabled by the plugin configuration.`
  })

  // ctx.provide registers a Cordis service owned by the current plugin fiber.
  // Consumers declare inject: ['designcenter'] and receive this object as ctx.designcenter.
  ctx.provide('designcenter', createDesigncenterService(ctx, {
    isToolEnabled: rawName => isToolEnabled(rawName, currentSwitches()),
  }))

  syncAll()

  ctx.effect(() => () => {
    for (const record of restrictions.values()) {
      try {
        record.dispose()
      } catch {
        // Cleanup is idempotent with agent-context disposal.
      }
    }
    restrictions.clear()
  })
}
