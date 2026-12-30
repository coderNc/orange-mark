const originals = new WeakMap<Element, Element>()
export function matches(old: Element, next: Element) {
  return (originals.get(old) ?? old).isEqualNode(next)
}
function button(label: string, action: () => void) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.onclick = action
  return b
}
let sequence = 0
async function diagram(pre: HTMLElement, source: string) {
  if (source.length > 12000 || /%%\{|^\s*---|^\s*click\b|https?:|@import|url\s*\(/im.test(source))
    throw Error()
  const { default: mermaid } = await import('mermaid')
  if (!pre.isConnected) return
  mermaid.initialize({ securityLevel: 'strict', maxEdges: 200 })
  const { svg } = await mermaid.render('omchart' + ++sequence, source)
  if (!pre.isConnected) return
  const image = document.createElement('img')
  image.alt = 'Mermaid 图表'
  image.className = 'diagram'
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await image.decode()
  pre.append(image)
  pre.querySelector('code')!.hidden = true
}
async function decorate(pre: HTMLElement, readonly = false) {
  const code = pre.querySelector('code')
  if (!code) return
  const lang = code.className.match(/language-([^\s]+)/)?.[1].toLowerCase() ?? ''
  const source = code.textContent ?? ''
  const header = document.createElement('div')
  header.className = 'snippet'
  const title = document.createElement('span')
  title.textContent = lang || '纯文本'
  const copy = button('复制', async () => {
    try {
      await navigator.clipboard.writeText(source)
      copy.textContent = '已复制'
    } catch {
      copy.textContent = '复制失败'
    }
    window.setTimeout(() => (copy.textContent = '复制'), 1600)
  })
  header.append(title, copy)
  pre.prepend(header)
  if (lang === 'mermaid' && !readonly) {
    await diagram(pre, source)
      .then(() => {
        if (!code.hidden) return
        const toggle = button('源码', () => {
          code.hidden = !code.hidden
          pre.querySelector('img')!.hidden = !code.hidden
          toggle.textContent = code.hidden ? '源码' : '图表'
        })
        copy.before(toggle)
      })
      .catch(() => (title.textContent = 'Mermaid · 无法渲染，已显示源码'))
  } else if (lang && source.length < 40000) {
    await import('./highlight')
      .then((m) => m.color(code, source, lang))
      .catch(() => {
        title.textContent = lang + ' · 纯文本'
      })
  }
}
export function enhance(root: HTMLElement, readonly = false) {
  const pending: Promise<void>[] = []
  for (const block of root.children) {
    if (
      originals.has(block) ||
      !(block.matches('pre,table[data-end]') || block.querySelector('pre'))
    )
      continue
    originals.set(block, block.cloneNode(true) as Element)
    if (!readonly && block instanceof HTMLTableElement && block.dataset.end) {
      const caption = block.createCaption()
      const edit = button('编辑表格', () => {})
      edit.dataset.edit = 'table'
      caption.append(edit)
    }
    if (block instanceof HTMLPreElement) pending.push(decorate(block, readonly))
    else block.querySelectorAll('pre').forEach((pre) => pending.push(decorate(pre, readonly)))
  }
  return Promise.all(pending)
}
