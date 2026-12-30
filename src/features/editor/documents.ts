import { EditorState, type Text } from '@codemirror/state'
interface Snapshot {
  main?: import('@codemirror/view').EditorView
  mirror?: (changes: import('@codemirror/state').ChangeSet) => void
  state: EditorState
  top: number
  left: number
  previewTop: number
  saved?: Text
}
export class DocumentManager {
  private docs = new Map<string, Snapshot>()
  remove(id: string) {
    this.docs.delete(id)
  }
  create(id: string, content: string) {
    const state = EditorState.create({ doc: content })
    this.docs.set(id, { state, top: 0, left: 0, previewTop: 0, saved: state.doc })
  }
  get(id: string) {
    const doc = this.docs.get(id)
    if (!doc) throw new Error('找不到文档 ' + id)
    return doc
  }
  changed(id: string) {
    const d = this.get(id)
    return !d.saved?.eq(d.state.doc)
  }
  content(id: string) {
    return this.get(id).state.doc.toString()
  }
}
export const documents = new DocumentManager()
