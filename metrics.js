(()=>{
const box=document.getElementById('analyticsChoice')
function showChoice(on){
 document.getElementById('analyticsState').textContent=on?'허용 중':'꺼짐'
 for(const b of box.querySelectorAll('[data-consent]'))b.setAttribute('aria-pressed',String((b.dataset.consent==='yes')===on))
}
let active=false,mark=0,total=0,max=0,id,ref,camp='',vp
const real=/^(www\.)?moolgil\.com$/.test(location.hostname)
const ga='G-VZPWL6JVM2',pid='zvkd06kmui',ep='https://moolgil-admin.pages.dev/api/hit'
function store(name){try{return window[name]}catch{return null}}
const local=store('localStorage'),session=store('sessionStorage')
const get=(s,k)=>{try{return s.getItem(k)}catch{return null}}
const put=(s,k,v)=>{try{s.setItem(k,v)}catch{}}
const url=new URL(location.href)
const cleanUrl=location.origin+location.pathname
function load(src){const s=document.createElement('script');s.src=src;s.async=true;document.head.append(s)}
function elapsed(){
 if(mark){total+=performance.now()-mark;mark=0}
 if(!document.hidden)mark=performance.now()
 return Math.round(total/1000)
}
function hit(k,l='',t=''){
 if(!active)return
 const payload={v:2,k,p:location.pathname,l,t,r:ref,u:camp,sid:id,visit:vp,sec:elapsed(),pct:max}
 put(session,'mgActive',Date.now())
 if(!real)return
 const body=JSON.stringify(payload)
 if(!navigator.sendBeacon?.(ep,body))fetch(ep,{body,keepalive:true,method:'POST',mode:'no-cors'}).catch(()=>{})
}
function start(){
 if(active)return
 active=true;mark=document.hidden?0:performance.now()
 const random=()=>crypto.randomUUID().replaceAll('-','').slice(0,18)
 const resume=Date.now()-Number(get(session,'mgActive'))<1800000
 id=resume&&get(session,'mgSession')||random();vp=random()
 put(session,'mgSession',id)
 try{ref=new URL(document.referrer).hostname}catch{ref=''}
 const internal=['moolgil.com','www.moolgil.com'].includes(ref)
 if(internal&&resume)ref=get(session,'mgRef')||''
 if(internal&&!resume)ref=''
 const tags=new URLSearchParams()
 for(let key of ['utm_source','utm_medium','utm_campaign']){
 const value=url.searchParams.get(key)
 if(value&&/^[A-Za-z0-9_-]{1,48}$/.test(value)&&!/\d{8}/.test(value))tags.set(key,value)
 }
 camp=tags.toString()||(internal&&resume?get(session,'mgCamp')||'':'')
 put(session,'mgRef',ref);put(session,'mgCamp',camp)
 if(real){
 window.dataLayer=window.dataLayer||[]
 window.gtag=function(){dataLayer.push(arguments)}
 gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'})
 gtag('js',new Date())
 gtag('config',ga,{allow_google_signals:false,allow_ad_personalization_signals:false,page_location:cleanUrl+(camp?'?'+camp:''),page_referrer:ref?'https://'+ref+'/':''})
 load('https://www.googletagmanager.com/gtag/js?id='+ga)
 window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)}
 clarity('consentv2',{ad_Storage:'denied',analytics_Storage:'granted'})
 clarity('set','station',document.body.dataset.loc)
 load('https://www.clarity.ms/tag/'+pid)
 }
 hit('view')
}
function stop(){
 active=false
 window.clarity?.('consentv2',{ad_Storage:'denied',analytics_Storage:'denied'})
 window.gtag?.('consent','update',{analytics_storage:'denied'})
 for(const k of ['mgActive','mgSession','mgRef','mgCamp'])try{session.removeItem(k)}catch{}
 document.cookie.split(';').map(v=>v.split('=')[0].trim()).filter(k=>/^(_ga|_clck|_clsk)/.test(k)).forEach(k=>{for(const d of ['',';domain=moolgil.com'])document.cookie=k+'=;max-age=0;path=/'+d})
}
const labels={stationPrev:'해도 이전 날 물때',stationNext:'해도 다음 날 물때',stations:'지도에서 지점 선택',stationMode:'지점 선택 전환',stationZoom:'지점 묶음 확대',stationPick:'해도 지점 확인',chart:'해도',chartMode:'해도 전환',camMode:'CCTV 지도 전환',fishMode:'낚시 지점 전환',national:'전국 지도',homeMap:'선택 지점으로',closeFeed:'영상 닫기',app:'앱 다운로드',contact:'문의하기',search:'지역 검색',region:'지점 선택',saved:'즐겨찾기 목록',star:'즐겨찾기 변경',cal:'물때 달력',cam:'바다 CCTV',map:'낚시 지도',part:'바다갈라짐',warn:'기상특보',level:'조위 관측',refresh:'관측 갱신',share:'공유',today:'오늘',next:'다음 날',prev:'이전 날',pm:'이전 달',nm:'다음 달',gps:'내 주변',close:'창 닫기'}
document.addEventListener('click',e=>{
 const b=e.target.closest('a,button')
 if(!b)return
 if(b.dataset.consent){
 const accept=b.dataset.consent==='yes'
 put(local,'mgAnalytics2',accept?'yes':'no');showChoice(accept);box.open=false
 if(accept)start();else if(active){stop();location.reload()}
 return
 }
 if(!active)return
 const k=b.dataset.act||(b.dataset.date?'select_day':b.dataset.filter?'filter_region':b.dataset.cam?'camera_select':b.hash==='#tide'?'tide':b.hash==='#weather'?'weather':b.href?.includes('/tide/')?'region':b.href?'link':'button')
 const t=b.href&&b.protocol==='https:'?(b.origin===location.origin?b.pathname+b.hash:b.hostname):''
 const l=labels[k]||({select_day:'날짜 선택',filter_region:'해역 필터',camera_select:'카메라 선택',weather:'바다날씨',tide:'물때표',link:'바로가기',button:'일반 버튼'})[k]||'기타'
 hit('click',l,t)
 const event=k==='app'?'store_click':k==='contact'?'contact_click':'mg_'+k
 window.gtag?.('event',event,{button_label:l,station_id:document.body.dataset.loc})
 window.clarity?.('event',event)
},true)
document.addEventListener('change',ev=>{
 if(!active||!ev.target.matches('#jumpCam,.monitor select')||ev.target.value==='')return
 hit('click','카메라 선택')
 window.gtag?.('event','mg_camera_select',{station_id:document.body.dataset.loc})
 window.clarity?.('event','mg_camera_select')
})
addEventListener('scroll',()=>{
 if(!active)return
 const pc=Math.min(100,Math.round((scrollY+innerHeight)*100/document.documentElement.scrollHeight))
 if(Math.floor(pc/25)>Math.floor(max/25)){window.gtag?.('event','mg_depth',{percent:Math.floor(pc/25)*25});max=pc;hit('pulse')}
 max=Math.max(max,pc)
},{passive:true})
setInterval(()=>{if(active&&!document.hidden)hit('pulse')},60000)
document.addEventListener('visibilitychange',()=>{if(active){if(document.hidden)hit('leave');else elapsed()}})
addEventListener('pagehide',()=>{if(!document.hidden)hit('leave')})
addEventListener('storage',e=>{if(e.key==='mgAnalytics2'&&e.newValue==='no'&&active){stop();location.reload()}})
const pref=get(local,'mgAnalytics2')
showChoice(pref==='yes')
if(pref==='yes')start()
})()
