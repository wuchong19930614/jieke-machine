// Pure aggregation shared by the offline dashboard and tests.
export function summarize(report, filters = {}) {
  const [now, before] = report.periods
  const targets = report.targets
  const group = page => targets[page]?.[1] || (page.startsWith('/blog/') ? 'Blog' :
    page.startsWith('/case-studies/') ? 'Cases' : page === '/products/' ? 'Catalog' :
      page.startsWith('/products/') ? 'Other products' : 'Other')
  const byProduct = Object.fromEntries(Object.entries(targets).map(([path,[id]])=>[id,path]))
  const path = row => row.page || byProduct[row.product] || '(unknown)'
  const match = row => (!filters.page || path(row) === filters.page) &&
    (!filters.group || group(path(row)) === filters.group) &&
    (!filters.country || row.country === filters.country) && (!filters.device || row.device === filters.device)
  const sum = (rows,field) => rows?.reduce((total,row)=>total+row[field],0)
  const ratio = (n,d) => d && n != null ? n/d : null
  const filtered = new Map([now,before].map(d=>[d,Object.fromEntries(Object.entries(d).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.filter(match)]))]))
  const subset = (data,key) => filtered.get(data)[key]
  const metrics = (data,select = ()=>true) => {
    const pages = subset(data,'pages')?.filter(select)
    const sessions = subset(data,'sessions')?.filter(select)
    const organic = sessions?.filter(r=>r.channel==='Organic Search')
    const leads = key => subset(data,key)?.filter(r=>select(r) && r.eventName==='generate_lead')
    const impressions = sum(pages,'impressions')
    const clicks = sum(pages,'clicks')
    const visits = sum(sessions,'sessions')
    return {impressions, clicks, ctr:ratio(clicks,impressions),
      position:ratio(pages?.reduce((s,r)=>s+r.position*r.impressions,0),impressions),
      visits, organic:sum(organic,'sessions'),views:sum(subset(data,'views')?.filter(select),'screenPageViews'),
      engaged:sum(sessions,'engagedSessions'), rate:ratio(sum(sessions,'engagedSessions'),visits),
      seconds:ratio(sum(sessions,'userEngagementDuration'),visits),
      leads:sum(leads('events'),'eventCount'), organicLeads:sum(leads('events')?.filter(r=>r.channel==='Organic Search'),'eventCount'),
      productLeads:sum(leads('products'),'eventCount')}
  }
  const keys = (field,sets) => [...new Set([now,before].flatMap(d=>sets.flatMap(k=>
    (subset(d,k)||[]).map(r=>field==='page'?path(r):r[field]))))]
  const delta = (a,b) => a==null || b==null ? null : a-b
  const compare = select => {
    const a=metrics(now,select), b=metrics(before,select)
    return {...a,clickChange:delta(a.clicks,b.clicks),rankGain: a.position && b.position ? b.position-a.position : null,
      visitChange:delta(a.visits,b.visits),leadChange:delta(a.leads,b.leads)}
  }
  const total = compare()
  const sets = ['pages','sessions','events','views','queries','products']
  const pages = [...new Set([...Object.keys(targets),...keys('page',sets)])]
    .filter(page=>match({page,device:filters.device,country:filters.country}))
    .map(page=>{
      const m=compare(r=>path(r)===page)
      const actions = []
      if (now.pages?.length && m.impressions===0 && targets[page]) actions.push('核对收录与抓取')
      if (m.impressions>=100 && m.ctr<0.01) actions.push('核对搜索意图、排名与标题')
      if (m.visits>=20 && m.rate<0.3) actions.push('检查首屏与移动阅读')
      if (m.visits>=20 && m.leads===0) actions.push('先核对事件，再检查询盘入口')
      if (m.rankGain<=-2 && m.impressions>=50) actions.push('排查排名下滑')
      return {page,group:group(page),target:targets[page]?.[2],...m,actions}
    }).sort((a,b)=>b.leads-a.leads || b.visits-a.visits || b.clicks-a.clicks)
  const breakdown = field=>keys(field,sets).filter(Boolean).map(k=>[k,compare(r=>r[field]===k)])
  const queries = new Map()
  for (const r of subset(now,'queries')||[]) {
    const k = JSON.stringify([r.page,r.query])
    const q = queries.get(k) || {query:r.query,page:r.page,clicks:0,impressions:0,weight:0}
    q.clicks+=r.clicks
    q.impressions+=r.impressions
    q.weight+=r.position*r.impressions
    queries.set(k,q)
  }
  const search = [...queries.values()].map(q=>{
    const target=targets[q.page]?.[2]
    const exact=target?.toLowerCase()===q.query.toLowerCase()
    return {...q,ctr:ratio(q.clicks,q.impressions),position:ratio(q.weight,q.impressions),target,
      note:exact?'主词精确匹配':q.impressions>=50 && q.query!=='[redacted]'?'核对意图，评估扩展':'其他查询'}
  }).sort((a,b)=>b.impressions-a.impressions)
  const funnel = (key,field) => keys(field,[key]).map(k=>[k,...['product_inquiry_click','form_start','form_submit','contact_click','whatsapp_click','generate_lead']
    .map(event=>sum(subset(now,key)?.filter(r=>r[field]===k && r.eventName===event),'eventCount'))])
  return {total,prior:metrics(before),pages,search,countries:breakdown('country'),devices:breakdown('device'),
    channels:breakdown('channel').filter(([k])=>k),sources:breakdown('sessionSource').filter(([k])=>k),
    funnel:funnel('events','channel'),products:funnel('products','product')}
}

function draw(report) {
  const $ = id=>document.getElementById(id)
  const el = (tag,parent,value)=>{
    const node=document.createElement(tag)
    if(value!=null) node.textContent=value
    parent.append(node)
    return node
  }
  for(const filename of report.archive || []) el('option',$('history'),filename)
  $('history').onchange=()=>{ if ($('history').value) location.href=$('history').value }
  const filters = {}
  const all = summarize(report)
  const options = {group:all.pages.map(p=>p.group), page:all.pages.map(p=>p.page),
    country:all.countries.map(r=>r[0]), device:all.devices.map(r=>r[0])}
  for(const [name,values] of Object.entries(options)){
    const select=$(name)
    for(const val of [...new Set(values)].sort()) el('option',select,val)
    select.onchange=()=>{filters[name]=select.value; update()}
  }
  const pct=n=>n==null?'—':(100*n).toFixed(2)+'%'
  const fmt=n=>n==null?'—':typeof n==='number'?+n.toFixed(2):n
  function update(){
    const box=$('results')
    box.replaceChildren()
    const r=summarize(report,filters)
    const table=(title,head,rows)=>{
      el('h2',box,title)
      if(!rows.length) return el('p',box,'没有可用行')
      const t=el('table',el('div',box))
      const header=el('tr',el('thead',t))
      for(const label of head.split(' ')) el('th',header,label)
      const body=el('tbody',t)
      let i=0
      const more=el('button',box,'再看 100 行')
      more.onclick=()=>{
        for(const row of rows.slice(i,i+100)){
          const line=el('tr',body)
          for(const v of row) el('td',line,fmt(v))
        }
        i+=100
        more.hidden=i>=rows.length
      }
      more.onclick()
    }
    const labels='展示 点击 CTR 排名 会话 自然会话 浏览 互动会话 互动率 互动秒/会话 着陆询盘 自然询盘 询盘/会话'
    const stats=m=>[m.impressions,m.clicks,pct(m.ctr),m.position,m.visits,m.organic,m.views,m.engaged,pct(m.rate),m.seconds,m.leads,m.organicLeads,pct(m.visits && m.leads!=null?m.leads/m.visits:null)]
    const delta=' 点击Δ 排名提升 会话Δ 询盘Δ'
    const dif=m=>[m.clickChange,m.rankGain,m.visitChange,m.leadChange]
    table('搜索与访问趋势','期间 '+labels+' 用户', [r.total,r.prior].map((m,i)=>[
      report.periods[i].range.startDate,...stats(m),Object.values(filters).some(Boolean)?null:report.periods[i].users]))
    table('下期优先核查 · 规则建议','页面 依据 展示 点击 CTR 排名变化 会话 互动率 着陆询盘',
      r.pages.filter(p=>p.actions.length).map(p=>[p.page,p.actions.join(' / '),p.impressions,p.clicks,pct(p.ctr),p.rankGain,p.visits,pct(p.rate),p.leads]))
    table('页面表现 · 按着陆询盘排序','页面 目标主词 关联产品询盘 '+labels+delta,
      r.pages.map(p=>[p.page,p.target,p.group==='Lines'||p.group==='Machines'?p.productLeads:null,...stats(p),...dif(p)]))
    table('实际搜索词 · GSC','查询词 目标主词 页面 展示 点击 CTR 排名 判断',r.search.map(q=>[q.query,q.target,q.page,q.impressions,q.clicks,pct(q.ctr),q.position,q.note]))
    for(const [name,list] of [['国家',r.countries],['设备',r.devices]])
      table(name,name+' '+labels+delta,list.map(([k,m])=>[k,...stats(m),...dif(m)]))
    for(const [name,list] of [['渠道',r.channels],['来源',r.sources]])
      table(name,name+' 会话 互动率 询盘 会话Δ 询盘Δ',list.map(([k,m])=>[k,m.visits,pct(m.rate),m.leads,m.visitChange,m.leadChange]))
    const steps=' 产品询盘点击 开始填写 提交尝试 联系点击 WhatsApp 成功询盘'
    table('着陆归因 · 事件次数','渠道'+steps,r.funnel)
    table('表单所在产品 · 独立口径','产品'+steps,r.products)
    if(!Object.values(filters).some(Boolean)) table('搜索展示类型 · 本期全站','类型 展示 点击',
      (report.periods[0].appearance||[]).map(a=>[a.searchAppearance,a.impressions,a.clicks]))
  }
  update()
}

export function render(report) {
  const payload=JSON.stringify(report).replaceAll('<','\\u003c')
  return '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>捷科搜索与询盘</title>'+
    '<style>body{font:15px/1.6 system-ui;color:#17354a;background:#f1f5f7;margin:3vw}h2{font-size:18px;margin-top:28px}div{overflow:auto;max-height:60vh}table{background:white;width:100%;border-collapse:collapse}th,td{white-space:nowrap;text-align:left;padding:9px;border-bottom:1px solid #eee}th{position:sticky;top:0;background:#15465b;color:white}select,button{max-width:95%;padding:9px;margin:4px;border:1px solid #aac7cb;background:white;border-radius:6px}strong{color:#a44314}</style>'+
    '<h1>捷科 · '+(report.kind==='week'?'每周 SEO':'每月经营')+'</h1><strong id="status"></strong><p id="dates"></p>'+
    '<label>历史周报与月报<select id="history"><option value="">选择期间</option></select></label><br>分类<select id="group"><option value="">全部</option></select>页面<select id="page"><option value="">全部</option></select>国家<select id="country"><option value="">全部</option></select>设备<select id="device"><option value="">全部</option></select>'+
    '<p>Δ 为本期减上期，排名提升为正。用户仅显示全站去重值。浏览按访问页，会话与询盘按着陆页。产品事件单列，不与着陆相加。— 表示不可用。零指未观察到，未完成埋点验证前不可推断无询盘。</p><main id="results"></main><script>'+
    summarize.toString()+'\n'+draw.toString()+'\nconst report='+payload+';'+
    'document.getElementById("status").textContent=[report.fixture?"演示数据 · 非真实": "",report.site||"GSC 未接入",report.property?"GA4 "+report.property:"GA4 未接入",...report.warnings].filter(Boolean).join(" · ");'+
    'document.getElementById("dates").textContent=report.periods.map(p=>p.range.startDate+" 至 "+p.range.endDate).join(" 对比 ")+" · GSC 太平洋时间 · GA4 "+report.zone+" · 生成 "+report.generated;draw(report)</script></html>'
}
