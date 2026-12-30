import { invoke } from '@tauri-apps/api/core'
import type { Note } from '@/stores/workspace'
import { Images } from './images'
import { parseMarkdown, renderMarkdown } from './markdown'
import './print.css'
const style =
  'body{margin:32px auto;max-width:820px;padding:0 24px;font:16px/1.8 system-ui,sans-serif;color:#292624;overflow-wrap:anywhere}img{max-width:100%;height:auto}h1,h2,h3{line-height:1.4;break-after:avoid}blockquote{padding-left:1em;border-left:3px solid #ff751a;color:#625b56}pre,code{background:#f7f6f4;border-radius:5px}pre{white-space:pre-wrap;padding:14px}td,th{border:1px solid #ddd;padding:6px 12px}th{background:#faf9f7}table{border-collapse:collapse;width:100%}.task{list-style:none}.katex-display{display:block;text-align:center}.link{color:#b84b00;text-decoration:underline}'
export async function publish(
  note: Note,
  source: string,
  localImages: boolean,
  print: boolean,
  desktop: boolean,
) {
  const sheet = document.createElement('article')
  sheet.className = 'print-sheet preview'
  const root = document.createElement('div')
  sheet.append(root)
  const images = new Images(
    { ...note, file: note.file && { ...note.file } },
    localImages,
    () => {},
    true,
  )
  const name = note.name
  const tokens = parseMarkdown(source)
  document.body.append(sheet)
  try {
    // Resolve only Markdown images through the same local file policy as the editor.
    for (const t of tokens)
      for (const child of t.children ?? [])
        if (child.type === 'image') images.resolve(String(child.attrGet('src') ?? ''))
    await images.ready()
    await renderMarkdown(tokens, root, images)
    root.querySelectorAll('.snippet,caption,code[hidden]').forEach((n) => n.remove())
    root.querySelectorAll('input').forEach((n) => (n.disabled = true))
    const missing = root.querySelectorAll('.image-label').length
    const suffix = missing ? '，' + missing + ' 张图片仅显示占位' : ''
    if (print) {
      await Promise.all(Array.from(root.querySelectorAll('img'), (el) => el.decode()))
      await document.fonts.ready
      window.print()
      return '已请求打印，可选择另存为 PDF' + suffix
    }
    // Modern browsers support MathML directly. Remove the font-dependent fallback.
    for (const formula of root.querySelectorAll('.katex')) {
      const math = formula.querySelector('math')
      if (math) formula.replaceWith(math)
    }
    const title = document.createElement('title')
    title.textContent = name
    const html =
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'">' +
      title.outerHTML +
      '<style>' +
      style +
      '</style></head><body>' +
      root.innerHTML +
      '</body></html>'
    if (desktop) {
      const ok = await invoke<boolean>('export_html', { name, content: html })
      return ok ? '已导出 HTML' + suffix : ''
    }
    const a = document.createElement('a')
    a.download = name.replace(/\.(md|markdown|txt)$/i, '') + '.html'
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    return '已请求下载 HTML' + suffix
  } finally {
    sheet.remove()
    images.dispose()
  }
}
