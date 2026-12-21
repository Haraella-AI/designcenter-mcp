/**
 * Pure config normalization. No DSH imports: the registration contract can be
 * unit-tested with a plain Node runtime.
 */
import { SERVER_NAME } from './constants.js'

const DEFAULT_DC_ROOT = 'C:\\Program Files\\Siemens\\Designcenter2612\\UGII'
const DEFAULT_BRIDGE_DIR = `${DEFAULT_DC_ROOT}\\dcmcpserver`

/** Values moved from the legacy desktop profile row. */
export const DEFAULTS = Object.freeze({
  command: `${DEFAULT_BRIDGE_DIR}\\DcMcpServer.exe`,
  args: Object.freeze(['--server', SERVER_NAME]),
  cwd: DEFAULT_BRIDGE_DIR,
  startupTimeoutMs: 30000,
  toolCallTimeoutMs: 120000,
})

export const LIMITS = Object.freeze({
  startupTimeoutMs: Object.freeze({ min: 1000, max: 600000 }),
  toolCallTimeoutMs: Object.freeze({ min: 1000, max: 3600000 }),
})

function read(value, fallback) {
  if (value && typeof value.get === 'function') {
    const current = value.get()
    return current === undefined ? fallback : current
  }
  return value === undefined ? fallback : value
}

function text(value, fallback) {
  const normalized = String(value ?? '').trim()
  return normalized || fallback
}

function boundedInt(value, fallback, limits) {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return fallback
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(limits.max, Math.max(limits.min, Math.trunc(number)))
}

function stringArray(value, fallback) {
  if (!Array.isArray(value)) return [...fallback]
  const normalized = value.map(item => String(item))
  return normalized.length > 0 ? normalized : [...fallback]
}

/**
 * Resolve plugin config (plain values or volatile references) into stable values.
 *
 * @param {Record<string, unknown>} [input]
 * @returns {{command: string, args: string[], cwd: string, startupTimeoutMs: number, toolCallTimeoutMs: number}}
 */
export function normalizeConfig(input = {}) {
  const source = input && typeof input === 'object' ? input : {}
  return {
    command: text(read(source.command, undefined), DEFAULTS.command),
    args: stringArray(read(source.args, undefined), DEFAULTS.args),
    cwd: text(read(source.cwd, undefined), DEFAULTS.cwd),
    startupTimeoutMs: boundedInt(
      read(source.startupTimeoutMs, undefined),
      DEFAULTS.startupTimeoutMs,
      LIMITS.startupTimeoutMs,
    ),
    toolCallTimeoutMs: boundedInt(
      read(source.toolCallTimeoutMs, undefined),
      DEFAULTS.toolCallTimeoutMs,
      LIMITS.toolCallTimeoutMs,
    ),
  }
}

/**
 * Build the entry passed to ctx.mcpManager.register('designcenter', entry).
 * The server name is owned by the plugin and is deliberately not configurable.
 *
 * @param {Record<string, unknown>} [input]
 */
export function buildRegistration(input = {}) {
  const config = normalizeConfig(input)
  return {
    transport: 'stdio',
    command: config.command,
    args: config.args,
    cwd: config.cwd,
    startupTimeoutMs: config.startupTimeoutMs,
    toolCallTimeoutMs: config.toolCallTimeoutMs,
  }
}
