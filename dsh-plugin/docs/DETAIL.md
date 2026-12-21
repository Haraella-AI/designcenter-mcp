# Designcenter MCP

这个插件把当前由 Desktop profile 直接声明的官方 Designcenter MCP 连接迁入一个
DSH Host bundle。连接仍由 DSH 的 MCP 管理器负责，官方工具名保持
`mcp__designcenter__*`，模型看到的参数与执行语义不变。

## 当前状态

本机 `desktop` profile 已安装并启用本插件；原 `mcp-server-designcenter` 行已删除。
迁移后官方工具真实只读调用成功，独立示例也已通过 `ctx.designcenter.callTool()`
完成调用后卸载。不要再同时启用旧的 `mcp-server-designcenter` 行，它会与插件
争用同一个 `designcenter` 服务器名。

## 插件提供什么

- 固定使用 `serverName: designcenter`，以 stdio 登记官方 `DcMcpServer.exe`。
- 默认值来自当前运行配置：参数 `--server designcenter`、启动超时 30000 ms、
  单次工具调用超时 120000 ms。命令、工作目录、参数和超时可在插件行配置中覆盖。
- 提供 `ctx.designcenter`，供其他 DSH 工具插件调用：
  - `status()`：连接状态、是否可用及工具数量；
  - `listTools()`：列出当前可见的官方工具及其输入结构；
  - `callTool()`：通过 DSH 的公开工具执行管道调用官方工具。
- 插件配置页为 13 个官方工具各提供一个独立开关，保存后即时生效。当前默认停用
  `explore-model-structure`、`read-model-data`、`dcopen-run-snippet-tool` 和
  `dcopen-run-journal-tool`；其余 9 个启用。未列入目录的未来工具默认关闭。
- 不自行创建第二条 MCP 连接，不复制官方工具实现，也不直接执行
  `DcMcpServer.exe`。

## 工具开关的约束

停用工具不会出现在模型的工具声明中，过期调用会被执行 guard 拒绝，
`ctx.designcenter.listTools()` 会过滤它，`callTool()` 对它的调用会抛出
`TOOL_DISABLED`。开关按需作用于已存在的 Agent，并自动覆盖新创建的 Agent。
重新启用上游故障工具代表接受其当前行为风险，例如假成功或不返回输出。

## 开发自研工具

独立工具插件声明 `inject: ['designcenter', 'tools']`，使用 DSH 原生方式注册工具，
并把调用工具时的 `exec.agent` 和 `exec.signal` 传给 `ctx.designcenter.callTool()`。
完整示例见仓库的 `examples/custom-tool`。

公共接口只接受 `mcp__designcenter__*` 命名空间中的工具。调用会经过 DSH 的工具
策略与审批路径，封装层不绕过官方确认，也不提供任意代码执行捷径。

## 迁移验收

已完成的验收：官方工具恢复为 `mcp__designcenter__*`、连接状态正常、真实查询成功；
自研示例工具能够经公共服务完成任务；用户 profile 的 `cordis.patch.yml` 不再包含
Designcenter MCP 插入项；`dcopen-execute-tool` 已成功在 `model4` 中创建并回读
一个测试圆柱（未保存）。尚未验证通用写入、审批交互与取消传播。

注意：官方 `dcopen-list-namespaces` 当前会忽略 `filter` 并返回完整列表。自研工具
需要自行限制输出，不能把这个示例当成有界查询工具。

## 上游实测注意事项

- 首次语义检索会触发 NXOpen API embedding 建库，本次实测需数分钟，完成前其它
  官方工具可能超时。应等待 Designcenter 底部进度完成，而不是重启应用。
- 建库完成后 `dcopen-semantic-search-tool` 正常；`explore-model-structure` 仍报
  “Copilot 处于意外状态”，因此依赖它的 `read-model-data` 未验证。
- `dcopen-run-snippet-tool` 与 `dcopen-run-journal-tool` 返回 `SUCCESS / Exit Code: 0`
  且不显示输出，连刻意抛出异常的沙箱测试也是如此，不能视为可靠的执行成功证明。
