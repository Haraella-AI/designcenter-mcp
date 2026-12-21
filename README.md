# Designcenter MCP for DSH

本仓库开发将官方 Designcenter MCP 接入 DSH 的插件，以及后续基于它扩展的原生工具。

## 目录

| 路径 | 内容 |
|---|---|
| [`dsh-plugin/`](dsh-plugin/README.md) | 可直接安装的 `@local/designcenter-mcp` DSH 包：Host 入口、公共服务、类型、示例、展示资源与测试 |
| [`LICENSE`](LICENSE) | MIT 许可证 |

DSH 安装或链接本地插件时，目标目录是 `dsh-plugin` 本身，而不是仓库根目录。

## 为什么没有 Python 服务

官方 MCP 服务及其实时执行环境由 Designcenter 提供，本仓库不重新实现它。首版连接插件与
Host 公共服务使用 JavaScript，可在 DSH 的 Electron Node 运行时直接加载，无需额外
Python 环境或构建步骤。

后续自研工具优先通过 `ctx.designcenter.callTool()` 编排官方能力。只有出现明确需要时
才增加 Python，例如由模型提交给官方 MCP 在 Designcenter 内执行的 NXOpen 脚本模板，
或独立于 DSH Host 的离线计算组件。它们不会被当作插件启动的前置依赖。

当前状态、接口、默认配置和验证方法见 [插件说明](dsh-plugin/README.md)。
