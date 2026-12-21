import { TOOL_PREFIX } from '../src/constants.js'

export function makeAgent(id) {
  const restrictions = []
  return {
    restrictions,
    agent: {
      id,
      ctx: {
        tools: {
          restrict(filter) {
            const record = { filter, disposed: false }
            restrictions.push(record)
            return () => { record.disposed = true }
          },
        },
      },
    },
  }
}

export function makeHost(options = {}) {
  const registrations = []
  const provided = []
  const guards = []
  const listeners = new Map()
  const cleanups = []
  const agentRecords = [...(options.agents || [])]
  const officialTools = options.officialTools || []
  const ctx = {
    mcpManager: {
      register(serverName, entry) {
        registrations.push({ serverName, entry })
        return () => {}
      },
    },
    agents: { list: () => agentRecords.map(record => record.agent) },
    tools: {
      getAll: () => officialTools,
      guard(guard) {
        guards.push(guard)
        return () => {}
      },
    },
    provide(serviceName, value) {
      provided.push({ serviceName, value })
    },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(listener)
      return () => {}
    },
    effect(setup) {
      const cleanup = setup()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return () => {
        if (typeof cleanup === 'function') cleanup()
      }
    },
  }
  return {
    ctx,
    registrations,
    provided,
    guards,
    listeners,
    cleanups,
    agentRecords,
    emit(event, payload) {
      for (const listener of listeners.get(event) || []) listener(payload)
    },
    cleanup() {
      for (const cleanup of cleanups.splice(0)) cleanup()
    },
  }
}

export function fullToolNames(rawNames) {
  return rawNames.map(name => `${TOOL_PREFIX}${name}`)
}
