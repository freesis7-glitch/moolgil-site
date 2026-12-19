'use strict'
// 물길 앱 assets/chart.html의 해도1과 동일한 국립해양조사원 격자.
// WMS 1.1.1, EPSG:5179, 남서쪽 원점. Leaflet의 행 번호를 아래에서부터 세는 번호로 바꾼다.
const chartRes=[125094.232896,62547.116448,31273.558224,15636.779112,7818.389556,3909.194778,1954.597389,977.2986945,488.6493472,244.3246736,122.1623368,61.08116841,30.5405842,15.2702921,7.635146051,3.817573025,1.908786513,0.954393257,0.477196628,0.238598314]
const westEdge=-200000,southEdge=-28024123.62
const chartProjection='+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs'
function koreanGrid(){
 const tm=proj4(chartProjection)
 return L.extend({},L.CRS.Earth,{
  code:'EPSG:5179',infinite:true,wrapLng:undefined,
  projection:{
   project(ll){const [x,y]=tm.forward([ll.lng,ll.lat]);return L.point(x,y)},
   unproject(pt){const [lng,lat]=tm.inverse([pt.x,pt.y]);return L.latLng(lat,lng)}
  },
  transformation:new L.Transformation(1,-westEdge,-1,southEdge),
  scale(z){return Number.isInteger(z)&&chartRes[z]?1/chartRes[z]:2**z/chartRes[0]},
  zoom(s){const v=Math.log2(s*chartRes[0]);return Math.abs(v-Math.round(v))<1e-5?Math.round(v):v}
 })
}
function chartUrl({x,y,z},backup=false){
 const api='https://www.khoa.go.kr/oceanmap/'
 const row=-y-1
 if(backup)return api+'BASEMAP_CHART/basemap.do?z=L'+String(z).padStart(2,'0')+'&x='+x+'&y='+row
 const side=256*chartRes[z],left=westEdge+x*side,bottom=southEdge+row*side
 const args=new URLSearchParams({REQUEST:'GetMap',SERVICE:'WMS',VERSION:'1.1.1',FORMAT:'image/png',TRANSPARENT:'TRUE',STYLES:'',WIDTH:256,HEIGHT:256,SRS:'EPSG:5179',BBOX:[left,bottom,left+side,bottom+side].join(',')})
 return api+'BASEMAP_ENC57HL/wmsVectordata.do?'+args
}

// Leaflet projects the initial view at zoom 13. Use those exact pixels, including
// negative row numbers, to share a single set of tiles with the small chart.
function chartPixel(p){
 const [east,north]=proj4(chartProjection).forward([p.lng,p.lat])
 return [(east-westEdge)/chartRes[13],(southEdge-north)/chartRes[13]]
}
function chartTile([x,y]){return {x:Math.floor(x/256),y:Math.floor(y/256),z:13}}
// Bounds are in the very same zoom-13 pixel space as the preview.
function stationFrame(bounds,width,height){
 const [l,t,r,b]=bounds
 const ratio=Math.min((width-49)/(r-l),(height-74)/(b-t))
 const zoom=Math.max(5,Math.min(13,13+Math.floor(Math.log2(Math.max(.001,ratio))*4)/4))
 const z=Math.round(zoom),scale=chartRes[13]/chartRes[z]
 const center=[(l+r)/2,(t+b)/2]
 return {center,zoom,z,pixel:center.map(v=>v*scale),factor:2**(z-zoom)}
}
function chartWindow([cx,cy],width,height,z=13){
 const left=Math.round(cx-width/2),top=Math.round(cy-height/2),tiles=[]
 for(let y=Math.floor(top/256);y<Math.ceil((top+height)/256);y++){
  for(let x=Math.floor(left/256);x<Math.ceil((left+width)/256);x++){
   tiles.push({x,y,z,dx:256*x-left,dy:256*y-top,d:Math.hypot(x*256+128-cx,y*256+128-cy)})
  }
 }
 return tiles.sort((a,b)=>a.d-b.d)
}
const chartCache=new Map(),warmKeys=new Set()
function requestChartTile(coords,warm=false){
 const key=chartUrl(coords),saved=chartCache.get(key)
 if(saved&&(warm||!saved.tile.isConnected)){
  if(!warm)saved.tile.fetchPriority='auto'
  return saved
 }
 const tile=document.createElement('img')
 tile.alt='';tile.decoding='async';tile.referrerPolicy='strict-origin-when-cross-origin'
 tile.fetchPriority=warm?'low':'auto'
 const ready=new Promise(resolve=>{
  const finish=ok=>{
   tile.onerror=tile.onload=null
   if(!ok){tile.dataset.unavailable='yes';chartCache.delete(key)}
   resolve(ok)
  }
  tile.onload=()=>finish(true)
  tile.onerror=()=>{
   if(tile.dataset.basic){finish(false);return}
   tile.dataset.basic='yes';tile.src=chartUrl(coords,true)
  }
 })
 const entry={tile,ready}
 if(!saved&&warmKeys.has(key))chartCache.set(key,entry)
 tile.src=key
 return entry
}
function prepareChart(center){
 const canvas=document.getElementById('chartPreview'),status=document.getElementById('previewState')
 if(!canvas||!status)return
 const small=innerWidth<=800,network=navigator.connection
 const limited=network?.saveData||/2g/.test(network?.effectiveType)
 // Match .atlas #map. Only the current place and initial viewport are requested.
 const width=Math.round(small?innerWidth-22:Math.min(1100,.97*innerWidth)-38)
 const height=Math.max(355,Math.min(small?1024:720,Math.round(small?innerHeight-178:.95*innerHeight-165)))
 const scale=limited?1:1.33
 canvas.width=Math.min(width,Math.ceil(canvas.clientWidth*scale))
 canvas.height=Math.min(height,Math.ceil(canvas.clientHeight*scale))
 const brush=canvas.getContext('2d')
 const preview=chartWindow(center,canvas.width,canvas.height)
 const previewKeys=new Set(preview.map(t=>chartUrl(t)))
 const background=limited||['#cctv','#fishing'].includes(location.hash)?[]:
  chartWindow(center,width,height).filter(t=>!previewKeys.has(chartUrl(t)))
 // Warm both buttons within the original 24-tile budget. Never crawl the coastline.
 const overview=[]
 const bounds=document.currentScript?.dataset.nation
 if(bounds&&background.length&&(!location.hash||location.hash==='#stations')){
  const frame=stationFrame(bounds.split(',').map(Number),width,height)
  overview.push(...chartWindow(frame.pixel,Math.round(width*frame.factor),Math.round(height*frame.factor),frame.z))
 }
 const jobs=[...preview,...(location.hash==='#stations'?[...overview,...background]:
  [...background.slice(0,Math.max(0,16-preview.length)),...overview,...background.slice(Math.max(0,16-preview.length))])].slice(0,24)
 for(const t of jobs)warmKeys.add(chartUrl(t))
 let active=0,pending=preview.length,failed=false,basic=false,expires
 function paint(t,tile,ok){
  if(ok&&brush)brush.drawImage(tile,t.dx,t.dy,256,256)
  else failed=true
  if(tile.dataset.basic)basic=true
  if(!--pending){
   status.hidden=!failed
   if(failed)status.textContent='미리보기 수신 불가 · 해도 열기'
   else{
    if(basic)canvas.parentElement.querySelector('small').textContent='© 국립해양조사원 · 기본 해도'
    canvas.parentElement.classList.add('ready')
   }
  }
 }
 function pump(){
  if(document.hidden)return
  while(jobs.length&&active<(limited?2:4)){
   const t=jobs.shift(),visible=previewKeys.has(chartUrl(t))
   if(!visible&&document.getElementById('map'))continue
   active++
   const {tile,ready}=requestChartTile(t,true)
   ready.then(ok=>{if(visible)paint(t,tile,ok)}).finally(()=>{active--;pump()})
  }
  if(!jobs.length&&!expires){
   document.removeEventListener('visibilitychange',pump)
   // Keep only this page's first viewport for ten minutes, without a disk cache of our own.
   expires=setTimeout(()=>{chartCache.clear();warmKeys.clear()},600000)
  }
 }
 document.addEventListener('visibilitychange',pump)
 pump()
}
if(typeof document!=='undefined'&&document.currentScript?.dataset.center){
 prepareChart(document.currentScript.dataset.center.split(',').map(Number))
}

function mountChart(map){
 const credit='<a href="https://www.khoa.go.kr/oceanmap/main.do" target="_blank" rel="noopener">© 국립해양조사원</a> · 참고용'
 // GridLayer leaves the source of an image intact on removal. A warmed tile
 // can be attached immediately, even when its original download is in progress.
 const Charts=L.GridLayer.extend({
  createTile(coords,done){
   const {tile,ready}=requestChartTile(coords)
   tile.className='';tile.removeAttribute('style')
   ready.then(ok=>{if(tile.isConnected)done(ok?null:new Error('no chart'),tile)})
   return tile
  }
 })
 const layer=new Charts({maxZoom:19,minZoom:5,noWrap:true,bounds:[[19,108],[54,150]],updateWhenIdle:true,keepBuffer:1,attribution:credit})
 const status=document.querySelector('#chartStatus')
 const update=()=>{
  const area=map.getContainer().getBoundingClientRect()
  const visible=[...map.getContainer().querySelectorAll('img.leaflet-tile')].filter(t=>{
   const r=t.getBoundingClientRect()
   return r.left<area.right&&r.right>area.left&&r.top<area.bottom&&r.bottom>area.top
  })
  status.textContent=visible.some(t=>t.dataset.unavailable)?'해도 일부 미수신':visible.some(t=>t.dataset.basic)?'일부 기본 해도':'해도1'
 }
 layer.on('load',update);map.on('moveend',update)
 layer.addTo(map)
 L.control.scale({position:'bottomleft',imperial:false,maxWidth:85}).addTo(map)
}
