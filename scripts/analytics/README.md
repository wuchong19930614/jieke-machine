# 捷科搜索与询盘分析

本机使用 Node 24。无需安装依赖、接入网站数据库或把报表放进网站。没有授权时不会生成真实报表。正式站禁止抓取期间，先检查站点收录决策，不能从零展示推断没有需求。

## 首次接入

1. 在已有 Google Cloud 项目启用 Search Console API、Google Analytics Admin API 和 Google Analytics Data API。为专用服务账号只授予对应站点的受限用户及 GA4 媒体资源的查看者权限。无需 Google Ads 权限或写权限。只使用允许本地私钥的组织策略，禁止把凭证发到聊天或仓库。
2. 将服务账号 JSON 保存在当前用户专用、限制访问的本地目录，仓库和同步盘之外。Windows 用户环境变量 GOOGLE_APPLICATION_CREDENTIALS 仅填该文件的绝对路径。GSC_SITE_URL 填已验证的 https://www.jetcomachinery.com/ 或 sc-domain:jetcomachinery.com。GA4_PROPERTY_ID 填媒体资源数字编号，不能填 G- 开头的衡量 ID。若同站点有多个流，另填 GA4_STREAM_ID 数字编号。允许只配一个数据源。核对网站和时区失败时中止，保留旧报告。
3. 重新打开终端，在仓库根目录执行 `node scripts/analytics/collect.mjs`。检查生成时间、来源和范围，核对控制台同期间数据，再启用自动执行。报告保存在 %USERPROFILE%\.jieke-analytics，week.html、month.html 为最新结果，日期文件为归档。每次重算会刷新同一期间。历史菜单反映生成时已有的报表。JSON 保留请求维度对应的清洗行、范围、属性、流、站点、主词和 analysis。仅供内部使用，不对外上传。按内部保留策略删除旧报表。
4. 手动验证成功后可在 PowerShell 运行 `./scripts/analytics/schedule.ps1` 注册本机每日任务，或在 Windows 任务计划程序手动配置。新建当前用户登录时运行的每日任务，建议北京时间 18 点，程序选择本机 node.exe，参数为双引号包裹的 collect.mjs 绝对路径，错过后补跑、已有实例则跳过。不把私钥放入参数。退出码非零时核查授权、网络和接口配额，勿将旧报表视为最新。脚本没有更改生产、写回 Google 或自动改 SEO 的能力。

## 事件接线与核对

以下操作需要网站及 GA4/GTM 管理人另行核准，在测试容器和隔离流验证后才发布。保留现有访客统计选择，不打开广告存储。核对后台 GTM 容器 ID 与唯一 Google 标签，关闭重复页面浏览、自动表单互动和感谢页转化规则。验证 Next 客户端导航每页仅一次 page_view。若使用自动出站点击、表单自动收集或页面 URL，请先排除邮件、电话、WhatsApp 链接参数及任何个人信息，确认 page_location 和 referrer 安全，保留合法来源归因。

| dataLayer 自定义事件 | 只发送一次到 GA4 |
|---|---|
| jk_form_start / jk_form_submit | form_start / form_submit |
| click_phone / click_email | contact_click |
| click_whatsapp | whatsapp_click |
| product_inquiry_click | product_inquiry_click |
| generate_lead | generate_lead |

只映射 product_id 和 form_source，不转发整个数据层、用户填写内容或询盘编号。仅将 generate_lead 标为关键事件。注册事件范围自定义维度 product_id，确认 API 可见后设置 JIEKE_PRODUCT_DIMENSION=1。映射源为 src/content/analyticsPages.json，按关键词库 V1.0.3 和公开地址维护。产品页和联系页 product 参数只解析白名单，其他为 unassigned。P006、P007 未确认地址前不作关联。

在隔离流 DebugView 对照提交前后事件和测试库。首次填写一次，校验通过并发请求才计提交尝试，只有首次保存成功且未标为可疑才计询盘。重复响应、感谢页刷新、陷阱、写入失败不计。网络丢失成功回执、拒绝统计、拦截器和加载前退出可能少计。按月与后台有效记录数交叉核对，不能将 GA4 事件当作销售确认。

## 读数与复核

- 最近两个完整自然周（周一开始）和自然月，取洛杉矶与属性时区较早的日期，再预留三天。GSC 只取 final web，限定 HTTPS 主域及 www。页面维度汇总不等同资源总计，查询维度可能遗漏匿名词或长尾。排名按展示加权。国家代码按 ISO 映射，未知值不强行配对。
- GA4 限定流和主机，用户单独去重。平均互动秒数为互动时长除以会话。自然会话包含所有 Organic Search，选来源 google 查看 Google 表现。渠道、来源为会话口径。着陆页与产品事件是两个视角，不能相加。询盘/会话为次数比，不等于去重转化概率。点击与会话不一一对应，不能归因到具体查询或个人。
- 建议是待核查线索。展示至少 100 且 CTR 低于 1%，或至少 50 次展示且排名下降两位时核查结果页；20 次会话起检查低于 30% 互动率或零询盘。先排除埋点和收录异常。主词忽略大小写精确比对，其他查询达到 50 次展示只提示评估，不改变关键词归属。
- 本地验证用 `node --test scripts/analytics/check.mjs` 与 `npm test -- tests/analytics.test.ts tests/inquiryConversion.test.ts`。演示数据不能用于经营判断。

[搜索报告](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) · [数据流](https://developers.google.com/analytics/devguides/config/admin/v1/rest/v1beta/properties.dataStreams/list) · [GA4 维度与指标](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) · [报告接口](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport)
