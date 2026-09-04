# packages/ —— 内部共享库

跨服务复用的代码放这里（npm workspaces 自动链接），命名 `@kirinbang/<name>`。

规划中的包：

- `@kirinbang/shared-types`：内容/任务/账号/发布记录等领域的 TypeScript 类型定义（服务间契约）
- `@kirinbang/api-client`：各服务 HTTP API 的客户端封装

> 当前为空占位。首个跨服务复用需求出现时再创建，避免过早抽象。
