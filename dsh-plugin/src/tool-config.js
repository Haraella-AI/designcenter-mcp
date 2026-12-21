/**
 * Per-tool exposure policy.
 *
 * The catalog is the explicit allowlist: a tool known here is enabled only
 * when its switch is true; an unknown future upstream tool stays disabled
 * until this catalog (or an explicit boolean override) enables it.
 */
export const TOOL_CATALOG = Object.freeze([
  Object.freeze({ name: 'dc_connection_status', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-class-info', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-keyword-search-tool', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-list-classes', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-list-namespaces', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-member-info', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-pattern-lookup-tool', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-semantic-search-tool', defaultEnabled: true }),
  Object.freeze({ name: 'dcopen-execute-tool', defaultEnabled: true }),
  // Failed or unreliable upstream tools stay hidden until explicitly enabled.
  Object.freeze({ name: 'explore-model-structure', defaultEnabled: false }),
  Object.freeze({ name: 'read-model-data', defaultEnabled: false }),
  Object.freeze({ name: 'dcopen-run-snippet-tool', defaultEnabled: false }),
  Object.freeze({ name: 'dcopen-run-journal-tool', defaultEnabled: false }),
])

export const DEFAULT_TOOL_SWITCHES = Object.freeze(
  Object.fromEntries(TOOL_CATALOG.map(tool => [tool.name, tool.defaultEnabled])),
)

function read(value) {
  if (value && typeof value.get === 'function') return value.get()
  return value
}

/**
 * Merge config switches over defaults. Known tools retain their declared
 * default when omitted; unknown boolean switches are preserved for forward
 * compatibility. Unknown tools without a switch are treated as disabled.
 *
 * @param {unknown} value Plain map, Config volatile reference, or undefined.
 */
export function normalizeToolSwitches(value) {
  const source = read(value)
  const switches = { ...DEFAULT_TOOL_SWITCHES }
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    for (const [name, raw] of Object.entries(source)) {
      const enabled = read(raw)
      if (typeof enabled === 'boolean') switches[name] = enabled
    }
  }
  return switches
}

/**
 * @param {string} rawName Official MCP tool name without the mcp__designcenter__ prefix.
 * @param {Record<string, boolean>} [switches] Normalized switches.
 */
export function isToolEnabled(rawName, switches = DEFAULT_TOOL_SWITCHES) {
  return switches[rawName] === true
}

/** Registered DSH names that must be hidden for a disabled catalog entry. */
export function disabledCatalogNames(switches) {
  const prefix = 'mcp__designcenter__'
  return TOOL_CATALOG
    .filter(tool => !isToolEnabled(tool.name, switches))
    .map(tool => `${prefix}${tool.name}`)
}
