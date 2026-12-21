# Designcenter MCP — DSH 插件

`@local/designcenter-mcp` 接管原先直接写在 Desktop profile `cordis.patch.yml`
中的 Designcenter MCP 连接，并把官方能力作为可复用的开发接口暴露给后续自研工具。

> 当前已安装到本机 `desktop` profile，并由插件提供工具与 `ctx.designcenter`。
> 原 profile 中的 `mcp-server-designcenter` 配置已删除。插件执行链已用真实只读调用
> 验证，验证范围与限制见文末。

## 结构

| 路径 | 作用 |
|---|---|
| `index.js` | Host 入口：`ctx.mcpManager.register('designcenter', ...)`，提供 `ctx.designcenter` |
| `src/config.js` | 无 DSH 依赖的配置归一化和 stdio 登记构造函数 |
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

`serverName` 固定为 `designcenter`，不对配置开放。迁移时先移除 profile 的旧
`mcp-server-designcenter` 行，再启用本插件，避免同名登记冲突；当前已完成该切换。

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

- 单元测试：22 项通过。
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

已知限制：

- 官方 `dcopen-list-namespaces` 当前忽略传入的 `filter`，会返回完整的 134 个
  命名空间和 10111 个类。示例只演示调用链，不应直接作为有界领域工具交付。
- 已验证真实只读调用；没有执行模型修改、实时代码执行或写入类工具，也没有对审批
  交互和取消传播做端到端验证。
- 尚未制作图形配置页；插件行的 `config` 可在 profile patch 中覆盖。
