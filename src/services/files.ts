import { invoke } from '@tauri-apps/api/core'
import { documents } from '@/features/editor/documents'
import type { Note } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'

export interface FileBinding {
  id: number
  version: number
  name: string
  path: string
  bom: boolean
  eol: string
}
const messages = {
  invalidName: '请检查文件名，不能使用隐藏路径、保留名称或特殊字符',
  database: '无法访问本机历史与会话数据库，请检查存储权限和可用空间',
  exists: '目标名称已被占用，请换一个名称',
  missing: '原文件已不在当前位置，请另存为',
  image: '请选择 10 MB 以内的 PNG、JPEG、GIF 或 WebP 图片',
  tooLarge: '文档超过 2 MB，无法读写',
  format: '仅支持 UTF-8 文本，请检查编码',
  extension: '请选择 .md、.markdown 或 .txt 文件',
  read: '无法读取本地文件，请检查访问权限和文件类型',
  write: '写入失败，请检查权限或另存为',
  busy: '目标文件已在工作区中，请选择其他文件名',
  stale: '文件版本已变化，请保留修改并另存为',
  conflict: '磁盘文件已变化，未写入',
}
export interface FileProblem {
  code: keyof typeof messages
  disk?: string | null
}
export function describe(error: unknown) {
  return messages[(error as FileProblem)?.code] || '文件操作失败，请重试'
}
export interface Opened {
  file: FileBinding
  content: string
}
type OpenResult = { Ok: Opened } | { Err: FileProblem }
export function openDocuments() {
  return invoke<OpenResult[]>('open_documents')
}
interface SaveRequest {
  id: number | null
  version: number | null
  name: string
  content: string
  saveAs: boolean
}
type Writer = (payload: SaveRequest) => Promise<FileBinding | null>

// Each writer consumes the previous response's revision. Compare against the
// submitted immutable Text, even if the user typed or undid while it ran.
export class SaveQueue {
  private pending = new Map<string, Promise<boolean>>()
  constructor(
    private write: Writer = (payload) =>
      invoke('save_document', { request: { ...payload, history: useSettings().prefs.history } }),
  ) {}
  save(note: Note, saveAs = false) {
    const previous = this.pending.get(note.id)
    note.saving = true
    const task = (async () => {
      if (previous && !(await previous)) return false
      const snapshot = documents.get(note.id)
      const submitted = snapshot.state.doc
      const file = await this.write({
        id: note.file?.id ?? null,
        version: note.file?.version ?? null,
        name: note.name,
        content: submitted.toString(),
        saveAs,
      })
      if (!file) return false
      snapshot.saved = submitted
      note.file = file
      note.name = file.name
      note.recovered = false
      note.external = false
      note.sample = false
      note.saveError = undefined
      note.dirty = documents.changed(note.id)
      return true
    })()
    this.pending.set(note.id, task)
    const clear = () => {
      if (this.pending.get(note.id) === task) {
        this.pending.delete(note.id)
        note.saving = false
      }
    }
    task.then(clear, clear)
    return task
  }
}
