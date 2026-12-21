/** Error thrown by the public Designcenter service when a call cannot complete. */
export class DesigncenterError extends Error {
  /**
   * @param {string} message
   * @param {'INVALID_ARGUMENT' | 'INVALID_RESULT' | 'UPSTREAM_ERROR'} code
   * @param {{ cause?: unknown }} [options]
   */
  constructor(message, code, options) {
    super(message, options)
    this.name = 'DesigncenterError'
    this.code = code
  }
}
