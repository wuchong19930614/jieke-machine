# JIEKE 文章发布事务专项验证

## 结论

现有 Payload SQLite 适配器不能作为发布接口的提交成功依据。本轮在独立的本机文件 SQLite 验证库中，以原生 Payload 草稿与版本功能验证了 **发布专用 Drizzle 事务 + 本地 WAL**。HTTP 响应等待实际提交，失败时保留现有公开版本，成功时版本、审核快照和发布日志一致。该路径只存在于验证脚本，未接入网站。

## 根因

当前 `src/payload.config.ts` 未设置 `transactionOptions`。Payload SQLite 适配器因而使用 `defaultBeginTransaction()`，返回 `null`，没有为相关写入建立事务。

启用适配器事务后，`@payloadcms/drizzle` 的 `beginTransaction` 在 Drizzle 事务 Promise 上执行 `.catch(...)`，将错误送入用于建立会话的 `transactionFailed`。提交阶段发生错误时，会话建立 Promise 已经完成，调用该拒绝回调无法改变它的状态。由于这个 catch 没有重抛，`session.resolve()` 等待的是正常结束的 Promise，`commitTransaction()` 便可以正常返回。此外，`commitTransaction()` 自身的 catch 分支调用 reject 后也没有明确向上抛出提交错误。实验用延迟外键约束令语句执行成功、COMMIT 失败，随后用独立连接读到零条持久化记录，复现了错误成功。

## 候选方案与取舍

| 方案 | 验证和维护影响 |
|---|---|
| 现有适配器仅开启事务 | 已复现错误成功，不适用于审核和发布 |
| 为 Payload 适配器做窄补丁或采用已修复上游版本 | 可保留原生 Payload 入口，维护成本低于手写数据层，但必须针对实际锁定版本验证提交错误传播、回滚、锁恢复和既有 CMS 回归。升级或补丁都会影响通用写入链路，本轮未采用 |
| 专用 Drizzle 事务，Payload 借用请求内事务会话 | 本地 WAL 验证通过，继续使用 Payload 生成的真实版本及发布记录。依赖适配器的 `sessions` 和请求 `transactionID`，版本升级时要重跑。后续实现必须禁止会话丢失后回退到默认连接、禁止并行游离写入、提交后才刷新缓存 |
| 直接用 libSQL 批次或单独实现原生 SQLite 事务 | 可减少对 Payload 的提交回调依赖。手写批次处理 Payload 版本和关系会大幅增加维护与升级风险。Node 原生 SQLite 的失败回滚和后续写入已在本地最小试验通过，但它是文件库方案，无法直接用于远程 libSQL，未采用 |

相同的本地 libSQL/Drizzle 对照中，默认回滚日志模式下，延迟外键导致提交失败后，独立连接的下一次写入遇到 `SQLITE_BUSY`。WAL 模式下同样报错并回滚，独立连接随后可写。Payload SQLite 适配器对非文件连接会禁用 WAL 参数，因此这不是远程 libSQL 的验收证据。正式接入前应在独立的远程 libSQL 实例或等价协议环境重跑，并比较上游修复与发布专用事务。远程事务状态不确定时应以持久化请求凭证核对结果，不能仅重试并宣告成功。

## 测试证据

命令为 `node scripts/check-blog-publication-transaction.mjs`。脚本新建临时库，只监听回环地址，使用两个独立 Payload 实例与原生版本表，每次数据验收重新建立 libSQL 客户端。测试发布对象为临时合成记录。候选 HTTP 处理器为专项用例，正式 CMS 路由权限、发布按钮及文章全字段尚不在此验收范围内。

| 场景 | 实测结果 |
|---|---|
| 原适配器提交失败 | 原适配器正常返回，独立连接确认无错误注入记录落库 |
| 候选事务在 COMMIT 被拒 | 延迟外键触发 `SQLITE_CONSTRAINT_FOREIGNKEY`。HTTP 500 / `PUBLICATION_FAILED`。失败前后公开正文、Slug、版本、审核、发布日志及幂等凭证逐项一致 |
| 失败后成功重试 | 旧公开版本保持到成功提交为止。新公开正文、Slug、批准版本 ID、Payload 发布版本 ID、内容哈希、操作者、发布日志和请求结果可交叉核对 |
| 同键同时请求及重放 | 强制发生真实写锁竞争。两个连接均返回同一成功结果，只落一条发布日志和一条请求凭证。串行重放得到相同结果 |
| 过期版本与当前版本并发 | 过期请求返回 409 / `VERSION_CONFLICT`。当前已审核版本成功，独立连接确认公开的是当前版本，旧版本没有新增发布日志 |
| 同键异参 | 返回 409 / `REQUEST_KEY_CONFLICT`，没有增加发布日志或请求凭证 |
| 本地默认日志模式和 WAL 对照 | 两者都传播提交错误且未持久化违规行。默认日志模式观察到后续写锁，WAL 后续独立写入成功 |

## 交付边界

修改文件仅为本报告和 `scripts/check-blog-publication-transaction.mjs`。`baseline.sqlite` 及 `phase1-ed633b8.sqlite` 保持原样。本轮不接入生产方案。收到恢复第一阶段开发的批准后，先在隔离环境完成远程驱动兼容性验证，再接入人工发布、受控草稿操作和权限检查。部署另行批准。
