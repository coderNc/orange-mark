import type { Token } from 'markdown-it'
import type { EditorView } from '@codemirror/view'
import { isolateHistory } from '@codemirror/commands'
import { Bold, Italic, Strikethrough, CodeXml, Link2, Heading2, Quote } from '@lucide/vue'
export const formats = [
  { id: 'bold', label: '加粗', icon: Bold, keys: 'Ctrl+B', mark: '**' },
  { id: 'italic', label: '斜体', icon: Italic, keys: 'Ctrl+I', mark: '*' },
  { id: 'strike', label: '删除线', icon: Strikethrough, keys: 'Ctrl+Shift+X', mark: '~~' },
  { id: 'code', label: '行内代码', icon: CodeXml, keys: 'Ctrl+E', mark: '\x60' },
  { id: 'link', label: '插入链接', icon: Link2, keys: 'Ctrl+L', mark: '[' },
  { id: 'heading', label: '二级标题', icon: Heading2, keys: 'Ctrl+Alt+2', mark: '## ' },
  { id: 'quote', label: '引用', icon: Quote, keys: 'Ctrl+Shift+Q', mark: '> ' },
] as const
export function format(view: EditorView, id: string) {
  const item = formats.find((x) => x.id === id)
  if (!item || view.composing) return
  const { doc, selection } = view.state
  const { from, to } = selection.main
  const mark = item.mark
  const annotations = isolateHistory.of('full')
  if (mark.endsWith(' ')) {
    const first = doc.lineAt(from).number,
      last = doc.lineAt(Math.max(from, to - 1)).number
    const lines = Array.from({ length: last - first + 1 }, (_, i) => doc.line(first + i))
    const remove = lines.every((l) => l.text.startsWith(mark))
    view.dispatch({
      changes: lines.map((l) => ({
        from: l.from,
        to:
          l.from +
          (remove
            ? mark.length
            : id === 'heading'
              ? (l.text.match(/^#{1,6} /)?.[0].length ?? 0)
              : 0),
        insert: remove ? '' : mark,
      })),
      annotations,
      userEvent: 'input.format',
    })
  } else {
    const text = doc.sliceString(from, to)
    const back = id === 'link' ? '](https://)' : mark
    const boldPair =
      from >= 2 && doc.sliceString(from - 2, from) === '**' && doc.sliceString(to, to + 2) === '**'
    const surrounded =
      id !== 'link' &&
      !(
        id === 'italic' &&
        boldPair &&
        !(
          from >= 3 &&
          doc.sliceString(from - 3, from) === '***' &&
          doc.sliceString(to, to + 3) === '***'
        )
      ) &&
      from >= mark.length &&
      doc.sliceString(from - mark.length, from) === mark &&
      doc.sliceString(to, to + mark.length) === mark
    const anchor = surrounded ? from - mark.length : from + mark.length
    const pos = from + mark.length + text.length + 2
    view.dispatch({
      changes: surrounded
        ? { from: from - mark.length, to: to + mark.length, insert: text }
        : { from, to, insert: mark + text + back },
      selection:
        id === 'link' ? { anchor: pos, head: pos + 8 } : { anchor, head: anchor + text.length },
      annotations,
      userEvent: 'input.format',
    })
  }
  view.focus()
}
export function wordCount(text: string) {
  return (
    text.match(
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{Script=Latin}\p{N}]+(?:['’-][\p{Script=Latin}\p{N}]+)*|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}])\p{L})+/gu,
    )?.length ?? 0
  )
}
export function reading(tokens: Token[]) {
  let words = 0
  for (const token of tokens) {
    if (token.type !== 'inline') continue
    words += wordCount(
      (token.children ?? [])
        .map((t) => (t.type === 'text' ? t.content : t.type.endsWith('break') ? ' ' : ''))
        .join(''),
    )
  }
  return { words, minutes: Math.ceil(words / 300) }
}
