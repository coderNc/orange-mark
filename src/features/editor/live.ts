import { syntaxTree } from '@codemirror/language'
import type { Images } from './images'
import type { Range } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view'

class Task extends WidgetType {
  constructor(
    readonly at: number,
    readonly checked: boolean,
  ) {
    super()
  }
  eq(other: Task) {
    return this.at === other.at && this.checked === other.checked
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'inline-task'
    box.setAttribute('aria-label', '切换任务完成状态')
    box.checked = this.checked
    box.addEventListener('change', () => {
      if (view.composing || !/^\[[ xX]\]$/.test(view.state.sliceDoc(this.at, this.at + 3))) {
        box.checked = this.checked
        return
      }
      view.dispatch({
        changes: { from: this.at + 1, to: this.at + 2, insert: box.checked ? 'x' : ' ' },
        userEvent: 'input.task',
      })
    })
    return box
  }
}

class Picture extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
  ) {
    super()
  }
  eq(other: Picture) {
    return other.src === this.src && other.alt === this.alt
  }
  toDOM(view: EditorView) {
    const image = document.createElement('img')
    image.src = this.src
    image.alt = this.alt
    image.className = 'inline-picture'
    image.addEventListener('load', () => view.requestMeasure(), { once: true })
    return image
  }
  ignoreEvent() {
    return false
  }
}

function styling(view: EditorView, images: Images) {
  const items: Range<Decoration>[] = []
  const { doc, selection } = view.state
  const start = doc.lineAt(selection.main.from).from
  const end = doc.lineAt(selection.main.to).to
  const tree = syntaxTree(view.state)
  const hide = (from: number, to: number) => {
    if (to > from) items.push(Decoration.replace({}).range(from, to))
  }
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        const { name, from: a, to: b } = node
        if (
          name === 'FencedCode' ||
          name === 'CodeBlock' ||
          name === 'HTMLBlock' ||
          name === 'Table'
        )
          return false
        if (a < from || a > to) return
        const active = a <= end && b >= start
        const level = /^ATXHeading([1-6])$/.exec(name)
        if (level || name === 'QuoteMark') {
          const line = doc.lineAt(a)
          items.push(
            Decoration.line({ class: level ? 'live-h' + level[1] : 'live-quote' }).range(line.from),
          )
          if (!active) {
            const last = level ? a + Number(level[1]) : b
            hide(a, last + (last < line.to && doc.sliceString(last, last + 1) === ' ' ? 1 : 0))
          }
        }
        if (active) return
        if (name === 'Image' && doc.lineAt(a).to >= b) {
          const url = node.node.getChild('URL')
          const src = url && images.resolve(doc.sliceString(url.from, url.to).replace(/^<|>$/g, ''))
          if (src) {
            const alt = doc.sliceString(a + 2, b).split(']')[0]
            items.push(Decoration.replace({ widget: new Picture(src, alt) }).range(a, b))
            return false
          }
        }
        if (name === 'StrongEmphasis' || name === 'Emphasis') {
          items.push(
            Decoration.mark({ class: name === 'StrongEmphasis' ? 'font-bold' : 'italic' }).range(
              a,
              b,
            ),
          )
        }
        if (name === 'HorizontalRule') {
          items.push(Decoration.line({ class: 'live-rule' }).range(doc.lineAt(a).from))
        }
        if (name === 'TaskMarker') {
          const widget = new Task(a, doc.sliceString(a + 1, a + 2) !== ' ')
          items.push(Decoration.replace({ widget }).range(a, b))
        } else if (name === 'EmphasisMark' || name === 'StrikethroughMark' || name === 'CodeMark')
          hide(a, b)
        else if (name === 'InlineCode' || name === 'Strikethrough') {
          items.push(
            Decoration.mark({
              class: name === 'InlineCode' ? 'inline-code' : 'inline-strike',
            }).range(a, b),
          )
        } else if (name === 'Link' && doc.lineAt(a).to >= b) {
          const markers = node.node.getChildren('LinkMark')
          if (markers.length === 4 && markers[1].from > a + 1) {
            hide(a, a + 1)
            hide(markers[1].from, b)
            items.push(Decoration.mark({ class: 'inline-link' }).range(a + 1, markers[1].from))
          }
        }
      },
    })
  }
  return Decoration.set(items, true)
}

export const liveStyle = (images: Images) =>
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = styling(view, images)
      }
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.selectionSet ||
          syntaxTree(u.state) !== syntaxTree(u.startState)
        )
          this.decorations = styling(u.view, images)
      }
    },
    { decorations: (p) => p.decorations },
  )
