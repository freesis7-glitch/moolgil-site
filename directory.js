(()=>{
const q=document.getElementById('findPort')
const groups=[...document.querySelectorAll('.prose .links')].map(section=>[section,[...section.querySelectorAll('a')]])
const normalize=s=>s.toLowerCase().replace(/\s+/g,'').replace(/물때표$/,'')
const initial=s=>[...s].map(ch=>'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor((ch.charCodeAt(0)-44032)/588)]||ch).join('')
const search=()=>{
 let count=0
 document.querySelector('.coasts').hidden=q.value.trim().length>0
 const value=normalize(q.value)
 for(const [section,list] of groups){
 let showed=0
 for(const link of list){
 const name=normalize(link.textContent)
 link.hidden=!name.includes(value)&&!initial(name).includes(value)
 if(!link.hidden){count++;showed++}
 }
 section.hidden=section.previousElementSibling.hidden=showed===0
 }
 document.getElementById('summaryPort').textContent=count.toLocaleString('ko')+'곳'
}
q.addEventListener('input',search)
q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)document.querySelector('.prose .links a:not([hidden])')?.click()})
for(const a of document.querySelectorAll('.zoneNav a'))a.addEventListener('click',()=>{q.value='';search()})
search()
})()
