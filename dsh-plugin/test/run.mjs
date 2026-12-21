/**
 * Run all tests in this process. This avoids the Node test runner spawning one
 * child per file, which is blocked by the DSH Windows sandbox (spawn EPERM).
 */
import './config.test.mjs'
import './tool-config.test.mjs'
import './service.test.mjs'
import './plugin.test.mjs'
import './example.test.mjs'
