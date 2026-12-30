import { syntaxTree } from '@codemirror/language'
import { StateField, type EditorState } from '@codemirror/state'
import { WidgetType, Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { readTable, type Grid } from './table'

class TableBlock extends WidgetType {
  constructor(
    readonly grid: Grid,
    readonly first: number,
    readonly last: number,
  ) {
    super()
  }
  toDOM() {
    const box = document.createElement('div')
    box.className = 'live-grid'
    const table = document.createElement('table')
    table.title = '双击编辑单元格，右键调整行列'
    table.dataset.line = String(this.first)
    table.dataset.end = String(this.last)
    this.grid.rows.forEach((row, i) => {
      const tr = table.insertRow()
      row.forEach((text, j) => {
        const cell = document.createElement(i ? 'td' : 'th')
        cell.textContent = text.replaceAll('\\|', '|')
        const align = this.grid.align[j]
        cell.style.textAlign = align.endsWith(':')
          ? align.startsWith(':')
            ? 'center'
            : 'right'
          : 'left'
        tr.append(cell)
      })
    })
    box.append(table)
    return box
  }
}
function tables(state: EditorState) {
  const items = []
  const sel = state.selection.main
  const root = syntaxTree(state).topNode
  for (let node = root.firstChild; node; node = node.nextSibling) {
    if (node.name !== 'Table' || (sel.from <= node.to && sel.to >= node.from)) continue
    const grid = readTable(state.sliceDoc(node.from, node.to))
    if (!grid) continue
    const first = state.doc.lineAt(node.from).number,
      last = state.doc.lineAt(node.to).number
    items.push(
      Decoration.replace({ block: true, widget: new TableBlock(grid, first, last) }).range(
        node.from,
        node.to,
      ),
    )
  }
  return Decoration.set(items)
}
export const liveTables = StateField.define<DecorationSet>({
  create: tables,
  update(prev, tr) {
    if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state)) return tables(tr.state)
    if (tr.selection) {
      const old = tr.startState.selection.main,
        sel = tr.selection.main
      if (
        !old.empty ||
        !sel.empty ||
        tr.state.doc.lineAt(old.head).number !== tr.state.doc.lineAt(sel.head).number
      )
        return tables(tr.state)
    }
    return prev
  },
  provide: (field) => EditorView.decorations.from(field),
})
