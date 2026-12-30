import MarkdownIt from 'markdown-it'
import type { Token } from 'markdown-it'
import { tex } from '@mdit/plugin-tex'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { enhance, matches } from './preview'
import DOMPurify from 'dompurify'
import type { Images } from './images'
const md = new MarkdownIt({ html: false, breaks: true })
const TokenCtor = new md.core.State('', md, {}).Token
md.use(tex, {
  mathFence: true,
  render(content: string, displayMode: boolean) {
    if (content.length < 8000)
      try {
        return katex.renderToString(content, {
          displayMode,
          trust: false,
          maxExpand: 300,
          maxSize: 20,
          strict: 'ignore',
        })
      } catch {
        /* Keep incomplete expressions readable while typing. */
      }
    return '<code title="公式无法解析">' + md.utils.escapeHtml(content) + '</code>'
  },
})
md.renderer.rules.image = (tokens, i, _, context) => {
  const env = context as { images: Images; sources: string[] }
  const t = tokens[i]
  const alt = md.utils.escapeHtml(t.content)
  const src = env.images.resolve(String(t.attrGet('src') ?? ''))
  if (src) return '<img data-picture="' + (env.sources.push(src) - 1) + '" alt="' + alt + '">'
  return '<span class="image-label">[图片 · ' + alt + ']</span>'
}
md.renderer.rules.link_open = () => '<span class="link">'
md.renderer.rules.link_close = () => '</span>'
export function parseMarkdown(source: string) {
  return md.parse(source, {})
}

export function renderMarkdown(
  tokens: Token[],
  root: HTMLElement,
  images: Pick<Images, 'resolve'>,
  readonly = false,
) {
  for (const [index, token] of tokens.entries()) {
    if (token.map && (token.nesting === 1 || token.type === 'fence'))
      token.attrSet('data-line', String(token.map[0] + 1))
    if (token.map && token.type === 'table_open' && !token.level)
      token.attrSet('data-end', String(token.map[1]))
    if (token.type === 'inline' && token.children) {
      const first = token.children[0]
      const item = tokens[index - 2]
      if (
        item?.type === 'list_item_open' &&
        item.map &&
        first?.type === 'text' &&
        /^\[[ xX]\] /.test(first.content)
      ) {
        item.attrSet('class', 'task')
        const checked = first.content[1] !== ' '
        first.content = first.content.slice(4)
        const box = new TokenCtor('html_inline', '', 0)
        box.content =
          '<input type="checkbox" aria-label="任务完成状态" data-task="' +
          (item.map[0] + 1) +
          '"' +
          (checked ? ' checked' : '') +
          '> '
        token.children.unshift(box)
      }
    }
  }
  const sources: string[] = []
  const next = DOMPurify.sanitize(md.renderer.render(tokens, md.options, { images, sources }), {
    FORBID_TAGS: ['style', 'form', 'script'],
    RETURN_DOM_FRAGMENT: true,
  })
  // Keep unaffected blocks mounted, including images and selected text.
  if (!next) {
    root.replaceChildren()
    return
  }
  for (const image of next.querySelectorAll<HTMLImageElement>('img[data-picture]')) {
    const src = sources[Number(image.dataset.picture)]
    if (src) image.src = src
    delete image.dataset.picture
  }
  const oldBlocks = Array.from(root.children)
  const newBlocks = Array.from(next.children)
  const shared = Math.min(oldBlocks.length, newBlocks.length)
  for (let i = 0; i < shared; i++) {
    if (!matches(oldBlocks[i], newBlocks[i])) oldBlocks[i].replaceWith(newBlocks[i])
  }
  for (let i = shared; i < oldBlocks.length; i++) oldBlocks[i].remove()
  for (let i = shared; i < newBlocks.length; i++) root.appendChild(newBlocks[i])
  for (const box of root.querySelectorAll<HTMLInputElement>('input[data-task]')) {
    box.checked = box.defaultChecked
    box.disabled = readonly
  }
  return enhance(root, readonly)
}
export function outline(tokens: Token[]) {
  return tokens.flatMap((token, i) =>
    token.type === 'heading_open' && token.map
      ? [
          {
            level: Number(token.tag[1]),
            line: token.map[0] + 1,
            title: tokens[i + 1].content,
          },
        ]
      : [],
  )
}
