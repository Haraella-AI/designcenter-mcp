# 示例：基于 `ctx.designcenter` 的自研工具

这个独立 bundle 不引用核心插件的内部文件，也不直接连接 MCP。它声明
`inject: ['designcenter', 'tools']`，把一个只读工具
`designcenter_list_namespaces` 注册给 DSH，并把调用转发到官方工具
`dcopen-list-namespaces`。

该示例已用于真实调用链验证，随后从 profile 卸载。官方
`dcopen-list-namespaces` 当前会忽略 `filter`，返回完整命名空间列表；因此这里只
展示如何调用公共服务，不展示如何设计有界输出。正式自研工具应自行裁剪结果。

核心插件安装并启用后，示例才可加载。示例本身不是首版必需安装项，用于验证：

- 第三方工具只依赖公开服务与类型；
- `exec.agent` 和 `exec.signal` 被传给公共调用接口；
- 模型看到的工具由工具作者定义，官方 MCP 继续负责实际执行。

接入自己的工具时，可沿用这份目录的 `package.json`、`cordis.patch.yml` 和
`apply(ctx)` 结构；工具名、描述、输入和输出应表达自己的业务意图，而不是
逐个复刻官方工具。
