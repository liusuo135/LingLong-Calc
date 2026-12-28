# LingLong Calc SDK 0.1.12 · API 3

[下载离线 SDK](../dist/LingLong-SDK.zip) · [在线运行](https://liusuo135.github.io/LingLong-Calc/)

给开发者和 AI 的入口。目标是仅凭本目录独立交付计算器。平台提供基础运算、布局和权限管理，专业公式、图形与交互由插件定义。无需阅读主程序源码或仿写其他插件。

1. 阅读 [文件规范](SPEC.md)、[计算与资源限制](LOGIC.md)、[布局与组件](COMPONENTS.md)、[绘图设计](DESIGN.md) 和 [安全边界](SECURITY.md)。
2. 对照 [机器能力表](capabilities.json) 的 supported、[分类](categories.json)、[结构](schema.json)。只用 API 3。每条 paths 路径必须使用分类表中存在的完整三级中文名称，多个路径共享同一个插件 ID。planned 表示尚未实现。技术缺口应写入报告，不能借脚本或联网绕开。
3. 交付 UTF-8 JSON 文件，文件名为插件 ID 加 .llcalc。禁止附加图片、脚本或运行依赖。小插件直接生成文件，大插件可按顶层键拆分，在本地合并。
4. 按 [验证与交付](HANDOFF.md) 实测，先跑自动检查，再在设置 → AI 开发中导入验证。没有运行环境时如实写明未验证项。

离线包解压后在根目录运行下列命令。需要 Node.js 22+，无第三方依赖。命令中的 id 替换为实际 ID。也可从仓库根目录直接执行。

```sh
node sdk/check.mjs id.llcalc
node sdk/check.mjs id.llcalc values.json
node sdk/check.mjs --pack id.llcalc metadata.json fields.json visuals.json
```

values.json 是输入 ID 到基准数值的对象。验证器不会联网获取插件数据，联网字段使用测试值。返回 testsPassed 和内部值 ctx。打包拒绝跨文件重复键、已有目标和超限数据。引擎校验是最终语义判据。Schema 辅助编辑，无法单独保证字段引用、交互顺序、动态约束和业务正确性。

[更新记录](CHANGELOG.md) · [通用提示词](prompts/v4.json)。旧版模板和提示词仅保留供历史版本读取。
