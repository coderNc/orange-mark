"use strict";
const paths={"panel-left":"<rect x=\"2.5\" y=\"3.5\" width=\"19\" height=\"17\" rx=\"3\"/><path d=\"M9 4v16\"/><rect x=\"3\" y=\"4\" width=\"6\" height=\"16\" rx=\"1.8\" fill=\"currentColor\" stroke=\"none\" opacity=\".18\"/>","panel-right":"<rect x=\"2.5\" y=\"3.5\" width=\"19\" height=\"17\" rx=\"3\"/><path d=\"M15 4v16\"/><rect x=\"15\" y=\"4\" width=\"6\" height=\"16\" rx=\"1.8\" fill=\"currentColor\" stroke=\"none\" opacity=\".18\"/>","outline":"<path d=\"M8 5h13M8 12h9M8 19h13\"/><path stroke-width=\"3\" d=\"M3 5h.01M3 12h.01M3 19h.01\"/>","focus":"<path d=\"M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/>","find":"<circle cx=\"10.5\" cy=\"10.5\" r=\"7\"/><path d=\"m16 16 5 5\"/>","more":"<path stroke-width=\"3.4\" d=\"M4 12h.01M12 12h.01M20 12h.01\"/>","split":"<rect x=\"2.5\" y=\"4\" width=\"19\" height=\"16\" rx=\"2.5\"/><path d=\"M12 4v16\"/>","code":"<path d=\"m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16\"/>","write":"<path d=\"M13 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-7M9 15l1-4 9-9 3 3-9 9z\"/>","plus":"<path d=\"M5 12h14M12 5v14\"/>","close":"<path d=\"m6 6 12 12m0-12L6 18\"/>","down":"<path d=\"m6 9 6 6 6-6\"/>","folder":"<path d=\"M2 7V6q0-2 2-2h5l2 3h9q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z\"/>","file":"<path d=\"M5 4q0-2 2-2h7l5 5v13q0 2-2 2H7q-2 0-2-2zM14 2v6h5M9 12h6m-6 4h4\"/>","addfile":"<path d=\"M18 10V7l-5-5H6Q4 2 4 4v16q0 2 2 2h6M13 2v6h5m0 6v8m-4-4h8\"/>","spark":"<path d=\"M10 3Q9 12 1 13q8 1 9 9 1-8 9-9-8-1-9-10Z\" fill=\"currentColor\" stroke-width=\"1\"/><path d=\"M19 2v6m-3-3h6\"/>","copy":"<rect x=\"8\" y=\"8\" width=\"13\" height=\"13\" rx=\"2.5\"/><path d=\"M16 5q0-2-2-2H5q-2 0-2 2v9q0 2 2 2\"/>","send":"<path d=\"M12 20V4m-7 7 7-7 7 7\" stroke-width=\"2.2\"/>","check":"<path d=\"m4 12 5 5L20 6\"/>","sync":"<path d=\"M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1\"/>","eye":"<path d=\"M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>","moon":"<path d=\"M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z\"/>","download":"<path d=\"M12 3v12m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3\"/>","replace":"<path d=\"M3 8h17l-4-4M21 16H4l4 4\"/>","undo":"<path d=\"M3 11q10-11 18 3v3M3 4v7h7\"/>","keyboard":"<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8\"/>"};

paths.settings='<path d="M10 2.3h4l.6 2.5 1.8.8 2.2-1.3 2.2 2.9-1.6 2 .6 1.9 2.3 1.1-.8 3.6-2.6.1-1.3 1.6.7 2.5-3.3 1.6-1.6-2h-2.3l-1.6 2L6 20l.7-2.5-1.3-1.6-2.6-.1L2 12.2l2.3-1.1.6-1.9-1.6-2 2.2-2.9 2.2 1.3 1.8-.8Z"/><circle cx="12" cy="12" r="3.3"/>'
const $=id=>document.getElementById(id)
const $$=s=>Array.from(document.querySelectorAll(s))
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[k]+'</svg>'
function hint(el,label){
  el.dataset.tip=label
  el.setAttribute('aria-label',label)
  el.removeAttribute('title')
}
$$('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.i)))
$$('button[title]').forEach(el=>hint(el,el.title))
let hoverTimer,toastTimer
function hideTip(){clearTimeout(hoverTimer);$('tip').hidden=true}
document.addEventListener('mouseover',e=>{
  const b=e.target.closest('button[data-tip]')
  if(!b||b.contains(e.relatedTarget))return
  hideTip()
  hoverTimer=setTimeout(()=>{
    const tip=$('tip'),r=b.getBoundingClientRect()
    tip.textContent=b.dataset.tip
    tip.hidden=false
    tip.style.left=Math.max(7,Math.min(innerWidth-tip.offsetWidth-7,r.left+(r.width-tip.offsetWidth)/2))+'px'
    tip.style.top=(r.bottom+42>innerHeight?r.top-36:r.bottom+7)+'px'
  },350)
})
document.addEventListener('mouseout',e=>{if(!e.target.closest('button')?.contains(e.relatedTarget))hideTip()})
document.addEventListener('click',hideTip)
function toast(s){
  clearTimeout(toastTimer)
  $('toast').textContent=s
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,3000)
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const text=$('text'),paper=$('paper'),doc=$('doc')
const narrow=matchMedia('(max-width:1010px)')
let layout={left:!narrow.matches,toc:!narrow.matches,right:!narrow.matches}
let mode='split',savedLayout=null,sync=true
let previousNav={left:true,toc:true}
try{if(!narrow.matches)layout=JSON.parse(localStorage.getItem('isle.layout'))||layout}catch{}
function toggleInfo(id,on,onLabel,offLabel,key=''){
  const b=$(id)
  b.setAttribute('aria-pressed',on)
  if(b.hasAttribute('aria-controls'))b.setAttribute('aria-expanded',on)
  hint(b,(on?onLabel:offLabel)+(key?'   '+key:''))
}
function drawLayout(){
  const {left,toc,right}=layout
  $('nav').hidden=!left&&!toc
  $('files').hidden=!left
  $('showFiles').hidden=left
  $('files').classList.toggle('full',!toc)
  $('toc').hidden=!toc
  $('ai').hidden=!right
  toggleInfo('left',left||toc,'收起左侧栏','展开左侧栏','Alt+1')
  toggleInfo('outline',toc,'收起大纲','展开大纲','Alt+2')
  toggleInfo('right',right,'收起 AI 侧栏','展开 AI 侧栏','Alt+3')
  toggleInfo('focus',!!savedLayout,'退出专注','专注模式','F8')
  toggleInfo('sync',sync,'关闭同步滚动','开启同步滚动')
  if(!savedLayout&&!narrow.matches)try{localStorage.setItem('isle.layout',JSON.stringify(layout))}catch{}
}
function toggle(key){
  if(savedLayout)savedLayout=null
  if(key==='left'){
    if(layout.left||layout.toc){
      previousNav={left:layout.left,toc:layout.toc}
      layout.left=layout.toc=false
    }else Object.assign(layout,previousNav)
  }else layout[key]=!layout[key]
  if(narrow.matches&&(layout[key]||(key==='left'&&layout.toc))){
    if(key==='right')layout.left=layout.toc=false
    else layout.right=false
  }
  drawLayout()
}
for(const [id,key] of [['left','left'],['outline','toc'],['hideToc','toc'],['right','right']])$(id).onclick=()=>toggle(key)
$('showFiles').onclick=()=>{layout.left=true;drawLayout()}
$('focus').onclick=()=>{
  if(savedLayout){layout=savedLayout;savedLayout=null}
  else {savedLayout={...layout};layout={left:false,toc:false,right:false}}
  drawLayout()
}
narrow.onchange=()=>{
  savedLayout=null
  layout={left:false,toc:false,right:false}
  if(!narrow.matches)try{layout=JSON.parse(localStorage.getItem('isle.layout'))||layout}catch{}
  drawLayout()
}
$('sync').onclick=()=>{sync=!sync;drawLayout();if(sync)follow(text,paper)}
$('folder').onclick=()=>{
  $('tree').hidden=!$('tree').hidden
  $('folder').setAttribute('aria-expanded',!$('tree').hidden)
}
function setMode(m){
  mode=m
  document.body.dataset.mode=m
  $('source').hidden=m==='write'
  $('preview').hidden=m==='source'
  $$('.modes button').forEach(b=>{
    b.setAttribute('aria-pressed',b.dataset.mode===m)
    if(b.dataset.mode===m)$('modeLabel').textContent=b.textContent
  })
  render()
  refresh()
}
$$('.modes button').forEach(b=>b.onclick=()=>setMode(b.dataset.mode))
const example=[
'# 海岸观察手记','','> 在潮水退去之前，记录这片海。','','![白色灯塔](./assets/coast.png)','','## 01  潮间带','清晨六点，雾还没有散。','礁石之间，藏着一座微型森林。','','## 02  观察清单','- [x] 记录潮汐时间','- [ ] 拍摄岩石纹理','- [ ] 整理沿途录音','','## 03  沿岸漫步','沿着白色灯塔向北走，风渐渐大了起来。','岸边的石头被海水磨得光滑。','','## 04  归途','回程时，口袋里还装着一小把细沙。','','> 海风把脚印留在了身后。'
].join('\n')
const notes=[
  {name:'海岸观察手记.md',body:example},
  {name:'潮汐记录.md',body:'# 潮汐记录\n\n## 六月十二日\n清晨六点，潮位很低。岸边留下了许多小水洼。\n\n## 下次观察\n- [ ] 带上水温计\n- [ ] 检查电池'},
  {name:'灯塔资料.md',body:'# 灯塔资料\n\n![白色灯塔](./assets/coast.png)\n\n## 外观\n白色圆塔，黑色灯室，塔下有一座白房子。'},
  {name:'沿途录音.md',body:'# 沿途录音\n\n## 清晨\n风声、海浪和远处的汽笛。\n\n## 傍晚\n渔船靠岸，海鸟在码头盘旋。'},
  {name:'灵感随笔.md',body:'# 灵感随笔\n\n## 题目备选\n- 寻找消失的海岸线\n- 只有潮水知道\n- 灯塔以北'}
]
notes[0].body += [
  '', '', '## 05  现场记录', '六月十二日，晴转多云。', '',
  '### 拍摄位置', '沿着海堤向东走，经过第二处石阶后停下。', '从这里可以看见灯塔的全貌。', '',
  '### 录音片段', '第一段是浪花拍过石滩的声音。', '第二段录下了海鸟起飞时的振翅声。', '',
  '## 06  下次出发', '- [ ] 检查录音设备', '- [ ] 带上素描本', '- [ ] 整理拍摄路线'
].join('\n')
// Notes stay in the file list after closing. The tab strip has its own order.
const openIds=[0,1,2]
const sampleCount=notes.length
let current=-1,lastClosed=-1,dragId=null,selected='',ignoreSelection=false
function drawTree(){
  $('tree').replaceChildren()
  const order=notes.map((_,i)=>i)
  for(const j of [...order.slice(sampleCount).reverse(),...order.slice(0,sampleCount)]){
    const n=notes[j]
    const b=document.createElement('button')
    b.innerHTML=icon('file')+'<span>'+esc(n.name)+'</span>'
    b.classList.toggle('active',current===j)
    b.onclick=()=>{showNote(j);closeMobile()}
    $('tree').append(b)
  }
}
function showTabList(open){
  $('openTabs').hidden=!open
  $('tabList').setAttribute('aria-expanded',open)
}
function markTab(i){
  const btn=$('close-'+i)
  if(!btn)return
  btn.classList.toggle('dirty',!!notes[i].changed)
  hint(btn,'关闭 '+notes[i].name+(notes[i].changed?'（修改暂存至刷新前）':''))
}
function drawTabs(){
  const list=$('tabs')
  const offset=list.scrollLeft
  list.replaceChildren()
  $('openTabs').replaceChildren()
  $('tabList').disabled=!openIds.length
  showTabList(false)
  for(const i of openIds){
    const active=i===current, name=notes[i].name
    const tab=document.createElement('div')
    tab.className=active?'tab active':'tab'
    tab.setAttribute('role','presentation')
    tab.draggable=true
    const btn=document.createElement('button')
    btn.id='tab-'+i
    btn.setAttribute('role','tab')
    btn.setAttribute('aria-controls','sheets')
    btn.setAttribute('aria-selected',active)
    btn.tabIndex=active?0:-1
    btn.innerHTML=icon('file')+'<span>'+esc(name)+'</span>'
    btn.title=name
    btn.onclick=()=>showNote(i)
    btn.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End','Delete'].includes(e.key))return
      e.preventDefault()
      if(e.key==='Delete')closeTab(i)
      else if(e.key==='Home'||e.key==='End')showNote(openIds.at(e.key==='Home'?0:-1))
      else cycleTab(e.key==='ArrowLeft'?-1:1)
      const target=$('tab-'+current)||$('addTab')
      target.focus()
    }
    const close=document.createElement('button')
    close.className='closeTab'
    close.id='close-'+i
    close.innerHTML=icon('close')
    close.onclick=()=>closeTab(i)
    tab.onmousedown=e=>{if(e.button===1)e.preventDefault()}
    tab.onauxclick=e=>{if(e.button===1)closeTab(i)}
    tab.ondragstart=e=>{
      dragId=i
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('text/plain',name)
    }
    tab.ondragover=e=>{
      if(dragId===null||dragId===i)return
      e.preventDefault()
      tab.classList.add('drop')
    }
    tab.ondragleave=()=>tab.classList.remove('drop')
    tab.ondragend=()=>{dragId=null;$$('.tab.drop').forEach(t=>t.classList.remove('drop'))}
    tab.ondrop=e=>{
      e.preventDefault()
      if(dragId===null||dragId===i)return
      const target=openIds.indexOf(i)
      openIds.splice(openIds.indexOf(dragId),1)
      openIds.splice(target,0,dragId)
      dragId=null
      drawTabs()
    }
    tab.append(btn,close)
    list.append(tab)
    markTab(i)
    const item=document.createElement('button')
    item.innerHTML=icon(active?'check':'file')+'<span>'+esc(name)+'</span>'
    item.classList.toggle('active',active)
    item.onclick=()=>{showNote(i);showTabList(false)}
    $('openTabs').append(item)
  }
  list.scrollLeft=offset
  if(current>=0){
    $('sheets').setAttribute('aria-labelledby','tab-'+current)
    $('tab-'+current).parentElement.scrollIntoView({inline:'nearest',block:'nearest'})
  }else $('sheets').removeAttribute('aria-labelledby')
}
function cycleTab(step){
  if(openIds.length)showNote(openIds[(openIds.indexOf(current)+step+openIds.length)%openIds.length])
}
function closeTab(i){
  const index=openIds.indexOf(i)
  if(index<0)return
  lastClosed=i
  openIds.splice(index,1)
  if(i===current)showNote(openIds[index]??openIds.at(-1)??-1)
  else drawTabs()
  if(notes[i].changed)toast('修改暂存在文件列表中，刷新前请下载保存')
}
$('tabs').addEventListener('wheel',e=>{
  const el=$('tabs')
  if(el.scrollWidth>el.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){
    e.preventDefault()
    el.scrollLeft+=e.deltaY
  }
},{passive:false})
$('tabList').onclick=()=>showTabList($('openTabs').hidden)
document.addEventListener('click',e=>{if(!e.target.closest('#tabList'))showTabList(false)})
$('reopen').onclick=()=>showNote(lastClosed)
function rememberCaret(){
  const selection=getSelection()
  const node=selection.focusNode
  if(current<0||mode!=='write'||!node||!doc.contains(node))return
  const block=(node.parentElement||node).closest('[data-index]')
  if(block)notes[current].caret={line:block.dataset.index,offset:selection.focusOffset}
}
doc.addEventListener('focusout',rememberCaret)
function rememberNote(){
  if(current<0)return
  rememberCaret()
  notes[current].view={
    mode,selected,ignoreSelection,start:text.selectionStart,end:text.selectionEnd,
    top:text.scrollTop,left:text.scrollLeft,preview:paper.scrollTop,
    draft:$('ask').value,chat:[...$('chat').childNodes],chatTop:$('chat').scrollTop
  }
}
function showNote(i){
  if(current===i)return
  rememberNote()
  if(!$('search').hidden)search(false)
  current=i
  const note=notes[i],view=note?.view
  if(note&&!openIds.includes(i))openIds.push(i)
  $('empty').hidden=!!note
  $('sheets').hidden=!note
  $('ai').inert=!note
  for(const id of ['find','save'])$(id).disabled=!note
  $$('.modes button').forEach(b=>b.disabled=!note)
  drawTree()
  drawTabs()
  document.title=(note?note.name+' · ':'')+'屿写'
  text.value=note?.body??''
  selected=view?.selected??''
  ignoreSelection=view?.ignoreSelection??false
  text.setSelectionRange(view?.start??0,view?.end??0)
  $('ask').value=view?.draft??''
  $('chat').replaceChildren(...(view?.chat??[]))
  $('chat').scrollTop=view?.chatTop??0
  if(!note){
    $('heads').replaceChildren()
    $('context').textContent='未选择文档'
    for(const id of ['state','modeLabel','position','words'])$(id).textContent=''
    return
  }
  $('state').innerHTML=icon('file')+(note.changed?'临时更改 · Ctrl+S 下载':note.local?'本地副本':'本地示例')
  if(!view&&i===0&&text.value.includes('清晨六点，雾还没有散。')){
    selected='清晨六点，雾还没有散。'
    const offset=text.value.indexOf(selected)+selected.length
    text.setSelectionRange(offset,offset)
    reply('让这句话更有画面感',selected,'清晨六点，薄雾还挂在海面，远处的灯塔只露出一点白。','润色建议')
  }
  updateContext()
  skip='restore'
  setMode(view?.mode??(note.body?mode:'source'))
  if(mode==='write'&&note.caret){
    const span=doc.querySelector('[data-index="'+note.caret.line+'"] [contenteditable]')
    if(span?.firstChild){
      span.focus({preventScroll:true})
      getSelection().collapse(span.firstChild,Math.min(note.caret.offset,span.firstChild.length))
    }
  }
  text.scrollTop=view?.top??0
  text.scrollLeft=view?.left??0
  paper.scrollTop=view?.preview??0
  highlightHeading()
  requestAnimationFrame(()=>{if(skip==='restore')skip=null})
}
function closeMobile(){
  if(narrow.matches){layout.left=layout.toc=false;drawLayout()}
}
function updateState(){
  notes[current].body=text.value
  if(!notes[current].changed){notes[current].changed=true;markTab(current)}
  $('state').innerHTML=icon('file')+'临时更改 · Ctrl+S 下载'
  if(selected&&!text.value.includes(selected)){selected='';updateContext()}
}
function paint(){
  const lines=text.value.split('\n')
  $('nums').textContent=lines.map((_,i)=>i+1).join('\n')
  $('mirror').innerHTML=lines.map(line=>{
    let s=esc(line)
    if(/^#{1,6} /.test(line))s='<span class="h">'+s+'</span>'
    else if(/^>/.test(line))s='<span class="q">'+s+'</span>'
    else if(/^!\[/.test(line))s='<span class="h">'+s.replace('](',']</span><span class="q">(')+'</span>'
    else s=s.replace(/^(- \[.\]|- )/,'<span class="h">$1</span>')
    if(selected&&line===selected)s='<span class="sel">'+s+'</span>'
    return s
  }).join('\n')+'\n'
  $('mirror').scrollTop=$('nums').scrollTop=text.scrollTop
  $('mirror').scrollLeft=text.scrollLeft
}
function position(){
  const prev=text.value.slice(0,text.selectionStart)
  $('position').textContent=mode==='write'?'':'行 '+prev.split('\n').length+'，列 '+(prev.length-prev.lastIndexOf('\n'))
}
function refresh(){
  paint()
  position()
  $('words').textContent=text.value.replace(/\s/g,'').length+' 字符'
  $('heads').replaceChildren()
  text.value.split('\n').forEach((line,i)=>{
    const match=line.match(/^(#{1,6})\s+(.+)/)
    if(!match)return
    const b=document.createElement('button')
    b.dataset.index=i
    b.style.paddingLeft=(9+(match[1].length-1)*15)+'px'
    b.innerHTML='<span>'+esc(match[2])+'</span>'
    b.onclick=()=>{jump(i);closeMobile()}
    $('heads').append(b)
  })
  highlightHeading()
}
function highlightHeading(line){
  if(line===undefined){
    if(mode==='write')line=Array.from(doc.children).findLast(el=>el.offsetTop-doc.offsetTop<=paper.scrollTop+60)?.dataset.index??0
    else line=Math.floor(text.scrollTop/parseFloat(getComputedStyle(text).lineHeight))
  }
  const buttons=$$('#heads button')
  const hot=buttons.findLast(b=>Number(b.dataset.index)<=line)||buttons[0]
  buttons.forEach(b=>b.classList.toggle('active',b===hot))
}
let skip=null
function jump(i){
  skip='all'
  text.scrollTop=i*parseFloat(getComputedStyle(text).lineHeight)
  const el=doc.querySelector('[data-index="'+i+'"]')
  if(el)paper.scrollTop=el.offsetTop-doc.offsetTop-18
  highlightHeading(i)
  requestAnimationFrame(()=>requestAnimationFrame(()=>skip=null))
}
function follow(from,to){
  if(skip||mode!=='split'||!sync)return
  const range=from.scrollHeight-from.clientHeight
  if(range<=0)return
  skip=to
  to.scrollTop=(to.scrollHeight-to.clientHeight)*from.scrollTop/range
  requestAnimationFrame(()=>skip=null)
}
text.onscroll=()=>{
  $('mirror').scrollTop=$('nums').scrollTop=text.scrollTop
  $('mirror').scrollLeft=text.scrollLeft
  if(!skip)highlightHeading()
  follow(text,paper)
}
paper.onscroll=()=>{
  follow(paper,text)
  if(!skip||skip===text)highlightHeading()
}

function changeLine(i,s){
  const lines=text.value.split('\n')
  lines[i]=s
  text.value=lines.join('\n')
  updateState()
  refresh()
}
function render(){
  const nodes=[]
  text.value.split('\n').forEach((s,i)=>{
    if(!s.trim())return
    const tag=s.match(/^(#{1,6}\s+|>\s?|- \[[xX ]\] |- )/)
    const prefix=tag?.[0]||''
    const el=document.createElement(prefix.startsWith('#')?'h'+prefix.trim().length:prefix.startsWith('>')?'blockquote':prefix.startsWith('- [')?'label':s.match(/^!\[.*\]\(\.\/assets\/coast\.png\)$/)?'figure':'p')
    el.dataset.index=i
    if(el.tagName==='FIGURE'){
      el.innerHTML='<img src="./assets/coast.png" alt="白色灯塔" width="2172" height="724" style="height:auto">'
    }else{
      if(el.tagName==='LABEL'){
        const box=document.createElement('input')
        box.type='checkbox'
        box.checked=/x/i.test(prefix)
        box.onchange=()=>{
          changeLine(i,(box.checked?'- [x] ':'- [ ] ')+el.querySelector('span').textContent)
          render()
        }
        el.append(box)
      }
      if(prefix==='- ')el.append('• ')
      const content=document.createElement('span')
      content.textContent=s.slice(prefix.length)
      if(mode==='write'){
        content.contentEditable='plaintext-only'
        content.oninput=()=>changeLine(i,prefix+content.textContent.replace(/\n/g,' '))
        content.onkeydown=e=>{
          if(e.key==='Enter'&&!e.isComposing){
            e.preventDefault()
            const lines=text.value.split('\n')
            const selection=getSelection()
            const cursor=selection.focusOffset
            const value=content.textContent
            lines[i]=prefix+value.slice(0,cursor)
            lines.splice(i+1,0,value.slice(cursor)||'\u200b')
            text.value=lines.join('\n')
            updateState();refresh();render()
            const next=doc.querySelector('[data-index="'+(i+1)+'"] span')
            if(next){next.focus();getSelection().collapse(next.firstChild,0)}
          }
        }
      }
      el.append(content)
    }
    nodes.push(el)
  })
  doc.replaceChildren(...nodes)
}
text.oninput=()=>{notes[current].caret=null;updateState();refresh();render()}
text.onkeyup=text.onclick=position
function updateContext(){
  $('context').innerHTML=icon('file')+'<span>'+esc(selected&&!ignoreSelection?'已选文字 · '+selected.length+' 字符':notes[current].name)+'</span>'
}
function selectForAI(s){
  selected=s.trim();ignoreSelection=false;updateContext();paint()
}
text.onselect=()=>{
  if(text.selectionStart!==text.selectionEnd)selectForAI(text.value.slice(text.selectionStart,text.selectionEnd))
}
text.onmouseup=()=>{if(text.selectionStart===text.selectionEnd)selectForAI('')}
doc.onmouseup=()=>selectForAI(getSelection().toString())
$('context').onclick=()=>{if(!selected)return toast('在正文中选择文字后，可切换引用范围');ignoreSelection=!ignoreSelection;updateContext()}
function reply(request,quoted,answer,title){
  const user=document.createElement('div')
  user.className='user'
  if(quoted)user.innerHTML='<p>'+esc(quoted.slice(0,100))+'</p>'
  user.append(request)
  const section=document.createElement('div')
  section.className='answer'
  section.innerHTML='<strong>'+icon('spark')+esc(title)+'</strong><p>'+esc(answer)+'</p><div class="actions">'+
     (quoted?'<button class="primary">'+icon('replace')+'替换选区</button>':'')+
     '<button class="insert">'+icon('plus')+(quoted?'插入下方':'插入文末')+'</button><button class="copy" aria-label="复制" data-tip="复制">'+icon('copy')+'</button></div>'
  $('chat').append(user,section)
  section.querySelector('.copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(answer);toast('已复制')}catch{toast('请选中文字复制')}
  }
  function apply(replace){
    const raw=text.value
    const at=quoted?raw.indexOf(quoted):raw.length
    if(at<0||quoted&&at!==raw.lastIndexOf(quoted))return toast('原文已变化或有多处匹配，请重新选择')
    const idx=raw.indexOf('\n',at+quoted.length)
    const end=idx===-1?raw.length:idx
    const next=replace?raw.slice(0,at)+answer+raw.slice(at+quoted.length):raw.slice(0,end)+'\n'+answer+raw.slice(end)
    text.value=next
    selected='';updateContext();updateState();refresh();render()
    const btn=section.querySelector('.insert')
    const swap=section.querySelector('.primary')
    if(swap)swap.hidden=true
    btn.innerHTML=icon('undo')+'撤销本次修改'
    btn.onclick=()=>{
      if(text.value!==next)return toast('文档已有其他修改，无法直接撤销')
      text.value=raw;updateState();refresh();render()
      if(swap)swap.hidden=false
      btn.innerHTML=icon('plus')+(quoted?'插入下方':'插入文末')
      btn.onclick=()=>apply(false)
    }
  }
  if(quoted)section.querySelector('.primary').onclick=()=>apply(true)
  section.querySelector('.insert').onclick=()=>apply(false)
  $('chat').scrollTop=$('chat').scrollHeight
}
$('reset').onclick=()=>{$('chat').replaceChildren();$('ask').value='';selectForAI('');$('ask').focus()}
function demo(request){
  const q=ignoreSelection?'':selected
  const from=q||text.value
  if(!from.trim())return toast('先写一点内容')
  if(request.includes('摘要')){
    const headings=from.split('\n').filter(s=>/^## /.test(s)).map(s=>s.slice(3).replace(/^\d+ +/,''))
    reply(request,q,headings.length?'文档包含'+headings.join('、')+'。':from.slice(0,80),'摘要演示')
  }else if(q==='清晨六点，雾还没有散。'&&request.includes('润色')){
    reply(request,q,'清晨六点，海雾未散，灯塔的轮廓在晨光中若隐若现。','润色建议')
  }else{
    const n=from.split('\n').filter(s=>s.trim()).length
    const p=document.createElement('p')
    p.textContent='当前为离线演示，已引用 '+n+' 行内容。可试用「摘要」，或选中“清晨六点，雾还没有散。”体验润色。'
    $('chat').append(p)
    $('chat').scrollTop=$('chat').scrollHeight
  }
  $('ask').value=''
}
$('polish').onclick=()=>demo('润色这段文字')
$('brief').onclick=()=>demo('生成摘要')
$('send').onclick=()=>{if($('ask').value.trim())demo($('ask').value.trim());else $('ask').focus()}
$('ask').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('send').click()}}
function addNote(name,body,local=false){
  const id=notes.push({name,body,local})-1
  $('tree').hidden=false
  $('folder').setAttribute('aria-expanded','true')
  showNote(id)
  if(!body)text.focus()
  closeMobile()
}
let untitled=0
$('new').onclick=$('addTab').onclick=$('emptyNew').onclick=()=>addNote('未命名 '+(++untitled)+'.md','')
$('open').onclick=$('openFile').onclick=$('emptyOpen').onclick=()=>$('upload').click()
$('upload').onchange=async e=>{
  const files=Array.from(e.target.files)
  e.target.value=''
  for(const f of files){
    if(f.size>200000){toast('已跳过大于 200 KB 的文档');continue}
    try{addNote(f.name,await f.text(),true)}catch{toast('文件读取失败')}
  }
}
$('save').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text.value.replaceAll('\u200b','')],{type:'text/markdown;charset=utf-8'}))
  a.download=notes[current].name.replace(/\.(md|txt|markdown)$/i,'')+'.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
$('settings').onclick=()=>toast('设置页面将在后续版本开放')
$('more').onclick=()=>{
  $('menu').hidden=!$('menu').hidden
  $('more').setAttribute('aria-expanded',!$('menu').hidden)
}
document.addEventListener('click',e=>{
  if(!e.target.closest('#more')){$('menu').hidden=true;$('more').setAttribute('aria-expanded','false')}
})
$('theme').onclick=()=>{
 const dark=document.documentElement.classList.toggle('dark')
 $('theme').innerHTML=icon('moon')+(dark?'浅色外观':'深色外观')
}
$('keys').onclick=$('shortcuts').onclick=()=>$('help').showModal()
$('exit').onclick=()=>$('help').close()
let hits=[],hit=0
function findMatches(){
  const s=$('query').value.toLowerCase()
  const str=text.value.toLowerCase()
  hits=[];hit=0
  if(s)for(let pos=str.indexOf(s);pos>=0;pos=str.indexOf(s,pos+s.length))hits.push(pos)
  showMatch()
}
function showMatch(){
  $$('#doc .hit').forEach(el=>el.classList.remove('hit'))
  $('matches').textContent=hits.length?(hit+1)+' / '+hits.length:($('query').value?'0 / 0':'')
  if(!hits.length)return
  const line=text.value.slice(0,hits[hit]).split('\n').length-1
  doc.querySelector('[data-index="'+line+'"]')?.classList.add('hit')
  jump(line)
  text.setSelectionRange(hits[hit],hits[hit]+$('query').value.length)
}
$('query').oninput=findMatches
$('search').onsubmit=e=>{e.preventDefault();if(hits.length){hit=(hit+1)%hits.length;showMatch()}}
$('prev').onclick=()=>{if(hits.length){hit=(hit+hits.length-1)%hits.length;showMatch()}}
$('query').onkeydown=e=>{if(e.shiftKey&&e.key==='Enter'){e.preventDefault();$('prev').click()}}
function search(on){
  $('search').hidden=!on
  $('find').setAttribute('aria-pressed',on)
  if(on){$('query').select();$('query').focus();findMatches()}
  else $$('#doc .hit').forEach(el=>el.classList.remove('hit'))
}
$('find').onclick=()=>search($('search').hidden)
$('closeSearch').onclick=()=>search(false)
document.addEventListener('keydown',e=>{
  if(e.isComposing||$('help').open)return
  const k=e.key.toLowerCase()
  if(e.altKey&&(k==='['||k===']')){
    e.preventDefault()
    cycleTab(k==='['?-1:1)
    return
  }
  if(k==='escape'){
    if(!$('openTabs').hidden)showTabList(false)
    else if(!$('menu').hidden)$('more').click()
    else if(!$('search').hidden)search(false)
    else if(savedLayout)$('focus').click()
    else if(narrow.matches){layout.left=layout.toc=layout.right=false;drawLayout()}
    return
  }
  const id=e.altKey?({'1':'left','2':'outline','3':'right'})[k]:e.ctrlKey||e.metaKey?({s:'save',o:'open',f:'find'})[k]:k==='f8'?'focus':null
  if(!id)return
  e.preventDefault()
  if(id==='find'&&current>=0)search(true)
  else $(id).click()
})
drawLayout()
showNote(0)
