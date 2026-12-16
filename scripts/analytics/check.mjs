import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { search, analytics, periods, clean, pathOf } from './collect.mjs'
import { summarize, render } from './dashboard.mjs'
import targets from '../../src/content/analyticsPages.json' with {type:'json'}

const page='/products/123/'
const base={page,country:'US',device:'mobile'}
const visit={...base,channel:'Organic Search',sessionSource:'google',sessions:8,engagedSessions:4,userEngagementDuration:80}
const lead={...base,eventName:'generate_lead',eventCount:1,channel:'Organic Search'}
const ranges=periods('week','Asia/Shanghai',new Date('2026-01-08T16:00Z'))
const report={kind:'week',fixture:true,targets,warnings:[],site:'GSC fixture',property:'fixture',zone:'Asia/Shanghai',generated:'fixture',periods:[
  {range:ranges[0],pages:[{...base,clicks:2,impressions:200,position:10},{...base,device:'desktop',clicks:1,impressions:100,position:4}],
   queries:[{...base,query:'garlic processing line',clicks:2,impressions:90,position:7}],
   sessions:[visit,{...visit,page:'/',country:'FR',sessions:10}],users:12,views:[{...base,screenPageViews:12}],
   events:[{...lead,page:'/'}],products:[{...lead,page:undefined,product:'P003'}]},
  {range:ranges[1],pages:[{...base,clicks:5,impressions:30,position:9}],queries:[],sessions:[],events:[],products:[],views:[]}
]}
test('complete periods use earlier timezone and lag, crossing years',()=>{
  assert.deepEqual(ranges[0],{startDate:'2025-12-29',endDate:'2026-01-04'})
  assert.equal(periods('month','Asia/Shanghai',new Date('2026-01-04T01:00Z'))[0].endDate,'2025-11-30')
})
test('weighted positions, country/device segmentation, leads are never added to landing counts',()=>{
  const all=summarize(report)
  assert.equal(all.total.position,8)
  assert.equal(all.total.clickChange,-2)
  assert.equal(all.total.leads,1)
  assert.equal(all.search[0].note,'主词精确匹配')
  const segment=summarize(report,{group:'Lines',page,country:'US',device:'mobile'}).total
  assert.deepEqual([segment.clicks,segment.leads,segment.productLeads,segment.rate,segment.seconds],[2,0,1,0.5,10])
  assert.equal(summarize({...report,periods:[{},{}]}).total.leads,undefined)
})
test('GSC final data and normalized countries',async()=>{
  const rows=await search(async (_,args)=>{
    assert.equal(args.dataState,'final')
    return {rows:[{keys:['https://www.jetcomachinery.com/products/123?x=private','usa','mobile'],clicks:1,impressions:3,position:4}]}
  },'test',ranges[0],['page','country','device'])
  assert.equal(rows[0].country,'US')
  assert.equal(rows[0].page,page)
})
test('GA stream filter and pagination',async()=>{
  const rows=await analytics(async (_,args)=>{
    assert.equal(args.dimensionFilter.andGroup.expressions[0].filter.stringFilter.value,'42')
    return {rowCount:2,rows:[{dimensionValues:[{value:'/blog/?q=hidden'}],metricValues:[{value:String(+args.offset+1)}]}]}
  },'42',ranges[0],['landingPage'],['sessions'],new Set())
  assert.deepEqual(rows,[{page:'/blog/',sessions:1},{page:'/blog/',sessions:2}])
})
test('untrusted labels cannot close script or expose contact fields',()=>{
  assert.equal(clean('someone@example.org'),'[redacted]')
  assert.equal(pathOf('/products/123/?phone=private'),page)
  assert.ok(!render({...report,warnings:['</script><img>']}).includes('</script><img>'))
})
if(process.env.JIEKE_DEMO==='1'){
  await mkdir('.tools/analytics-demo',{recursive:true})
  await writeFile('.tools/analytics-demo/index.html',render(report))
}
