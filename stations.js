'use strict'
// Group by screen distance at each scale. Keep actual station IDs, including
// stations with identical names or coordinates. No requests on pan or zoom.
function stationGroups(projected,scale,radius=43){
 const buckets=new Map(),out=[]
 for(const dot of projected){
  const x=dot.x*scale,y=dot.y*scale,i=Math.floor(x/radius),j=Math.floor(y/radius)
  let best,d2=radius*radius
  for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
   for(const g of buckets.get(u+','+v)||[]){
    const d=(x-g.x)**2+(y-g.y)**2
    if(d<d2){best=g;d2=d}
   }
  }
  if(best){best.items.push(dot.site);continue}
  const group={x,y,items:[dot.site]},key=i+','+j
  if(!buckets.has(key))buckets.set(key,[])
  buckets.get(key).push(group);out.push(group)
 }
 return out
}
function stationArea(site){
 return [site.province,site.city,zone[site.region]].filter(Boolean).join(' · ')
}
function stationMatches(list,value){
 const q=value.toLowerCase().replace(/\s+/g,'')
 const score=x=>x.name.replaceAll(' ','')===q?0:x.alt===q?1:x.name.startsWith(q)?2:x.f?3:4
 return list.filter(x=>matches(x,q)).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name,'ko'))
}
function stationNation(map){
 const region=document.querySelector('script[data-nation]').dataset.nation.split(',').map(Number)
 const size=map.getSize(),view=stationFrame(region,size.x,size.y)
 map.setView(map.unproject(L.point(...view.center),13),view.zoom,{animate:false})
}
function stationPicker(map){
 const layer=L.layerGroup(),search=$('#stationQuery'),results=$('#stationResults')
 const ll=s=>[s.lat,s.lng]
 const total=db.length.toLocaleString('ko-KR')
 let enabled=false,projected,displayed=[],lastZoom=-1,groups=[],pinned=false
 const count=$('#stationTotal')
 count.textContent='전국 '+total+'곳'
 const names=new Set(),duplicates=new Set()
 for(const site of db){
  const key=site.name+stationArea(site)
  if(names.has(key))duplicates.add(key)
  names.add(key)
 }
 const area=s=>duplicates.has(s.name+stationArea(s))?s.station+' 기준 · '+zone[s.region]:stationArea(s)
 const label=s=>E(s.name)+' · '+E(area(s))
 function closeResults(){
  results.hidden=true;search.setAttribute('aria-expanded','false')
 }
 function showResults(){
  const q=search.value.trim()
  if(!q){closeResults();return}
  const found=stationMatches(db,q)
  displayed=found.slice(0,30)
  results.innerHTML=displayed.map((s,i)=>'<button type="button" data-act="stationPick" data-place="'+i+'"><b>'+E(s.name)+'</b><small>'+E(area(s))+'</small></button>').join('')+
   (found.length>displayed.length?'<p>'+found.length.toLocaleString('ko-KR')+'곳 중 상위 30곳 · 검색어를 더 입력하세요.</p>':!found.length?'<p>일치하는 지점이 없습니다.</p>':'')
  results.hidden=false;search.setAttribute('aria-expanded','true')
 }
 function selectSearch(s){
  if(!s)return
  closeResults();search.blur();search.value=''
  map.closePopup()
  map.setView(ll(s),13,{animate:false})
  openSite(s)
 }
 search.oninput=showResults;search.onfocus=showResults
 results.onclick=e=>{
  const b=e.target.closest('[data-place]')
  if(b)selectSearch(displayed[Number(b.dataset.place)])
 }
 $('#stationFind').onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'&&!results.hidden){e.preventDefault();closeResults();search.focus();closeResults();return}
  const i=e.target.dataset.place==null?-1:Number(e.target.dataset.place)
  if(e.key==='Enter'&&i<0&&!results.hidden){e.preventDefault();selectSearch(displayed[0])}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault()
   if(results.hidden)showResults()
   if(results.hidden)return
   const next=i+(e.key==='ArrowUp'?-1:1)
   if(next<0)search.focus()
   else results.querySelector('[data-place="'+next+'"]')?.focus()
  }
 }
 // A software keyboard, window blur or map reflow must not dismiss the search.
 const field=$('#stationFind'),panel=$('#panel')
 const dismiss=e=>{if(!field.contains(e.target))closeResults()}
 panel.addEventListener('pointerdown',dismiss,true)
 panel.addEventListener('focusin',dismiss)
 map.once('unload',()=>{
  panel.removeEventListener('pointerdown',dismiss,true)
  panel.removeEventListener('focusin',dismiss)
 })
 function popup(at,node){
  const width=Math.min(node.className==='stationCard'?388:312,map.getSize().x-36)
  L.popup({className:'stationPop',minWidth:width,maxWidth:width,offset:[0,-10],autoPanPadding:[10,15]})
    .setLatLng(at).setContent(node).openOn(map)
 }
 // Keep the selected day when comparing stations in this map, without changing the page behind it.
 let selectedDay=date
 function openSite(s){
  closeResults();pinned=false
  const wrap=document.createElement('div')
  wrap.className='stationCard'
  wrap.innerHTML='<h3>'+E(s.name)+'</h3><small>'+E(stationArea(s))+'</small>'+
   '<div class="pickDay"><b aria-live="polite"></b><span>'+E(s.station)+' 기준</span></div>'+
   '<div class="pickStrip">'+
   '<button type="button" data-act="stationPrev" aria-label="이전 날 물때" title="이전 날 물때">'+I('chevron-left')+'</button>'+
   '<div class="pickTides" aria-live="polite"></div>'+
   '<button type="button" data-act="stationNext" aria-label="다음 날 물때" title="다음 날 물때">'+I('chevron-right')+'</button></div>'+
   '<div class="pickWeather"></div>'+
   '<div class="pickActions"><a data-act="region">물때표 보기</a><a data-act="region">수온 · 날씨</a></div>'
  const prev=wrap.querySelector('[data-act="stationPrev"]'),next=wrap.querySelector('[data-act="stationNext"]')
  const times=wrap.querySelector('.pickTides'),weather=wrap.querySelector('.pickWeather')
  const [tideLink,weatherLink]=wrap.querySelectorAll('.pickActions a')
  let revision=0
  function showDay(day){
   const turn=++revision,baseDay=today(),now=day===baseDay
   selectedDay=day
   const prefix=now?'오늘 · ':day===add(baseDay,1)?'내일 · ':day===add(baseDay,-1)?'어제 · ':''
   wrap.querySelector('.pickDay b').textContent=prefix+dateLabel(day)+'　'+phase(day,s).name
   prev.disabled=!validDate(add(day,-1));next.disabled=!validDate(add(day,1))
   tideLink.href=nav(s,day)
   weatherLink.href=nav(s,day)+(now?'#current':'#weather')
   times.textContent='물때 조회 중';weather.textContent='바다날씨 조회 중'
   api('month',day,false,s).then(data=>{
    if(turn!==revision)return
    const rows=data.code===s.code&&data.entries?.[day]
    if(!rows?.length)throw Error('no tide')
    times.innerHTML=rows.map(([t,h,hi])=>'<span class="'+(hi?'upTide':'downTide')+'">'+(hi?'만조':'간조')+'<b>'+E(t)+'</b><small>'+E(h)+' cm</small></span>').join('')
   }).catch(()=>{if(turn===revision)times.textContent='이 날짜의 조석 예보가 없습니다.'})
   api('forecast',day,false,s).then(rows=>{
    if(turn!==revision)return
    const at=now?clock().slice(0,13):day+'T12'
    const row=rows.find(x=>x[0].slice(0,13)===at)
    if(!row)throw Error('no forecast')
    const details=[[7,'수온','℃'],[1,'기온','℃'],[2,'풍속','m/s']].filter(([i])=>Number.isFinite(row[i])).map(([i,l,u])=>l+' '+Number(row[i].toFixed(1))+u)
    if(!details.length)throw Error('no data')
    weather.textContent=at.slice(-2)+'시 예보 · '+details.join('　')
   }).catch(()=>{if(turn===revision)weather.textContent='시간별 바다날씨 예보 미수신'})
  }
  prev.onclick=()=>showDay(add(selectedDay,-1))
  next.onclick=()=>showDay(add(selectedDay,1))
  showDay(selectedDay)
  popup(ll(s),wrap)
 }
 function expand(g){
  const items=g.items,s=items[0],z=map.getZoom()
  if(items.length===1){openSite(s);return}
  if(z>=14||items.every(t=>distance(t,s)<.25)){
   const choices=document.createElement('div')
   choices.className='stationChoices'
   choices.innerHTML='<b>가까운 지점 '+items.length+'곳</b>'+items.map((x,i)=>'<button data-act="stationPick" data-place="'+i+'">'+label(x)+I('chevron-right')+'</button>').join('')
   choices.onclick=e=>{
    const button=e.target.closest('button')
    if(button)openSite(items[Number(button.dataset.place)])
   }
   popup(ll(s),choices);return
  }
  map.closePopup();pinned=false
  const bounds=L.latLngBounds(items.map(ll))
  const fit=map.getBoundsZoom(bounds,false,L.point(110,124))
  map.setView(bounds.getCenter(),Math.min(14,Math.max(z+1,fit)),{animate:false})
 }
 function render(){
  if(!enabled)return
  const z=map.getZoom(),size=map.getSize()
  if(z!==lastZoom){
   projected??=db.map(site=>{const pt=map.project(ll(site),13);return {x:pt.x,y:pt.y,site}})
   groups=stationGroups(projected,map.getZoomScale(z,13))
   lastZoom=z
  }
  layer.clearLayers()
  const origin=map.getPixelOrigin().add(map.containerPointToLayerPoint([0,0]))
  const shown=groups.map(g=>({...g,x:g.x-origin.x,y:g.y-origin.y})).filter(g=>g.x>=-20&&g.y>=-20&&g.x<=size.x+20&&g.y<=size.y+20)
  const used=shown.map(g=>[g.x-18,g.y-18,g.x+18,g.y+18])
  for(const g of shown){
   const s=g.items[0],n=g.items.length,cluster=n>1,here=g.items.includes(p)
   const linked=cluster?'지점 '+n+'곳 · '+E(s.name)+' 주변':label(s)
   let name=''
   if(!cluster){
    const width=Array.from(s.name).length*13+14
    const box=[g.x-width/2,g.y-39,g.x+width/2,g.y-16]
    if(box[0]>0&&box[1]>0&&box[2]<size.x&&!used.some((b,i)=>shown[i]!==g&&b[0]<box[2]&&b[1]<box[3]&&b[2]>box[0]&&b[3]>box[1])){
     used.push(box);name='<span>'+E(s.name)+'</span>'
    }
   }
   const icon=L.divIcon({className:'stationIcon',iconSize:[40,40],iconAnchor:[20,20],
    html:'<button aria-label="'+linked+'" data-act="'+(cluster?'stationZoom':'stationPick')+'" class="'+(cluster?'stationCluster':'stationSpot')+(here?' isHere':'')+'">'+(cluster?n:name)+'</button>'})
   const marker=L.marker(ll(s),{icon,keyboard:false,title:cluster?n+'곳 · '+s.name+' 주변':s.name,riseOnHover:true,bubblingMouseEvents:false}).addTo(layer)
   marker.on('click',()=>expand(g))
  }
 }
 map.on('moveend',render)
 map.on('dragstart',()=>{pinned=false})
 map.on('resize',()=>{if(enabled&&pinned)stationNation(map)})
 return {
  enable(on){
   if(on===enabled)return
   enabled=on;closeResults()
   if(enabled){layer.addTo(map);this.nation()}
   else{pinned=false;layer.clearLayers();map.removeLayer(layer)}
  },
  nation(){pinned=true;map.closePopup();stationNation(map);render()},
  home(){pinned=false;map.closePopup();map.setView(ll(p),13,{animate:false});openSite(p)}
 }
}
