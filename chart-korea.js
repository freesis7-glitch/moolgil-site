'use strict'
// 물길 앱 assets/chart.html의 해도1과 동일한 국립해양조사원 격자.
// WMS 1.1.1, EPSG:5179, 남서쪽 원점. Leaflet의 행 번호를 아래에서부터 세는 번호로 바꾼다.
const chartRes=[125094.232896,62547.116448,31273.558224,15636.779112,7818.389556,3909.194778,1954.597389,977.2986945,488.6493472,244.3246736,122.1623368,61.08116841,30.5405842,15.2702921,7.635146051,3.817573025,1.908786513,0.954393257,0.477196628,0.238598314]
const westEdge=-200000,southEdge=-28024123.62
function koreanGrid(){
 const tm=proj4('+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs')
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
function mountChart(map){
 const credit='<a href="https://www.khoa.go.kr/oceanmap/main.do" target="_blank" rel="noopener">© 국립해양조사원</a> · 참고용'
 const Charts=L.TileLayer.extend({
  getTileUrl(coords){return chartUrl(coords)},
  createTile(coords,done){
   const tile=document.createElement('img')
   tile.alt='';tile.decoding='async';tile.referrerPolicy='strict-origin-when-cross-origin'
   tile.onload=()=>done(null,tile)
   tile.onerror=()=>{
    if(!tile.isConnected)return
    if(!tile.dataset.basic){
     tile.dataset.basic='yes';tile.src=chartUrl(coords,true)
    }else{tile.dataset.unavailable='yes';done(new Error('no chart'),tile)}
   }
   tile.src=chartUrl(coords)
   return tile
  }
 })
 const layer=new Charts('',{maxZoom:19,minZoom:5,noWrap:true,bounds:[[19,108],[54,150]],updateWhenIdle:true,keepBuffer:1,attribution:credit})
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
