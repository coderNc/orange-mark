import { describe, it, expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { visible, join, leaf, parent } from '../src/features/workspace/library'
import { useWorkspace } from '../src/stores/workspace'
import { documents } from '../src/features/editor/documents'

describe('目录工作区', () => {
  it('关闭祖先目录会隐藏全部子项，重新展开保留内层状态', () => {
    const paths = ['资料', '资料/语法', '资料/语法/标题.md', '资料/目录.md', '总览.md']
    const entries = paths.map((path) => ({
      path,
      folder: !path.endsWith('.md'),
      modified: 0,
      size: 0,
    }))
    expect(visible(entries, ['资料/语法']).map((e) => e.path)).toEqual(['资料', '总览.md'])
    expect(visible(entries, ['资料']).map((e) => e.path)).toEqual([
      '资料',
      '资料/语法',
      '资料/目录.md',
      '总览.md',
    ])
    expect(visible(entries, ['资料', '资料/语法']).map((e) => e.path)).toEqual(paths)
    for (const item of paths) expect(join(parent(item), leaf(item))).toBe(item)
  })
  it('打开文件夹时保留有修改或 AI 草稿的示例及未命名文档', () => {
    setActivePinia(createPinia())
    const ws = useWorkspace()
    ws.notes[0].dirty = true
    ws.notes[1].draft = '草稿'
    const newId = ws.create()
    ws.hideSamples()
    expect(ws.notes).toHaveLength(3)
    expect(ws.active).toBe(newId)
    expect(ws.dirty).toBe(true)
  })
  it('按文件句柄重开标签，回收后解除原编辑器状态', () => {
    setActivePinia(createPinia())
    const ws = useWorkspace()
    const file = { id: 32, version: 1, name: 'x.md', path: '资料/x.md', bom: false, eol: 'LF' }
    const a = ws.bind({ file, content: 'A' })
    ws.close(a.id)
    const b = ws.bind({ file, content: 'B' })
    expect(b.id).toBe(a.id)
    expect(documents.content(a.id)).toBe('A')
    ws.forget(b.id)
    expect(ws.tabs).not.toContain(b.id)
    expect(() => documents.get(b.id)).toThrow()
  })
})
