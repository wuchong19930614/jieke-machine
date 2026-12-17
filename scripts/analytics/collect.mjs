import { createSign } from 'node:crypto'
import { readFile, readdir, realpath, mkdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, summarize } from './dashboard.mjs'
import targets from '../../src/content/analyticsPages.json' with { type: 'json' }

const host = 'www.jetcomachinery.com'
const origin = 'https://' + host + '/'
const countries = new Map('ABWAW AFGAF AGOAO AIAAI ALAAX ALBAL ANDAD AREAE ARGAR ARMAM ASMAS ATGAG AUSAU AUTAT AZEAZ BDIBI BELBE BENBJ BESBQ BFABF BGDBD BGRBG BHRBH BHSBS BIHBA BLMBL BLRBY BLZBZ BMUBM BOLBO BRABR BRBBB BRNBN BTNBT BWABW CAFCF CANCA CCKCC CHECH CHLCL CHNCN CIVCI CMRCM CODCD COGCG COKCK COLCO COMKM CPVCV CRICR CUBCU CUWCW CXRCX CYMKY CYPCY CZECZ DEUDE DJIDJ DMADM DNKDK DOMDO DZADZ ECUEC EGYEG ERIER ESPES ESTEE ETHET FINFI FJIFJ FLKFK FRAFR FROFO FSMFM GABGA GBRGB GEOGE GGYGG GHAGH GIBGI GINGN GLPGP GMBGM GNBGW GNQGQ GRCGR GRDGD GRLGL GTMGT GUFGF GUMGU GUYGY HKGHK HNDHN HRVHR HTIHT HUNHU IDNID IMNIM INDIN IOTIO IRLIE IRNIR IRQIQ ISLIS ISRIL ITAIT JAMJM JEYJE JORJO JPNJP KAZKZ KENKE KGZKG KHMKH KIRKI KNAKN KORKR KWTKW LAOLA LBNLB LBRLR LBYLY LCALC LIELI LKALK LSOLS LTULT LUXLU LVALV MACMO MAFMF MARMA MCOMC MDAMD MDGMG MDVMV MEXMX MHLMH MKDMK MLIML MLTMT MMRMM MNEME MNGMN MNPMP MOZMZ MRTMR MSRMS MTQMQ MUSMU MWIMW MYSMY MYTYT NAMNA NCLNC NERNE NFKNF NGANG NICNI NIUNU NLDNL NORNO NPLNP NRUNR NZLNZ OMNOM PAKPK PANPA PCNPN PERPE PHLPH PLWPW PNGPG POLPL PRIPR PRKKP PRTPT PRYPY PSEPS PYFPF QATQA REURE ROURO RUSRU RWARW SAUSA SDNSD SENSN SGPSG SHNSH SJMSJ SLBSB SLESL SLVSV SMRSM SOMSO SPMPM SRBRS SSDSS STPST SURSR SVKSK SVNSI SWESE SWZSZ SXMSX SYCSC SYRSY TCATC TCDTD TGOTG THATH TJKTJ TKLTK TKMTM TLSTL TONTO TTOTT TUNTN TURTR TUVTV TWNTW TZATZ UGAUG UKRUA UMIUM URYUY USAUS UZBUZ VATVA VCTVC VENVE VGBVG VIRVI VNMVN VUTVU WLFWF WSMWS YEMYE ZAFZA ZMBZM ZWEZW'.split(' ').map(x => [x.slice(0,3), x.slice(3)]))
const oauth = 'https://oauth2.googleapis.com/token'
const admin = 'https://analyticsadmin.googleapis.com/v1beta/properties/'
const consoleApi = 'https://www.googleapis.com/webmasters/v3/sites/'
const { GSC_SITE_URL: site, GA4_PROPERTY_ID: property, GOOGLE_APPLICATION_CREDENTIALS: key } = process.env
const out = join(homedir(), '.jieke-analytics')
const date = d => d.toISOString().slice(0,10)
const day = 86400000

// Use the earlier local date, then leave three complete days for reporting lag.
export function periods(kind, zone, now = new Date()) {
  const today = ['America/Los_Angeles', zone].map(timeZone =>
    new Intl.DateTimeFormat('sv-SE', {timeZone}).format(now)).sort()[0]
  const end = new Date(Date.parse(today) - 3 * day)
  if (kind === 'week') end.setUTCDate(end.getUTCDate() - (end.getUTCDay()+6)%7)
  else end.setUTCDate(1)
  return [0,1].map(() => {
    const endDate = date(new Date(+end - day))
    if (kind === 'week') end.setUTCDate(end.getUTCDate()-7)
    else end.setUTCMonth(end.getUTCMonth()-1)
    return {startDate: date(end), endDate}
  })
}

async function http(url, options) {
  for (let attempt=0; ; attempt++) {
    const response = await fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(45000)})
    if (response.ok) return response.json()
    if (attempt >= 2 || ![429,500,502,503,504].includes(response.status))
      throw new Error(new URL(url).hostname + ' HTTP ' + response.status)
    await new Promise(done => setTimeout(done, 1500 * 2**attempt))
  }
}

async function authorize() {
  const path = await realpath(key)
  const root = await realpath(fileURLToPath(new URL('../../',import.meta.url)))
  if (!relative(root,path).startsWith('..'+sep) && !/^[A-Za-z]:/.test(relative(root,path)))
    throw new Error('Keep credentials outside checkout')
  const account = JSON.parse(await readFile(path,'utf8'))
  if (account.type !== 'service_account') throw new Error('Expected a service account')
  const iat = Math.floor(Date.now()/1000)
  const scope = [site && 'webmasters.readonly', property && 'analytics.readonly'].filter(Boolean)
    .map(s => 'https://www.googleapis.com/auth/'+s).join(' ')
  const value = [{alg:'RS256',typ:'JWT'}, {iss:account.client_email,scope,aud:oauth,iat,exp:iat+3600}]
    .map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
  const signature = createSign('RSA-SHA256').update(value).sign(account.private_key,'base64url')
  const {access_token} = await http(oauth,{method:'POST',body:new URLSearchParams({
    grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion:value+'.'+signature
  })})
  if (!access_token) throw new Error('OAuth failed')
  return (url,body) => http(url,{headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},
    ...(body ? {method:'POST',body:JSON.stringify(body)} : {})})
}

export function clean(value) {
  return /@|%40|(?:\d[\s().+-]*){7}/i.test(value) ? '[redacted]' : value.slice(0,180)
}
export function pathOf(value) {
  if (!value || value.startsWith('(')) return '(unknown)'
  const u = new URL(value,origin)
  if (!['jetcomachinery.com',host].includes(u.hostname)) return '(other host)'
  return clean(u.pathname.replace(/\/+$/,'')+'/')
}

export async function search(api, url, range, dimensions) {
  const rows = []
  for (let startRow=0; ; startRow+=25000) {
    const {rows: batch=[]} = await api(url,{...range,type:'web',dataState:'final',dimensions,
      rowLimit:25000,startRow,dimensionFilterGroups:[{filters:[{dimension:'page',operator:'includingRegex',
        expression:'^https://(www\\.)?jetcomachinery\\.com/'}]}]})
    for (const {keys,clicks,impressions,position} of batch) {
      const obj = Object.fromEntries(dimensions.map((d,i)=>[d,clean(keys[i])]))
      if (obj.page) obj.page = pathOf(obj.page)
      if (obj.device) obj.device = obj.device.toLowerCase()
      if (obj.country) obj.country = countries.get(obj.country.toUpperCase()) ?? obj.country.toUpperCase()
      rows.push({...obj,clicks,impressions,position})
    }
    if (batch.length<25000) return rows
  }
}

const events = ['product_inquiry_click','form_start','form_submit','contact_click','whatsapp_click','generate_lead']
export async function analytics(api, stream, range, dims, metrics, warnings) {
  const rows = []
  const filters = [{fieldName:'streamId',stringFilter:{matchType:'EXACT',value:stream}},
    {fieldName:'hostName',inListFilter:{values:[host,'jetcomachinery.com']}}]
  if (dims.includes('eventName')) filters.push({fieldName:'eventName',inListFilter:{values:events}})
  do {
    const result = await api('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{
      dateRanges:[range],dimensions:dims.map(name=>({name})),metrics:metrics.map(name=>({name})),
      dimensionFilter:{andGroup:{expressions:filters.map(filter=>({filter}))}},
      ...(dims.length ? {orderBys:dims.map(dimensionName=>({dimension:{dimensionName}}))} : {}),
      offset:String(rows.length),limit:'50000'
    })
    const m = result.metadata || {}
    if (m.subjectToThresholding || m.dataLossFromOtherRow || m.samplingMetadatas?.length)
      warnings.add('GA4 可能有阈值、合并行或抽样')
    for (const r of result.rows || []) {
      const obj = {}
      dims.forEach((name,i)=>{
        const v = r.dimensionValues[i].value
        if (['pagePath','landingPage'].includes(name)) obj.page = pathOf(v)
        else obj[({countryId:'country',deviceCategory:'device',sessionDefaultChannelGroup:'channel',
          'customEvent:product_id':'product'})[name] || name] = clean(v)
      })
      metrics.forEach((name,i)=>{ obj[name]=Number(r.metricValues[i].value) })
      rows.push(obj)
    }
    if (rows.length >= (result.rowCount || 0)) return rows
    if (!result.rows?.length) throw new Error('Incomplete GA4 data')
  } while (true)
}

async function collect(kind, api, stream, zone) {
  const warnings = new Set()
  const archive = (await readdir(out).catch(error=>{ if(error.code==='ENOENT') return []; throw error }))
    .filter(f=>/^(week|month)-\d{4}-\d\d-\d\d\.html$/.test(f)).sort().reverse()
  const report = {kind,archive,generated:new Date().toISOString(),targets,site,property,stream,zone,periods:[]}
  for (const range of periods(kind,zone)) {
    const data = {range}
    if (site) {
      const get = dims => search(api,consoleApi+encodeURIComponent(site)+'/searchAnalytics/query',range,dims)
      data.pages = await get(['page','country','device'])
      data.queries = await get(['query','page','country','device'])
      data.appearance = await get(['searchAppearance'])
    }
    if (stream) {
      const get = (dims,metrics) => analytics(api,stream,range,dims,metrics,warnings)
      const geo = ['countryId','deviceCategory']
      const traffic = ['landingPage',...geo,'sessionDefaultChannelGroup','sessionSource']
      data.users = (await get([],['totalUsers']))[0]?.totalUsers ?? 0
      data.sessions = await get(traffic,['sessions','engagedSessions','userEngagementDuration'])
      data.views = await get(['pagePath',...geo],['screenPageViews'])
      data.events = await get([...traffic,'eventName'],['eventCount'])
      if (process.env.JIEKE_PRODUCT_DIMENSION === '1') {
        data.products = await get(['customEvent:product_id',...geo,'eventName','sessionDefaultChannelGroup'],['eventCount'])
      } else warnings.add('产品事件维度未启用，仅有着陆归因')
    }
    report.periods.push(data)
  }
  report.warnings = [...warnings]
  const stem = kind+'-'+report.periods[0].range.endDate
  await mkdir(out,{recursive:true,mode:0o700})
  report.archive = [...new Set([stem+'.html', ...archive])]
  const html = render(report)
  for (const [name,content] of [[stem+'.json',JSON.stringify({...report, analysis:summarize(report)})],[stem+'.html',html],[kind+'.html',html]]) {
    const tmp = join(out,name+'.'+process.pid+'.tmp')
    await writeFile(tmp,content,{mode:0o600})
    await rename(tmp,join(out,name))
  }
  console.log(join(out,stem+'.html'))
}

async function main() {
  if (!key || !(site || property)) throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS and GSC_SITE_URL or GA4_PROPERTY_ID')
  if (site && ![origin,'sc-domain:jetcomachinery.com'].includes(site)) throw new Error('Unexpected GSC site')
  if (property && !/^\d+$/.test(property)) throw new Error('Numeric GA4_PROPERTY_ID required')
  const api = await authorize()
  if (site) {
    const info = await api(consoleApi+encodeURIComponent(site))
    if (info.siteUrl !== site || info.permissionLevel === 'siteUnverifiedUser') throw new Error('GSC access not verified')
  }
  let stream, zone='America/Los_Angeles'
  if (property) {
    const prop = await api(admin+property)
    const streams = await api(admin+property+'/dataStreams?pageSize=200')
    const matches = (streams.dataStreams||[]).filter(s=>s.webStreamData?.defaultUri &&
      [host,'jetcomachinery.com'].includes(new URL(s.webStreamData.defaultUri).hostname) &&
      (!process.env.GA4_STREAM_ID || s.name.split('/').pop() === process.env.GA4_STREAM_ID))
    if (prop.name !== 'properties/'+property || !prop.timeZone || matches.length !== 1 || streams.nextPageToken)
      throw new Error('Verify GA4 Property, timezone and unique GA4_STREAM_ID')
    stream = matches[0].name.split('/').pop()
    zone = prop.timeZone
  }
  for (const kind of ['week','month']) await collect(kind,api,stream,zone)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(err=>{
  console.error(err instanceof SyntaxError ? 'Invalid JSON' : err.message.split('\n')[0].slice(0,160))
  process.exitCode=1
})
