'use strict'
let coastLibrary,videoLibrary
function coastReady(){
 if(!coastLibrary){
 const css=document.createElement('link')
 css.rel='stylesheet';css.href='/leaflet.css'
 const style=new Promise((ok,no)=>{css.onload=ok;css.onerror=no})
 document.head.append(css)
 coastLibrary=Promise.all([style,typeof L==='undefined'?script('/leaflet.js'):null,typeof proj4==='undefined'?script('/proj4.js'):null,
  typeof mountChart==='undefined'?script(document.querySelector('script[data-center]').src):null
 ]).catch(e=>{coastLibrary=null;css.remove();throw e})
 }
 return coastLibrary
}
function videoReady(){
 if(!videoLibrary)videoLibrary=script('/hls.js').catch(e=>{videoLibrary=null;throw e})
 return videoLibrary
}
async function marineMap(requested){
 const fromCamera=requested===true
 let mode=fromCamera?'camera':requested==='stations'?'stations':requested==='chart'?'chart':'fishing',picker
 openBox('atlas',mode==='stations'?'해도에서 지점 선택':fromCamera?'바다 CCTV 지도':mode==='chart'?'해도':'낚시 포인트 지도',`
  <div class="mapTools">
   <div class="modeButtons">
    <button data-act="chartMode" id="showChart">해도</button>
    <button data-act="stationMode" id="showStations">${I('map-pin')}지점 선택</button>
    <button data-act="camMode" id="showCams">${I('video')}바다 CCTV</button>
    <button data-act="fishMode" id="showPorts">${I('fish')}낚시 지점</button>
   </div>
   <div class="mapMove">
    <button id="mapHome" aria-label="선택 지점으로 이동" title="선택 지점으로 이동" data-act="homeMap">${I('locate-fixed')}${E(p.alt||p.name)}</button>
    <button id="mapNation" data-act="national">전국</button>
   </div>
   <div id="stationFind" hidden>
    <label>${I('search')}<input type="search" id="stationQuery" data-clarity-mask="true" autocomplete="off" spellcheck="false" aria-label="해도 지점 검색" aria-expanded="false" aria-controls="stationResults" placeholder="지점 검색 · 자월도, ㅈㅇㄷ"></label>
    <div id="stationResults" aria-label="지점 검색 결과" hidden></div>
   </div>
   <div id="chartTools">바다를 누르면 좌표와 가까운 지점을 표시합니다.</div><div id="camControls"><select id="jumpCam" aria-label="카메라 선택"><option value="">카메라 불러오는 중</option></select></div>
   <div id="portControls"><label><input id="famous" type="checkbox"> 앱 추천 지점만</label><span id="mapCount"></span></div>
  </div>
  <div id="map" aria-label="물길 해도1 · 전국 물때 지점과 바다 CCTV"><div class="mapLoading">지도를 불러오고 있습니다.</div></div>
  <div class="mapFoot"><span><b id="chartStatus">해도1</b><strong id="stationTotal" hidden></strong>　<span id="legend"></span></span><a href="/sources/" target="_blank" rel="noopener">지도·영상 출처 ↗</a></div>`,true)
 modal.classList.add('atlas')
 const host=$('#map')
 const togglePicker=()=>{const on=mode==='stations';modal.classList.toggle('selectingSite',on);$('#stationFind').hidden=!on;$('#stationTotal').hidden=!on}
 togglePicker()
 $('#camControls').hidden=!fromCamera;$('#portControls').hidden=mode!=='fishing';$('#chartTools').hidden=mode!=='chart'
 let alive=true,serial=0,hls,interval,deadline,video,map,active=-1,activePop,resize
 function stop(){
  ++serial;clearInterval(interval);clearTimeout(deadline)
  hls?.destroy();hls=null
  if(video){video.onplaying=video.onerror=null;video.pause();video.removeAttribute('src');video.load();video=null}
 }
 clean=()=>{alive=false;stop();resize?.disconnect();map?.remove()}
 const cameraList=grab('/cameras.json').catch(()=>[])
 let cams=[],photos=0,camerasPending=true
 try{
  await coastReady()
  if(!alive||!modal.open||host!==$('#map'))return
 }catch{
  if(alive)host.innerHTML='<div class="mapLoading">지도를 불러오지 못했습니다. 연결을 확인하고 다시 열어 주세요.</div>'
  return
 }
 host.replaceChildren()
 const latlng=x=>[x.lat,x.lng],pointKey=x=>x.lat+','+x.lng
 const groups=new Map()
 const siteName=i=>cams[i].name
 const list=$('#jumpCam')
 list.disabled=true
 map=L.map(host,{crs:koreanGrid(),zoomSnap:.25,maxBounds:[[30.5,121],[41,134.5]],maxBoundsViscosity:1,preferCanvas:true,minZoom:5,maxZoom:19,zoomControl:false,closePopupOnClick:false,fadeAnimation:false})
 if(mode==='stations')stationNation(map)
 else map.setView(latlng(p),mode==='chart'?13:11)
 mountChart(map)
 map.attributionControl.setPrefix(false)
 L.control.zoom({position:'topleft'}).addTo(map)
 const fish=L.layerGroup().addTo(map),units=L.layerGroup().addTo(map)
 const here=L.circleMarker(latlng(p),{bubblingMouseEvents:false,color:'white',weight:3,radius:8,fillColor:'#f65a2f',fillOpacity:1}).addTo(map).bindTooltip(E(p.name))
 function ports(){
  fish.clearLayers()
  if(mode!=='fishing')return
  const places=db.filter(x=>!$('#famous').checked||x.f)
  $('#mapCount').textContent='전국 '+places.length.toLocaleString()+'곳'
  for(const x of places){
   if(x.id===p.id)continue
   const pin=L.circleMarker(latlng(x),{bubblingMouseEvents:false,color:'white',weight:1.5,radius:x.f?7:5,fillColor:x.f?'#0065db':'#187f85',fillOpacity:1}).addTo(fish)
   pin.bindPopup(portInfo(x))
  }
  here.bringToFront()
 }
 function portInfo(x){return '<div class="portPop"><b>'+E(x.name)+'</b><p>'+E(x.desc||x.province||'')+'</p><a data-act="region" href="'+nav(x)+'">물때표 보기 →</a></div>'}
 here.bindPopup(portInfo(p))
 function drawCams(){
  if(!alive)return
  units.clearLayers()
  if(mode==='chart'||mode==='stations')return
  const buckets=[]
  const entries=[...groups.values()].sort((a,b)=>Number(b.includes(active))-Number(a.includes(active)))
  for(const ids of entries){
   const coord=latlng(cams[ids[0]]),point=map.latLngToLayerPoint(coord)
   const existing=buckets.find(b=>!b.ids.includes(active)&&b.point.distanceTo(point)<35&&map.getZoom()<16)
   if(existing)existing.ids.push(...ids)
   else buckets.push({point,ids:ids.slice(),coord})
  }
  for(const {ids,coord} of buckets){
   const first=cams[ids[0]],packed=ids.some(i=>pointKey(cams[i])!==pointKey(first))
   const selected=ids.includes(active),isLive=ids.some(i=>!cams[i].snap)
   const text=ids.map(siteName).join(' · ')
   const symbol=packed?'<strong>'+ids.length+'</strong>':I(isLive?'video':'camera')+(ids.length>1?'<sup>'+ids.length+'</sup>':'')
   const icon=L.divIcon({className:'pinCam '+(packed?'clusterCam':isLive?'streamCam':'photoCam')+(selected?' watching':''),iconSize:[34,34],iconAnchor:[17,17],html:'<button type="button" data-cam="'+ids[0]+'" aria-label="'+E((packed?'카메라 '+ids.length+'대 확대 · ':'CCTV · ')+text)+'" aria-pressed="'+selected+'">'+symbol+'</button>'})
   const pin=L.marker(coord,{icon,keyboard:false,riseOnHover:true,title:text,zIndexOffset:selected?1500:200}).addTo(units)
   if(!packed)pin.bindTooltip(E(text),{direction:'bottom',offset:[0,16]})
   pin.on('click',()=>{
    if(packed){map.closePopup();map.fitBounds(ids.map(i=>latlng(cams[i])),{padding:[65,65],maxZoom:16})}
    else showCamera(ids[0])
   })
  }
 }
 function controls(){
  const c=mode==='camera'
  const selecting=mode==='stations'
  togglePicker()
  $('#showStations').setAttribute('aria-pressed',String(selecting))
  $('#dialogTitle').textContent=selecting?'해도에서 지점 선택':c?'바다 CCTV 지도':mode==='chart'?p.name+' 해도':'낚시 포인트 지도'
  $('#showChart').setAttribute('aria-pressed',String(mode==='chart'))
  $('#chartTools').hidden=mode!=='chart'
  $('#showCams').setAttribute('aria-pressed',String(c));$('#showPorts').setAttribute('aria-pressed',String(mode==='fishing'))
  $('#camControls').hidden=!c;$('#portControls').hidden=mode!=='fishing'
  if(selecting){
   $('#legend').textContent='숫자는 확대 · 지점은 물때 보기'
   return
  }
  if(c&&!cams.length){
   $('#legend').textContent=camerasPending?'카메라 위치를 불러오는 중입니다.':'카메라 정보를 받지 못했습니다. 지도를 다시 열어 주세요.'
   return
  }
  $('#legend').innerHTML=mode==='chart'?'항해용으로 사용할 수 없습니다.':c?'<b class="dotFilm"></b>실시간 영상 '+(cams.length-photos)+'대　<b class="dotPhoto"></b>갱신 사진 '+photos+'대　<span>숫자를 누르면 확대됩니다.</span>':'주황은 선택 지점 · 카메라를 누르면 영상이 열립니다. 낚시 허용 여부와 출입 제한은 현장에서 확인하세요.'
 }
 function stationMode(){
  if(mode==='stations'){
   if(map.hasLayer(here))map.removeLayer(here)
   picker??=stationPicker(map)
   picker.enable(true)
  }else{
   picker?.enable(false)
   if(!map.hasLayer(here))here.addTo(map)
  }
 }
 function changeMode(newMode){
  if(mode===newMode)return
  const previous=mode
  map.closePopup();mode=newMode;controls()
  map.invalidateSize({pan:false})
  stationMode()
  if(previous==='stations'&&mode==='chart'&&map.getZoom()<9)map.setView(latlng(p),13,{animate:false})
  ports();drawCams()
  history.replaceState(history.state,'',location.pathname+location.search+(mode==='camera'?'#cctv':'#'+mode))
 }
 function showCamera(i){
  if(!alive||!cams[i])return
  map.closePopup();stop()
  const x=cams[i],at=latlng(x),ids=groups.get(pointKey(x))
  active=i;list.value=String(i)
  const size=map.getSize(),width=Math.max(195,Math.floor(Math.min(378,size.x-42,(size.y-166)*16/9)))
  const box=document.createElement('div')
  box.className='monitor'
  const selector=ids.length>1?'<select aria-label="같은 위치의 카메라">'+ids.map(j=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+E(siteName(j))+'</option>').join('')+'</select>':'<strong>'+E(x.name)+'</strong>'
  box.innerHTML=`<div class="feedTop"><span>${x.snap?'사진':'실시간'}</span>${selector}<button type="button" data-act="closeFeed" aria-label="영상 닫기">${I('x')}</button></div><div id="film"></div><div id="camInfo" role="status">연결 중</div>`
  box.querySelector('button').onclick=()=>map.closePopup()
  const chooser=box.querySelector('select')
  if(chooser)chooser.onchange=e=>showCamera(+e.target.value)
  L.DomEvent.disableClickPropagation(box);L.DomEvent.disableScrollPropagation(box)
  const player=L.popup({className:'camFeed',closeButton:false,maxWidth:width,minWidth:width,offset:L.point(0,-15),autoPanPaddingTopLeft:[10,14],autoPanPaddingBottomRight:[10,45]}).setLatLng(at).setContent(box)
  activePop=player
  const z=Math.max(map.getZoom(),11)
  const above=Math.min(size.y*.31,Math.max(55,(width*.5625+100)*.47))
  const center=map.unproject(map.project(at,z).subtract([0,above]),z)
  map.setView(center,z,{animate:false})
  player.openOn(map)
  drawCams()
  player.once('remove',()=>{
   if(player!==activePop||!alive)return
   stop();active=-1;activePop=null;list.value='';drawCams()
  })
  play(box,x)
 }
 async function play(box,c){
  const current=serial
  const film=box.querySelector('#film'),status=box.querySelector('#camInfo')
  const state=s=>{if(current===serial&&alive)status.textContent=s}
  const fail=()=>{if(current!==serial)return;state('수신 지연 · 다른 카메라를 선택해 주세요.')}
  deadline=setTimeout(fail,16000)
  if(c.snap){
   const img=new Image()
   img.alt=c.name+' 연안포털 갱신 사진'
   film.replaceChildren(img)
   const shot=()=>{
    if(document.hidden||!alive||current!==serial)return
    const pic=new Image()
    pic.onload=()=>{if(current!==serial||!alive)return;clearTimeout(deadline);img.src=pic.src;state('연안포털 · 사진 수신 '+clock().slice(11,19))}
    pic.onerror=fail
    pic.src='https://coast.mof.go.kr/serviceGateway.jsp?http://10.176.62.134:9001/tilemapApi.do?url=http://220.95.232.18:8080/img/'+c.snap+'.jpg?'+Date.now()
   }
   shot();interval=setInterval(shot,6000);return
  }
  const v=document.createElement('video')
  v.setAttribute('aria-label',c.name+' 실시간 영상')
  v.controls=true;v.muted=true;v.autoplay=true;v.playsInline=true
  film.replaceChildren(v);video=v
  v.onplaying=()=>{if(current!==serial)return;clearTimeout(deadline);state('국립해양조사원 · '+(c.kind==='안개'?'해무':c.kind)+' 관측 영상')}
  v.onerror=fail
  if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=c.stream;return}
  try{
   await videoReady()
   if(current!==serial||!alive)return
   if(!Hls.isSupported())return fail()
   hls=new Hls({maxBufferLength:12});hls.loadSource(c.stream);hls.attachMedia(v)
   hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)fail()})
  }catch{fail()}
 }
 $('#showChart').onclick=()=>changeMode('chart')
 $('#showStations').onclick=()=>changeMode('stations')
 $('#showCams').onclick=()=>changeMode('camera')
 $('#showPorts').onclick=()=>changeMode('fishing')
 $('#famous').onchange=ports
 $('#mapNation').onclick=()=>{if(mode==='stations')return picker.nation();map.closePopup();map.fitBounds(mode==='camera'&&cams.length?cams.map(latlng):[[32.1,124.45],[38.66,131.91]],{padding:[25,25]})}
 $('#mapHome').onclick=()=>{if(mode==='stations')return picker.home();map.closePopup();map.setView(latlng(p),mode==='chart'?13:11)}
 list.onchange=()=>{if(list.value!=='')showCamera(+list.value)}
 map.on('click',e=>{
  map.closePopup()
  if(mode!=='chart')return
  const at=e.latlng
  let closest=p,meters=Infinity
  for(const x of db){
   const d=at.distanceTo(latlng(x))
   if(d<meters){meters=d;closest=x}
  }
  L.popup({maxWidth:240}).setLatLng(at).setContent('<div class="portPop"><b>'+at.lat.toFixed(5)+'° N · '+at.lng.toFixed(5)+'° E</b><p>가까운 지점 · '+E(closest.name)+' '+(meters/1000).toFixed(1)+'km</p><a data-act="region" href="'+nav(closest)+'">물때표 보기 →</a></div>').openOn(map)
 })
 map.on('zoomend',drawCams)
 controls();stationMode();ports();drawCams()
 if(mode==='fishing')here.openPopup()
 let w=host.clientWidth,h=host.clientHeight
 resize=new ResizeObserver(()=>{
  if(!alive||!host.clientWidth||w===host.clientWidth&&h===host.clientHeight)return
  w=host.clientWidth;h=host.clientHeight;map.invalidateSize()
  if(active>=0)showCamera(active)
 })
 resize.observe(host)
 // The chart and its controls must work even while camera metadata is missing.
 const cameras=await cameraList
 if(!alive||!modal.open||host!==$('#map'))return
 camerasPending=false
 cams=Array.isArray(cameras)?nearest(cameras):[]
 photos=cams.filter(c=>c.snap).length
 cams.forEach((c,i)=>{const k=pointKey(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)})
 list.innerHTML='<option value="">가까운 순 · CCTV '+cams.length+'대</option>'+cams.map((x,i)=>'<option value="'+i+'">'+E(x.name)+' · '+(x.snap?'사진':'영상')+' · '+distance(x).toFixed(1)+'km</option>').join('')
 list.disabled=!cams.length
 controls();drawCams()
 if(fromCamera&&mode==='camera'&&cams.length){
  const best=cams.findIndex(x=>x.kind==='안개'&&distance(x)<distance(cams[0])+2)
  showCamera(best<0?0:best)
 }
}
