'use strict'
const $=s=>document.querySelector(s), set=(s,h)=>$(s).innerHTML=h
const E=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const I=n=>'<svg class="i" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[n]+'</svg>'
document.querySelectorAll('i[i]').forEach(e=>e.outerHTML=I(e.getAttribute('i')))
const base='https://moolgil-admin.pages.dev'
const storage={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},put(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}}
const pad=n=>('0'+n).slice(-2), fmt=n=>pad(Math.floor(n/60))+':'+pad(Math.round(n%60))
const clock=()=>new Date(Date.now()+32400000).toISOString(),today=()=>clock().slice(0,10)
const add=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
const asMin=s=>+s.slice(0,2)*60+ +s.slice(3,5),nowMin=()=>asMin(clock().slice(11,16))
const wd=d=>'일월화수목금토'[new Date(d).getUTCDay()],dateLabel=d=>+d.slice(5,7)+'월 '+ +d.slice(-2)+'일 ('+wd(d)+')'
const slug=x=>'/tide/'+x.id.replace(/^bada_/,'')+'/',zone={west:'서해',south:'남해',east:'동해',jeju:'제주'}
const cal=new KoreanLunarCalendar(),phase=d=>{
 const [y,m,n]=d.split('-').map(Number);cal.setSolarDate(y,m,n)
 const l=cal.getLunarCalendar(),w=p.region==='west',a=(l.day-(w?25:9)+30)%15
 return {name:w&&a===14?'무시':(w?a===13:a===14)?'조금':a+1+'물',lunar:'음력 '+l.month+'.'+l.day}
}
const modal=$('#modal'),catalog=fetch('/places.json').then(r=>r.json())
let db,p,date=today(),viewed=today(),saved=storage.get('mgFav',[]),days={},lines={},loading=new Map(),cache={},forecast=[],obs={},levels=[],warn,subPage='',generation=0,monthShown,clean=()=>{},hover=null,timer
const wanted=new URLSearchParams(location.search).get('date')
const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&add(d,0)===d&&Math.abs(Date.parse(d)-Date.parse(today()))<365*86400000
if(validDate(wanted))date=wanted
function toast(s){$('#msg').hidden=false;$('#msg').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('#msg').hidden=true,2600)}
function distance(a,b=p){let r=Math.PI/180;return 12742*Math.asin(Math.sqrt(Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2))}
function nearest(list,origin=p){return [...list].sort((a,b)=>distance(a,origin)-distance(b,origin))}
const val=(n,u,places=1)=>Number.isFinite(n)?Number(n.toFixed(places))+'<small>'+u+'</small>':'—'
const nav=(x,d=date)=>slug(x)+(d===today()?'':'?date='+d)
async function grab(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(14000)})
 if(!r.ok)throw Error('offline')
 return r.json()
}
function api(k,d=today(),fresh=false){
 const key=k+(['month','line','part'].includes(k)?d.slice(0,k==='month'?7:10):'')
 if(loading.has(key))return loading.get(key)
 if(!fresh&&cache[key]&&Date.now()-cache[key].at<({month:43200,line:43200,forecast:900,part:21600}[k]||180)*1000)return Promise.resolve(cache[key].value)
 const call=async()=>{
 let r
 if(k==='month'&&document.body.dataset.months?.split(',').includes(d.slice(0,7))){
 try{r=await grab('/tables/'+d.slice(0,7)+'/'+p.code+'.json')}catch{}
 }
 if(!r||!r.value)r=await grab(base+'/api/sea?k='+k+'&id='+p.id+'&d='+d)
 if(!r?.value)throw Error('empty')
 cache[key]=r;return r.value
 }
 const req=call().finally(()=>loading.delete(key));loading.set(key,req);return req
}
async function fetchMonth(d){
 if(cache["month"+d.slice(0,7)])return
 try{let r=await api('month',d);if(r.code===p.code)Object.assign(days,r.entries)}catch{}
}
function points(d){
 const arr=[-1,0,1].flatMap(j=>(days[add(d,j)]||[]).map(([t,h,hi])=>({t:asMin(t)+1440*j,h,hi})))
 return arr.sort((a,b)=>a.t-b.t)
}
function height(t,ev,line){
 if(line&&t<=1440){let a=Math.floor(t/10),b=t%10/10;if(Number.isFinite(line[a])&&Number.isFinite(line[a+1]??line[a]))return Math.round(line[a]*(1-b)+(line[a+1]??line[a])*b)}
 const i=ev.findIndex(x=>x.t>=t)
 if(i===0&&ev[0].t===t)return ev[0].h
 if(i<1)return null
 let a=ev[i-1],b=ev[i]
 return Math.round(a.h+(b.h-a.h)*(1-Math.cos(Math.PI*(t-a.t)/(b.t-a.t)))/2)
}
function hero(){
 const t=today(),min=nowMin(),ev=points(t),next=ev.find(e=>e.t>min),cm=height(min,ev,lines[t]),delta=next?.t-min
 $('#now').textContent=dateLabel(t)+'  '+clock().slice(11,16)+' 기준'
 const metric=(label,s)=>'<div><span>'+label+'</span><b>'+s+'</b></div>'
 set('#heroData',metric('오늘의 물때',phase(t).name)+metric('현재 예측 조위',val(cm,'cm',0)+(next?'<em>'+I(next.hi?'arrow-up-right':'arrow-down-right')+(next.hi?'밀물':'썰물')+'</em>':''))+metric(next?'다음 '+(next.hi?'만조':'간조'):'다음 물때',next?(next.t>1439?'<small>내일</small> ':'')+fmt(next.t%1440):'—')+metric('남은 시간',next?(delta>=60?Math.floor(delta/60)+'<small>시간</small> ':'')+delta%60+'<small>분</small>':'—'))
 $('#fav').classList.toggle('chosen',saved.includes(p.id));$('#fav').setAttribute('aria-pressed',saved.includes(p.id))
}
function daysUI(){
 const ph=phase(date)
 set('#day',date.slice(0,4)+'년 '+dateLabel(date)+' <small>'+ph.lunar+'</small>')
 set('#days',Array.from({length:7},(_,j)=>{
 let d=add(date,j-(date===today()?0:3))
 return '<button data-date="'+d+'" class="'+(d===date?'on':'')+'" aria-pressed="'+(d===date)+'"><span>'+(d===today()?'오늘':(+d.slice(-2)+' '+wd(d)))+'</span><b>'+phase(d).name+'</b></button>'
 }).join(''))
 const sun=calcSunTimes(new Date(date+'T12:00:00+09:00'),p.lat,p.lng)
 $('#sunDate').textContent=dateLabel(date)
 const start=asMin(sun.sunrise),end=asMin(sun.sunset),duration=end-start,part=(nowMin()-start)/duration
 set('#solar','<svg viewBox="0 0 300 80"><defs><linearGradient id="sunfill" x2="0" y2="1"><stop stop-color="#ffcf63" stop-opacity=".42"/><stop offset="1" stop-color="#fff4d4" stop-opacity=".03"/></linearGradient></defs><path d="M16 72 Q150 -49 284 72" fill="url(#sunfill)" stroke="#f6b13b" stroke-width="1.7" stroke-dasharray="4 4"/><path d="M0 72H300" stroke="#efd5a5"/><circle cx="16" cy="72" r="4" fill="#fe9934"/><circle cx="284" cy="72" r="4" fill="#fe9934"/>'+(date===today()&&part>0&&part<1?'<circle cx="'+(16+268*part)+'" cy="'+(72-242*part*(1-part))+'" r="8" fill="#ffb328"/>':'')+'</svg><div class="row"><b>'+I('sunrise')+sun.sunrise+'</b><span>낮 '+Math.floor(duration/60)+'시간 '+duration%60+'분</span><b>'+I('sunset')+sun.sunset+'</b></div>')
}
const eventName=hi=>hi?'만조':'간조'
function table(){
 const ev=days[date]||[]
 set('#events',ev.length?ev.map(([t,h,f])=>'<div class="'+(f?'high':'low')+'"><span>'+I(f?'arrow-up':'arrow-down')+eventName(f)+'</span><strong>'+t+'</strong><small>'+h+' cm</small></div>').join(''):'<p class="empty">이 날짜의 조석 예보가 없습니다. <a href="https://www.khoa.go.kr/swtc/main.do" target="_blank" rel="noopener">공식 예보 확인 ↗</a></p>')
 $('#caption').textContent='국립해양조사원 · '+p.station+' 기준항 ('+p.km+'km)'+(ev.length?' · '+(lines[date]?'10분 예측 조위':'고·저조 사이 보간 그래프'):'')
 const cell=(d,k)=>(days[d]||[]).filter(x=>x[2]===k).map(([t,h])=>t+' <small>'+h+'</small>').join('<br>')||'—'
 set('#weekList','<table><thead><tr><th>날짜</th><th>물때</th><th>만조 (cm)</th><th>간조 (cm)</th><th>일출 · 일몰</th></tr></thead><tbody>'+Array.from({length:7},(_,j)=>{
 const d=add(date,j),s=calcSunTimes(new Date(d+'T12:00+09:00'),p.lat,p.lng)
 return '<tr><td><button data-date="'+d+'">'+dateLabel(d)+'</button></td><td>'+phase(d).name+'</td><td class="high">'+cell(d,1)+'</td><td class="low">'+cell(d,0)+'</td><td>'+s.sunrise+' · '+s.sunset+'</td></tr>'
 }).join('')+'</tbody></table>')
 graph()
}
function graph(){
 const box=$('#plot'),ev=points(date)
 if(!days[date]?.length){box.innerHTML='';return}
 const w=Math.max(box.clientWidth,258),h=w<480?212:230,L=36,R=w-18,B=h-28,T=29
 const curve=lines[date],at=m=>height(m,ev,curve)
 const arr=Array.from({length:289},(_,i)=>[i*5,at(i*5)]).filter(a=>a[1]!=null)
 if(!arr.length){box.innerHTML='';return}
 const low=Math.min(...arr.map(a=>a[1])),high=Math.max(...arr.map(a=>a[1])),span=Math.max(high-low,1)
 const step=[1,2,5,10,20,25,50,100,150,200,250,300,400].find(n=>span/n<=4.2)||500
 const min=Math.floor(low/step)*step,max=Math.max(min+step,Math.ceil(high/step)*step)
 const X=m=>L+(R-L)*m/1440,Y=n=>B-(B-T)*(n-min)/(max-min)
 const path=arr.map(([t,v])=>X(t).toFixed(1)+','+Y(v).toFixed(1)).join(' L')
 let svg=`<svg viewBox="0 0 ${w} ${h}" aria-label="시간별 예측 조위 그래프" role="img"><defs><linearGradient id="seaFill" x2="0" y2="1"><stop stop-color="#36bafa" stop-opacity=".36"/><stop offset="1" stop-color="#0b83ff" stop-opacity=".025"/></linearGradient></defs>`
 for(let i=min;i<=max;i+=step)svg+=`<path d="M${L} ${Y(i)}H${R}" stroke="#dfe8f2" stroke-dasharray="3 4"/><text x="${L-8}" y="${Y(i)+4}" text-anchor="end">${i}</text>`
 for(let i=0;i<=24;i+=w<430?6:3)svg+=`<text x="${X(i*60)}" y="${h-6}" text-anchor="middle">${pad(i)}시</text>`
 svg+=`<path d="M${path} L${X(arr.at(-1)[0])},${B} L${X(arr[0][0])},${B}Z" fill="url(#seaFill)"/><path d="M${path}" fill="none" stroke="#087afa" stroke-width="2.8" stroke-linejoin="round"/>`
 for(const {t,h,hi} of ev.filter(e=>e.t>=0&&e.t<1440)){
 const color=hi?'#cb392b':'#005ed2'
 svg+=`<circle cx="${X(t)}" cy="${Y(at(t)??h)}" r="5.2" fill="${color}" stroke="white" stroke-width="2"/><text x="${Math.max(L+14,Math.min(X(t),R-16))}" y="${Y(at(t)??h)-11}" text-anchor="middle" style="fill:${color};font-weight:700">${h}</text>`
 }
 const m=hover??(date===today()?nowMin():null)
 if(m!=null&&at(m)!=null){
 const x=X(m),y=Y(at(m)),centre=Math.min(w-59,Math.max(60,x)),tag=hover==null?'현재':fmt(m)
 svg+=`<path d="M${x} 8V${B}" stroke="#07365b" stroke-dasharray="4 3"/><circle cx="${x}" cy="${y}" r="5" stroke="white" stroke-width="2" fill="#063657"/><g transform="translate(${centre} ${y<(B+T)/2?y+24:y-25})"><rect x="-52" y="-13" width="104" height="26" rx="8" fill="#0a3457"/><text text-anchor="middle" y="4" style="fill:white;font-weight:700">${tag} · ${at(m)}cm</text></g>`
 }
 box.innerHTML=svg+'</svg>'
 box.onpointermove=e=>{hover=Math.max(0,Math.min(1439,Math.round((e.clientX-box.getBoundingClientRect().left-L)*1440/(R-L))));graph()}
 box.onpointerleave=()=>{hover=null;graph()}
}
async function selectDay(d,go=false){
 if(!validDate(d)){toast('오늘 기준 1년 이내 날짜를 선택하세요.');return}
 const turn=++generation;date=d;hover=null
 if(go){history.replaceState({},'',location.pathname+(d===today()?'':'?date='+d));closeModal();$('#tide').scrollIntoView({block:'start'})}
 daysUI();weather()
 if(days[d])table();else{set('#events','조석 예보 조회 중');set('#plot','');set('#weekList','')}
 await fetchMonth(d)
 if(turn!==generation)return
 hero();table()
 if(add(d,6).slice(0,7)!==d.slice(0,7))fetchMonth(add(d,6)).then(()=>{if(turn===generation)table()})
 if(d===today()&&days[d])api('line',d).then(r=>{if(r.code===p.code){lines[d]=r.heights;hero();if(turn===generation)table()}}).catch(()=>{})
}
function wx(c,night){
 if(/🌧|🌦|⛈|☔/.test(c))return ['cloud-rain','비']
 if(/🌨|❄/.test(c))return ['cloud-snow','눈']
 if(/🌫/.test(c))return ['cloud-fog','안개']
 if(/☁/.test(c))return ['cloudy','흐림']
 if(/⛅|🌥|🌤/.test(c))return [night?'cloud-moon':'cloud-sun','구름 조금']
 if(!c)return ['thermometer','기온']
 return night?['moon-star','맑음']:['sun','맑음']
}
const late=s=>{let t=Date.parse(String(s).replace(' ','T')+'+09:00');return !Number.isFinite(t)||Date.now()-t>1200000}
const tm=s=>String(s||'').replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/,'$1-$2-$3 $4:$5').slice(5,16)
function weather(){
 const hr=clock().slice(0,13),cur=forecast.find(r=>r[0].startsWith(hr)),a=obs.aws?.[0],b=obs.wave||obs.buoy,temp=obs.temp,st=nearest(levels)[0]
 const recent=x=>{let t=x?.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/,'$1-$2-$3 $4:$5');return t&&Math.abs(Date.now()-Date.parse(t.slice(0,16).replace(' ','T')+':00+09:00'))<7200000}
 const sun=calcSunTimes(new Date(today()+'T12:00+09:00'),p.lat,p.lng)
 const [icon,sky]=wx(cur?.[8],nowMin()<asMin(sun.sunrise)||nowMin()>asMin(sun.sunset))
 const pair=(ico,n,v)=>'<div class="pair">'+I(ico)+'<span>'+n+'</span><b>'+v+'</b></div>'
 const actualTemp=recent(temp?.updated_at)?temp.surface_temp_c:recent(b?.tm)?b.water_temp:null
 const actualWave=recent(b?.tm)?b.wave:null
 const aws=recent(a?.tm)?a:null
 set('#weatherNow','<div class="sky">'+I(icon)+'<div><strong>'+val(aws?.temp??cur?.[1],'°C')+'</strong><span>'+sky+'</span><p>'+(aws?'기온 '+E(aws.name)+' 관측 · '+tm(a.tm).slice(6):cur?'시간별 예보 · '+cur[0].slice(11,16):'현재 자료 확인 중')+'</p></div></div>'+
 pair('thermometer','수온 '+(actualTemp==null?'예보':'관측'),val(actualTemp??cur?.[7],'°C'))+pair('waves','파고 '+(actualWave==null?'예보':'관측'),val(actualWave??cur?.[5],'m',2))+pair('wind','바람 예보',E(cur?.[3])+' '+val(cur?.[2],'m/s'))+pair('droplet','강수 확률',val(cur?.[4],'%',0)))
 $('#forecastDate').textContent=dateLabel(date)
 const hours=forecast.filter(r=>r[0].slice(0,10)===date&&(date!==today()||r[0].slice(0,13)>=hr))
 const tr=(label,fn)=>'<tr><th>'+label+'</th>'+hours.map(r=>'<td>'+fn(r)+'</td>').join('')+'</tr>'
 set('#forecast',hours.length?'<table><tbody>'+tr('시간',r=>r[0].slice(11,13)+'시')+tr('날씨',r=>{const [i,t]=wx(r[8],+r[0].slice(11,13)<7||+r[0].slice(11,13)>17);return '<span title="'+t+'">'+I(i)+'</span>'})+tr('기온',r=>val(r[1],'°'))+tr('강수',r=>val(r[4],'%'))+tr('풍속',r=>val(r[2],'m/s'))+tr('풍향',r=>E(r[3])||'—')+tr('파고',r=>val(r[5],'m',2))+tr('주기',r=>val(r[6],'초'))+tr('수온',r=>val(r[7],'°'))+'</tbody></table>':'<p class="empty">'+(forecast.length?'선택일은 현재 예보 제공 범위 밖입니다.':'예보 자료를 기다리고 있습니다.')+'</p>')
 $('#model').textContent=hours.length?'제공 자료 · '+[...new Set(hours.map(r=>r[10]==='open_meteo'?'Open-Meteo':r[10]==='kma_short'?'기상청 단기예보':r[10]==='kma_mid'?'기상청 중기예보':'해상 예보'))].join(' / ')+' · 좌우로 넘겨 보세요.':''
 const line=(n,v,t)=>'<div class="measure"><div>'+E(n)+'<strong>'+v+'</strong></div><span>'+E(t)+'</span></div>'
 set('#obs',(st&&distance(st)<90?line(st.name+' 조위',val(st.cm,'cm'),tm(st.tm)+' 관측 · '+distance(st).toFixed(1)+'km'+(late(st.tm)?' · 갱신 지연':'')):'')+(b?line(b.name+' 부이 파고',val(b.wave,'m',2),tm(b.tm)+' 관측 · '+b.dist_km+'km'+(recent(b.tm)?'':' · 지난 관측')):'')+(temp?line(temp.station_name+' 표층수온',val(temp.surface_temp_c,'°C'),E(String(temp.updated_at||'').slice(0,16))+' 관측 · '+temp.distance_km+'km'+(recent(temp.updated_at)?'':' · 지난 관측')):'')||'<p class="empty">근처 관측값이 없습니다.</p>')
}
async function refresh(fresh=true){
 $('#refreshTime').textContent='조회 중'
 let ok=0
 await Promise.all(['forecast','obs','level','warn'].map(async k=>{
 try{
 const v=await api(k,today(),fresh)
 if(k==='forecast')forecast=v
 if(k==='obs')obs=v
 if(k==='level')levels=v
 if(k==='warn'){warn=v
 const alerts=v.items.filter(s=>/풍랑|강풍|태풍|해일/.test(s)).sort((a,b)=>+b.includes('풍랑')- +a.includes('풍랑'))
 $('#brief').textContent=(v.ty?'태풍 발표 · ':'')+(alerts.length?alerts.map(a=>a.split(':')[0].trim()).join(' · ')+'  —  전국 발효 해역 확인  '+(v.at||''):'전국 특보와 태풍 현황을 확인하세요.')
 }else{weather();ok++}
 }catch{}
 }))
 $('#refreshTime').textContent=ok?clock().slice(11,16)+' 조회':'다시 시도'
 if(!forecast.length){set('#forecast','<button class="mini" data-act="refresh">예보 다시 불러오기</button>');if(!obs.aws?.length)$('#weatherNow p').textContent='현재 자료 미수신'}
}


function openBox(id,title,html,wide=false){
 clean();clean=()=>{};subPage=id
 $('#dialogTitle').textContent=title;modal.className=wide?'wide':''
 set('#panel',html);if(!modal.open)modal.showModal();$('#panel').scrollTop=0
}
function closeModal(){if(modal.open)modal.close()}
modal.onclose=()=>{clean();clean=()=>{};subPage=''}
modal.onclick=e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left||e.target===modal&&e.clientY<modal.getBoundingClientRect().top)closeModal()}
const locRow=x=>'<a class="location" data-act="region" href="'+nav(x)+'"><span><b>'+E(x.name)+'</b><small>'+E([zone[x.region],x.province,x.city].filter(Boolean).join(' · '))+'</small></span>'+(saved.includes(x.id)?I('star'):'')+I('chevron-right')+'</a>'
const first=['인천','부산','제주','태안','여수','통영','속초항','대천항','포항','목포항']
const cho='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
function matches(x,q){
 const str=[x.name,x.alt,x.city,x.province,zone[x.region],x.desc,x.station,x.name+'항'].filter(Boolean).join('|').replaceAll(' ','').toLowerCase()
 return str.includes(q)||[...str].map(ch=>cho[Math.floor((ch.charCodeAt()-44032)/588)]||ch).join('').includes(q)
}
function search(savedOnly=false){
 openBox('search','전국 지점 찾기','<div class="find">'+I('search')+'<input id="q" data-clarity-mask="true" type="search" autocomplete="off" placeholder="지역명, 초성, 항구, 섬 검색" aria-label="지점 검색"><button data-act="gps" class="quiet">'+I('locate-fixed')+'내 주변</button></div><div class="filters"></div><div class="sub" id="n"></div><div id="results"></div>')
 let filter=savedOnly?'saved':'all',order=null,limit=50
 function show(){
 const q=$('#q').value.trim().toLowerCase().replaceAll(' ','')
 const choices={all:'전체',...zone,saved:'즐겨찾기'}
 set('.filters',Object.entries(choices).map(([k,v])=>'<button data-filter="'+k+'" class="'+(k===filter?'on':'')+'">'+v+'</button>').join(''))
 let list=(order||db).filter(x=>(filter==='all'||filter===x.region||filter==='saved'&&saved.includes(x.id))&&(!q||matches(x,q)))
 if(!order)list.sort((a,b)=>{
 const score=x=>x.name===q?-9:x.name+'항'===q?-8:q&&x.name.startsWith(q)?-5:first.includes(x.name)?first.indexOf(x.name):20
 return score(a)-score(b)||a.name.localeCompare(b.name,'ko')
 })
 $('#n').textContent=(order?'가까운 순 · ':'')+list.length.toLocaleString('ko')+'곳'
 set('#results',list.slice(0,limit).map(locRow).join('')+(list.length>limit?'<button class="mini more">더 보기</button>':'')||'<p class="empty">'+(filter==='saved'?'지점 이름 옆 별을 눌러 저장하세요.':'다른 지역명으로 검색해 보세요.')+'</p>')
 }
 $('#q').oninput=()=>{limit=50;show()};$('#q').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#results a')?.click()}
 $('#panel').onclick=e=>{
 const t=e.target.closest('button')
 if(!t)return
 if(t.dataset.filter){filter=t.dataset.filter;limit=50;show()}
 if(t.matches('.more')){limit+=60;show()}
 if(t.dataset.act==='gps'){
 $('#n').textContent='기기에서 가까운 지점을 찾는 중'
 const fail=()=>{if($('#n'))$('#n').textContent='위치를 확인할 수 없습니다. 지역명을 입력해 주세요.'}
 if(!navigator.geolocation)return fail()
 navigator.geolocation.getCurrentPosition(g=>{if(!$('#q'))return;order=nearest(db,{lat:g.coords.latitude,lng:g.coords.longitude});filter='all';$('#q').value='';show()},fail,{timeout:7000})
 }
 }
 clean=()=>{$('#panel').onclick=null}
 show();$('#q').focus()
}
async function calendar(d){
 monthShown=d.slice(0,7)+'-01'
 const firstDay=monthShown
 openBox('cal','물때 달력','<div class="row"><button data-act="pm" aria-label="이전 달" class="icon">'+I('chevron-left')+'</button><strong>'+firstDay.slice(0,4)+'년 '+Number(firstDay.slice(5,7))+'월 · '+E(p.name)+'</strong><button data-act="nm" aria-label="다음 달" class="icon">'+I('chevron-right')+'</button></div><div id="grid"></div><p class="caption">날짜를 누르면 상세 물때표를 봅니다. 빨간색은 첫 만조, 파란색은 첫 간조입니다.</p>',true)
 function draw(){
 const count=new Date(Date.UTC(+firstDay.slice(0,4),+firstDay.slice(5,7),0)).getUTCDate()
 let html=[...'일월화수목금토'].map(c=>'<b>'+c+'</b>').join('')+'<i></i>'.repeat(new Date(firstDay).getUTCDay())
 for(let i=0;i<count;i++){
 const d=add(firstDay,i),ev=days[d]||[]
 html+='<button data-date="'+d+'" class="'+(d===date?'sel':d===today()?'td':'')+'"><b>'+(i+1)+'</b><span>'+phase(d).name+'</span><small class="high">'+(ev.find(x=>x[2])?.[0]||'—')+'</small><small class="low">'+(ev.find(x=>!x[2])?.[0]||'—')+'</small></button>'
 }
 set('#grid',html)
 }
 draw();await fetchMonth(firstDay);if(subPage==='cal'&&monthShown===firstDay)draw()
}
function script(url){return new Promise((resolve,reject)=>{let s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=reject;document.head.append(s)})}
async function mapBox(){
 openBox('map','낚시 포인트 지도','<div class="row"><label><input id="famous" type="checkbox"> 앱 추천 지점만</label><span class="sub" id="mapCount"></span></div><div id="map"></div><p class="caption">점을 눌러 지점 정보와 물때표를 보세요. 지도에서 보이는 지점은 물길 앱에 등록된 위치입니다. 낚시 허용 여부와 출입 제한은 현장에서 확인하세요.</p>',true)
 if(!window.L){const css=document.createElement('link');css.rel='stylesheet';css.href='/leaflet.css';document.head.append(css);await script('/leaflet.js')}
 if(!$('#map'))return
 const map=L.map('map',{preferCanvas:true,minZoom:6,maxZoom:18}).setView([p.lat,p.lng],10)
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map)
 const group=L.layerGroup().addTo(map)
 function pins(){
 group.clearLayers()
 const list=db.filter(x=>!$('#famous').checked||x.f)
 $('#mapCount').textContent='전국 '+list.length.toLocaleString()+'곳'
 for(const x of list){
 const active=x.id===p.id
 const pin=L.circleMarker([x.lat,x.lng],{color:'white',weight:1.8,radius:active?10:x.f?7:5,fillColor:active?'#ff5847':x.f?'#0072f0':'#218c9a',fillOpacity:1}).addTo(group)
 pin.bindPopup('<b>'+E(x.name)+'</b><br>'+E(x.desc||x.province)+'<br><a data-act="region" href="'+nav(x)+'">물때표 보기 →</a>')
 if(active)pin.openPopup()
 }
 }
 $('#famous').onchange=pins;pins();clean=()=>map.remove()
}
async function cameras(){
 openBox('cam','실시간 바다 CCTV','<div id="film"></div><div id="camInfo" role="status"></div><div id="cameraList"></div>',true)
 const cams=nearest(await grab('/cameras.json'))
 const fog=cams.findIndex(c=>c.kind==='안개'&&distance(c)<distance(cams[0])+2);if(fog>0)cams.unshift(...cams.splice(fog,1))
 if(!$('#film'))return
 let hls,int,serial=0
 const stop=()=>{serial++;clearInterval(int);hls?.destroy();hls=null;const v=$('#film video');if(v){v.pause();v.removeAttribute('src');v.load()}}
 clean=stop
 set('#cameraList',cams.map((c,i)=>'<button data-cam="'+i+'">'+E(c.name)+'<small>'+(c.snap?'갱신 사진':'실시간')+' · '+distance(c).toFixed(1)+'km</small></button>').join(''))
 async function play(i){
 stop();let current=serial
 const c=cams[i]
 document.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('on',+b.dataset.cam===i))
 const state=s=>{if(current===serial)$('#camInfo').textContent=c.name+' · '+s}
 const fail=()=>state('영상 수신이 어렵습니다. 다른 지점을 선택하세요.')
 state('연결 중')
 if(c.snap){
 set('#film','<img alt="'+E(c.name)+'">')
 const shot=()=>{if(document.hidden)return;let pic=new Image();pic.onload=()=>{if(current!==serial)return;$('#film img').src=pic.src;state('해양수산부 연안포털 · 사진 수신 '+clock().slice(11,19))};pic.onerror=fail;pic.src='https://coast.mof.go.kr/serviceGateway.jsp?http://10.176.62.134:9001/tilemapApi.do?url=http://220.95.232.18:8080/img/'+c.snap+'.jpg?'+Date.now()}
 shot();int=setInterval(shot,6000);return
 }
 set('#film','<video controls muted playsinline autoplay></video>')
 const v=$('#film video');v.onplaying=()=>state('국립해양조사원 · '+c.kind+' 관측 실시간 영상');v.onerror=fail
 if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=c.stream;return}
 if(!window.Hls)await script('/hls.js')
 if(current!==serial)return
 if(!Hls.isSupported())return fail()
 hls=new Hls({maxBufferLength:12});hls.loadSource(c.stream);hls.attachMedia(v);hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)fail()})
 }
 $('#cameraList').onclick=e=>{const b=e.target.closest('[data-cam]');if(b)play(+b.dataset.cam)}
 await play(0)
}
async function part(d){
 if(!validDate(d)){if($('#partDate'))$('#partDate').value=date;toast('오늘 기준 1년 이내 날짜를 선택하세요.');return}
 openBox('part','바다갈라짐 예보','<div class="row"><input id="partDate" type="date" aria-label="갈라짐 예보 날짜" value="'+d+'"><a class="quiet" href="https://www.khoa.go.kr/kcom/cnt/selectContentsPage.do?cntId=31201000" target="_blank" rel="noopener">국립해양조사원 ↗</a></div><p class="safety">예보 시각은 바람과 파랑에 따라 달라집니다. 현장 통제와 복귀 시각을 먼저 확인하세요.</p><div id="partList">자료 조회 중</div>')
 $('#partDate').onchange=e=>part(e.target.value)
 const list=await api('part',d).catch(()=>[])
 if($('#partDate')?.value!==d)return
 set('#partList',list.map(x=>'<div class="pass"><b>'+E(x.name)+'</b><span>'+E(x.period||'자료 없음').replaceAll('\n','<br>')+'</span></div>').join('')||'이 날짜는 국립해양조사원 원문에서 확인하세요.')
}
function warnings(){
 openBox('warn','기상특보 · 태풍','<div class="tools"><a class="mini" href="https://www.weather.go.kr/w/special-report/overall.do" target="_blank" rel="noopener">특보 원문 ↗</a><a class="mini" href="https://www.weather.go.kr/w/typhoon/ko/weather/typhoon_02.jsp" target="_blank" rel="noopener">태풍 경로 · 통보문 ↗</a><a class="quiet" href="https://www.weather.go.kr/kma/guide/copyright.jsp" target="_blank" rel="noopener">기상청 저작권 정책</a></div><p class="safety">'+(warn?.ty!=null&&warn?.td!=null?'기상청 발표 목록 · 태풍 '+warn.ty+'건 / 열대저압부 '+warn.td+'건':'태풍 현황은 기상청 통보문을 확인하세요.')+'</p><p class="sub">'+E(warn?.at||'')+' 발표 기준 · 전국</p>'+(warn?.items?.map(s=>'<article><h3>'+E(s.split(':')[0])+'</h3>'+E(s.split(':').slice(1).join(':')||s)+'</article>').join('')||'특보 수신 정보가 부족합니다. 기상청 원문을 확인하세요.'))
}
function levelBox(){
 openBox('level','전국 조위 관측','<a class="quiet" target="_blank" rel="noopener" href="https://www.khoa.go.kr/hightide/">국립해양조사원 실시간 고조정보 ↗</a><p>관측소별 마지막 수신값 · 가까운 순</p>'+(nearest(levels).map(x=>'<div class="pass"><b>'+E(x.name)+'</b><span>'+E(tm(x.tm))+' · '+E(x.cm)+' cm'+(late(x.tm)?' · 갱신 지연':'')+'</span></div>').join('')||'조회된 관측값이 없습니다.'))
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,a')
 if(!b)return
 if(b.dataset.date){selectDay(b.dataset.date,true);return}
 if(b.hash==='#weather'||b.hash==='#tide')document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a===b))
 const a=b.dataset.act
 if(a==='close')return closeModal()
 if(!p)return
 try{
 switch(a){
 case 'search':search();break
 case 'saved':search(true);break
 case 'star':saved=saved.includes(p.id)?saved.filter(i=>i!==p.id):[p.id,...saved];storage.put('mgFav',saved);hero();toast(saved.includes(p.id)?'즐겨찾기에 저장했습니다.':'즐겨찾기에서 지웠습니다.');break
 case 'share':{let url=new URL(nav(p),location.origin).href;if(navigator.share)await navigator.share({title:p.name+' 물때표',url});else{await navigator.clipboard.writeText(url);toast('물때표 주소를 복사했습니다.')}break}
 case 'prev':case 'next':case 'today':selectDay(a==='today'?today():add(date,a==='prev'?-1:1),true);break
 case 'cal':calendar(date);break
 case 'pm':case 'nm':{const d=add(monthShown,a==='pm'?-1:32);if(validDate(d))calendar(d);else toast('지원 범위를 벗어났습니다.');break}
 case 'map':await mapBox();break
 case 'cam':await cameras();break
 case 'warn':warnings();break
 case 'refresh':await refresh();break
 case 'level':levelBox();break
 case 'part':await part(date);break
 }
 }catch(err){if(err.name!=='AbortError')toast('연결을 확인한 후 다시 시도하세요.')}
})
document.addEventListener('keydown',e=>{if(e.key==='/'&&!modal.open&&p){e.preventDefault();search()}})
catalog.then(list=>{
 db=list;p=db.find(x=>x.id===document.body.dataset.loc)
 set('#near',nearest(db.filter(x=>x!==p)).slice(0,4).map(x=>'<a class="location" data-act="region" href="'+nav(x)+'"><b>'+E(x.name)+'</b><span class="sub">'+distance(x).toFixed(1)+'km</span>'+I('chevron-right')+'</a>').join(''))
 hero();selectDay(date);if(date!==today())fetchMonth(today()).then(hero);refresh(false)
 new ResizeObserver(()=>graph()).observe($('#plot'))
 setInterval(()=>{if(document.hidden)return;if(viewed!==today()){if(date===viewed)selectDay(today());viewed=today();fetchMonth(viewed).then(hero)}hero();graph()},30000)
 setInterval(()=>{if(!document.hidden)refresh()},300000)
}).catch(()=>set('#heroData','<button onclick="location.reload()">지점 목록 다시 불러오기</button>'))
