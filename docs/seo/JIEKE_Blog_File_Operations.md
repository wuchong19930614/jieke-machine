# 文章中心文件存储操作说明

## 存储与权限

- 配置专用私有 Vercel Blob。应用使用服务端变量 `BLOG_BLOB_STORE_ID` 和 `BLOG_BLOB_READ_WRITE_TOKEN`，媒体和网站备份继续使用各自的存储。隔离测试用独立 Store，使用 `JIEKE_TEST_BLOG_BLOB_STORE_ID` 和 `JIEKE_TEST_BLOG_BLOB_TOKEN`。
- 本机联调用 `BLOG_LOCAL_DIRECTORY` 指向专用临时目录。Vercel 运行环境只接受 Blob。文章编辑入口为 `/admin/blog/`，继续使用 Payload 会话和站点角色。由管理员给指定用户授权审核或发布。公开页面只读取已发布的版本。
- 正文按 SHA-256 保存为不可变 Markdown。版本、分类、产品映射、审核、发布、下架、角色授权、历史 Slug 和幂等回执保存在 JSON 清单。先确认正文及清单写入，再按读取到的 ETag 条件更新 `current.json`。下一次请求从源站读取有效清单。提交回执不明确时使用原请求键重试。审核和发布同时受版本与权限控制。
- 暂时保留被替代的旧 Payload 文章源码和迁移文件作为历史资料。旧文章集合和服务已退出活动配置。四项原始迁移移入 `src/migrations/legacy-blog/`，Payload 命令只扫描迁移目录顶层。需要旧数据库工作流时使用原提交 `0170db4` 的隔离 Worktree。

## 导出及验证恢复

1. 将旧文章数据库的一致快照复制到受访问控制的本机目录，记录文件哈希和来源。需要在本地启动 Payload 检查旧数据库时设置 `PAYLOAD_SCHEMA_PUSH=false`，避免开发模式自动同步数据库结构。
2. 使用 `npx tsx scripts/blog-file-transfer.ts legacy-export <SQLite副本> <新备份JSON>`。源库以只读打开。遇到缺表、未知富文本节点或版本和审核证据不匹配，脚本停止。保留原始 SQLite 备份供逐项核对。
3. 设置 `BLOG_TRANSFER_DIRECTORY` 或隔离 Blob 变量。用 `npx tsx scripts/blog-file-transfer.ts restore <备份JSON> --apply` 恢复到空的隔离目标，复核正文哈希、文章和版本 ID、公开指针、分类、产品关联、Slug、授权和审核日志。完全相同的备份重复执行时返回原结果。其他备份遇到已有数据时报告冲突。
4. 使用 `npx tsx scripts/blog-file-transfer.ts backup <新备份JSON>` 导出一致快照。文件包含草稿和权限，放在受权限控制的加密目录并计算 SHA-256。原数据库备份继续使用现有流程。恢复演练使用另一份空目标，核对站点媒体和产品 ID 仍然对应。
5. 如需要初始化关键词规划草稿，用相同的隔离文件存储变量运行 `npx tsx scripts/import-blog-drafts.ts --apply`。脚本保留 ART001–ART045 并跳过已有文章。P006、P007 维持待核验，ART019–ART021 仍要求人工批准选题。

## 云端验收

向测试进程安全注入两项专用测试 Blob 变量后，运行 `npx tsx scripts/check-blog-private-blob.ts --run`。脚本在随机前缀验证实际 ETag、过期写入拒绝、读取当前公开版本、应用侧提交回执丢失和同键重试，结束时清理该前缀。正式切换前核对真实文章源、隔离 Store 权限、Blob 额度和备份恢复记录。存储现阶段会保留旧清单和未生效对象，避免清理误删有效版本。按实际数据量评估容量后再制定保留与回收策略。

[Vercel Blob 条件写入](https://vercel.com/docs/vercel-blob) · [私有 Blob 源站读取](https://vercel.com/changelog/vercel-blob-now-supports-consistent-reads-on-private-storage)
