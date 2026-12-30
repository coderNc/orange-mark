import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { CommandRegistry } from '../src/services/commands'
import { DocumentManager } from '../src/features/editor/documents'
import { settingsId, useWorkspace } from '../src/stores/workspace'

describe('工作区', () => {
  it('相同文件名不共享正文，变更检测比对初始文档', () => {
    const docs = new DocumentManager()
    docs.create('a', 'alpha')
    docs.create('b', 'beta')
    const a = docs.get('a')
    a.state = a.state.update({ changes: { from: 0, insert: 'x' } }).state
    expect(docs.content('b')).toBe('beta')
    expect(docs.changed('a')).toBe(true)
    a.state = a.state.update({ changes: { from: 0, to: 1 } }).state
    expect(docs.changed('a')).toBe(false)
  })
  it('设置只有一个标签，拖动和关闭不丢失其他文档', () => {
    setActivePinia(createPinia())
    const ws = useWorkspace()
    const first = ws.active
    ws.show(settingsId)
    ws.show(settingsId)
    expect(ws.tabs).toHaveLength(4)
    ws.move(settingsId, first)
    expect(ws.tabs[0]).toBe(settingsId)
    ws.close(settingsId)
    expect(ws.active).toBe(first)
    ws.cycle(-1)
    expect(ws.active).toBe(ws.tabs.at(-1))
  })
  it('关闭标签后通过文件列表重开', () => {
    setActivePinia(createPinia())
    const ws = useWorkspace()
    const id = ws.create()
    ws.current!.draft = 'hello'
    ws.close(id)
    ws.show(id)
    expect(ws.current?.draft).toBe('hello')
  })
  it('命令 ID 唯一，快捷键忽略中文输入法组合事件', () => {
    let count = 0
    const cmd = { id: 'open', keys: 'Ctrl+O', label: '打开', run: () => count++ }
    const registry = new CommandRegistry().register(cmd)
    expect(() => registry.register(cmd)).toThrow()
    registry.handle({ isComposing: true, key: 'o', ctrlKey: true } as KeyboardEvent)
    expect(count).toBe(0)
    registry.execute('open')
    expect(count).toBe(1)
  })
})
