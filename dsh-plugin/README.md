# Designcenter MCP — DSH 插件

`@local/designcenter-mcp` 接管原先直接写在 Desktop profile `cordis.patch.yml`
中的 Designcenter MCP 连接，并把官方能力作为可复用的开发接口暴露给后续自研工具。

> 当前已安装到本机 `desktop` profile，并由插件提供工具与 `ctx.designcenter`。
> 原 profile 中的 `mcp-server-designcenter` 配置已删除。插件执行链已用真实只读调用
> 验证；插件管理页可逐项开关官方工具，故障工具默认停用。验证范围与限制见文末。

## 结构

| 路径 | 作用 |
|---|---|
| `index.js` | Host 入口：`ctx.mcpManager.register('designcenter', ...)`，提供 `ctx.designcenter` |
| `client.js` | Client 入口：在插件配置页显示每个工具的独立开关 |
| `src/config.js` | 无 DSH 依赖的配置归一化和 stdio 登记构造函数 |
| `src/tool-config.js` | 官方工具目录、默认开关、未知工具失败关闭规则 |
| `src/service.js` | 公共服务的 `status`、`listTools`、`callTool` 实现 |
| `src/errors.js` | 公共服务错误类型 |
| `types/index.d.ts` | 给自研工具作者的类型声明与 `Context.designcenter` 扩展 |
| `examples/custom-tool/` | 不访问核心内部文件的独立示例工具插件 |
| `cordis.patch.yml` | 只插入 `@local/designcenter-mcp` 插件行，不直接声明 MCP Server |
| `test/` | 配置、服务、入口与示例的纯 Node 测试 |

## 连接如何迁移

迁移前 profile 直接插入 `mcp-server-designcenter`；该配置现已删除。本插件把同一组
配置放入 Host 代码，仍交给 DSH 的 MCP 管理器创建 stdio 子进程。默认命令为 Designcenter 2612 的
`UGII\dcmcpserver\DcMcpServer.exe`，参数为 `--server designcenter`。

```yaml
# 插件包自己的 cordis.patch.yml
- insert:
    - id: designcenter-mcp
      name: '@local/designcenter-mcp'
      config: {}
```

可在插件行覆盖的配置字段：

| 字段 | 默认值 | 范围 |
|---|---|---|
| `command` | `C:\Program Files\Siemens\Designcenter2612\UGII\dcmcpserver\DcMcpServer.exe` | 非空路径 |
| `args` | `["--server", "designcenter"]` | 非空字符串数组 |
| `cwd` | `C:\Program Files\Siemens\Designcenter2612\UGII\dcmcpserver` | 非空路径 |
| `startupTimeoutMs` | `30000` | 1000–600000 |
| `toolCallTimeoutMs` | `120000` | 1000–3600000 |
| `tools` | 9 开 / 4 关，见下表 | 每个官方工具一个布尔值 |

`serverName` 固定为 `designcenter`，不对配置开放。迁移时先移除 profile 的旧
`mcp-server-designcenter` 行，再启用本插件，避免同名登记冲突；当前已完成该切换。

## 每工具开关

插件管理页的 **Designcenter MCP → 配置** 显示 13 个独立复选框。`tools` 是
`volatile` 配置，保存后通过 `loader/volatile-update` 立即生效，不需要重连 MCP
或重启 DSH；新开关从下一轮模型请求开始体现。

| 默认启用 | 默认停用（上游失败或不可靠） |
|---|---|
| `dc_connection_status` | `explore-model-structure` |
| `dcopen-class-info` | `read-model-data` |
| `dcopen-keyword-search-tool` | `dcopen-run-snippet-tool` |
| `dcopen-list-classes` | `dcopen-run-journal-tool` |
| `dcopen-list-namespaces` | |
| `dcopen-member-info` | |
| `dcopen-pattern-lookup-tool` | |
| `dcopen-semantic-search-tool` | |
| `dcopen-execute-tool` | |

也可通过插件行配置覆盖，例如仅重新启用模型结构读取：

```yaml
- id: designcenter-mcp
  config:
    tools:
      explore-model-structure: true
```

开关同时作用于三条路径：

1. **模型工具列表**：Host 对每个现有及新建 Agent 的 `agent.ctx.tools` 添加
   `restrict({ deny: [...] })`，停用工具不会出现在下一份工具声明中。
2. **执行防护**：全局 `ctx.tools.guard` 拒绝已停用工具的过期调用或程序化调用。
3. **自研接口**：`ctx.designcenter.listTools()` 不再返回停用工具，
   `callTool()` 抛出 `DesigncenterError`，错误码为 `TOOL_DISABLED`。

未列入目录的未来官方工具默认关闭；可在 `tools` 中显式写布尔值启用。停用只影响
DSH 暴露与调用，不会阻止官方 MCP 启动或其后台初始化。

## 自研工具接口

核心插件激活后，其他插件可声明 `inject: ['designcenter']`：

```js
const result = await ctx.designcenter.callTool(
  'dcopen-list-namespaces',       // 官方原始名或 mcp__designcenter__* 全名
  { filter: 'NXOpen.Features' },
  { agent: exec.agent, signal: exec.signal }, // 来自自研工具的 execute(args, exec)
)
```

`callTool` 将调用交给 `ctx.tools.execute()`，复用已经登记的官方工具和 DSH 的
策略/审批/取消链路，而不是直接调用工具内部函数或再开 MCP 连接。真实 DSH 中的
只读调用链已经验证通过。

接口约定详见 [types/index.d.ts](types/index.d.ts) 和
[examples/custom-tool/README.md](examples/custom-tool/README.md)。

## 本地校验

此机器没有在 PATH 中提供 `node`，可直接使用运行中的 Electron Node。测试不启动
子进程，避免当前 DSH 沙箱对测试运行器 `spawn` 的限制：

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& $env:DSH_NODE_EXECUTABLE test/run.mjs
```

或在有 Node.js 的环境中运行 `npm test`。`node --test` 在本机沙箱中会因测试
运行器尝试启动子进程而报 `spawn EPERM`；这不是测试断言失败。

## 安装验证结果

- 单元测试：33 项通过，覆盖开关默认值、覆盖合并、未知工具关闭、每 Agent 限制、
  guard、公共服务拒绝和 volatile 热更新。
- `plugin_manager.install_bundle` 返回 `application: applied`；profile 以 junction
  链接到本目录，`bundle` 列表包含 `@local/designcenter-mcp`。
- 原 profile 的 `cordis.patch.yml` 已无 `mcp-server-designcenter`、
  `dsh-mcp-manager/server` 或本插件字样；连接登记由插件完成。
- 迁移后 `mcp__designcenter__dc_connection_status` 返回已连接、12 个工具；
  `mcp__designcenter__dcopen-list-namespaces` 与 `dcopen-list-classes` 的真实只读
  调用成功。
- 临时安装独立示例 bundle 后，`designcenter_list_namespaces` 被模型发现并成功调用，
  证明 `exec → ctx.designcenter.callTool → ctx.tools.execute → 官方 MCP 工具`
  链路可用。测试后已卸载示例及其残留 junction，最终只保留核心插件。
- 已通过 `dcopen-execute-tool` 在活动部件 `model4` 中创建测试圆柱
  （`圆柱(4)`，直径 40、高 60、+Z），并回读确认 1 个实体、3 个面；未保存文件。
- 运行时重载后模型工具列表只剩 9 个启用项；直接调用已关闭的
  `explore-model-structure` 被插件拒绝，启用的状态与成员查询正常。临时通过
  profile 覆盖启用 `dcopen-run-snippet-tool` 后它进入工具列表，移除覆盖后恢复
  为默认停用；最终 profile 不保留该覆盖。
- `Config` 的 JSON Schema 已出现 `tools` 属性（`x-cordis.volatile: true`），Client
  slot `plugins.row.config` 登记 `@local/designcenter-mcp#designcenter-mcp` 为 active。

已知限制：

- 官方 `dcopen-list-namespaces` 当前忽略传入的 `filter`，会返回完整的 134 个
  命名空间和 10111 个类。示例只演示调用链，不应直接作为有界领域工具交付。
- 首次语义检索会触发 Designcenter 构建 NXOpen API embedding 索引；本次实测从
  4512/10111 到 10111/10111 耗时数分钟。期间 MCP 调用可能超时，应等待
  Designcenter 进度结束，不应误判为死锁或重启应用。
- 索引完成后 `dcopen-semantic-search-tool` 可正常返回；但
  `explore-model-structure` 仍返回“Copilot 处于意外状态”，因此
  `read-model-data` 缺少前置结构、尚未验证。
- `dcopen-run-snippet-tool` 与 `dcopen-run-journal-tool` 调用均返回
  `SUCCESS / Exit Code: 0 / No output captured`，连刻意触发异常的沙箱代码也如此，
  无法确认实际执行或错误传播，按异常处理。
- 已实测只读调用、实时 NXOpen 执行及一次圆柱创建；没有验证通用模型修改工具、
  审批交互或取消传播的端到端行为。
- 图形配置页的 Host schema、Client slot 与运行时开关已验证；未做实际页面截图的
  视觉验收。连接参数仍通过插件行 `config` 修改，不属于图形页字段。
