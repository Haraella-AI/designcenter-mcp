/**
 * Developer-facing contract exported by @local/designcenter-mcp.
 *
 * Tool plugins normally consume this through ctx.designcenter after declaring
 * `inject: ['designcenter']`; importing the package is only needed for types.
 */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue }

export type DesigncenterServerState =
  | 'unregistered'
  | 'disabled'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'waiting-credentials'
  | 'waiting-authorization'
  | 'closed'
  | 'failed'

export interface DesigncenterStatus {
  readonly serverName: 'designcenter'
  readonly state: DesigncenterServerState
  readonly ready: boolean
  /** Live tool count while connected; zero in other states. */
  readonly toolCount: number
  readonly lastError?: string
}

export interface DesigncenterToolInfo {
  /** Upstream raw name, for example dcopen-list-namespaces. */
  readonly name: string
  /** Exact DSH-registered name, for example mcp__designcenter__dcopen-list-namespaces. */
  readonly registeredName: string
  readonly description: string
  readonly parameters: Record<string, unknown>
}

export interface DesigncenterCallOptions {
  /** The calling tool's execution agent. Pass exec.agent when available. */
  readonly agent?: object
  /** The calling tool's cancellation signal. Pass exec.signal. */
  readonly signal?: AbortSignal
}

/** Canonical MCP tool value returned by the DSH MCP adapter. */
export interface DesigncenterToolResult {
  readonly content: readonly JsonValue[]
  readonly structuredContent?: JsonValue
  readonly [key: string]: unknown
}

export type DesigncenterErrorCode =
  | 'INVALID_ARGUMENT'
  | 'INVALID_RESULT'
  | 'TOOL_DISABLED'
  | 'UPSTREAM_ERROR'

export declare class DesigncenterError extends Error {
  readonly code: DesigncenterErrorCode
  constructor(message: string, code: DesigncenterErrorCode, options?: { cause?: unknown })
}

export interface DesigncenterService {
  readonly apiVersion: 1
  status(): DesigncenterStatus
  /** Only tools enabled by the plugin's per-tool configuration. */
  listTools(scope?: object): readonly DesigncenterToolInfo[]
  /** Calls an enabled official tool; disabled tools reject with TOOL_DISABLED. */
  callTool(
    name: string,
    args?: Record<string, unknown>,
    options?: DesigncenterCallOptions,
  ): Promise<DesigncenterToolResult>
}

export declare const API_VERSION: 1

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Available when the designcenter-mcp core plugin is active. */
    designcenter: DesigncenterService
  }
}
