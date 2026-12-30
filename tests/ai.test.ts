import { beforeEach, test, expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EditorSelection } from '@codemirror/state'
import { documents } from '../src/features/editor/documents'
import { useSettings } from '../src/stores/settings'
import {
  changes,
  conversation,
  send,
  stop,
  changeSession,
  clearChat,
  sessions,
} from '../src/features/ai/chat'
import type { Note } from '../src/stores/workspace'
const ipc = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke: ipc, Channel: class {} }))
function setup(id: string) {
  const note: Note = { id, name: id, draft: '改写', mode: 'split', dirty: false }
  documents.create(id, '开始正文结束')
  return note
}
beforeEach(() => {
  setActivePinia(createPinia())
  Object.assign(useSettings().prefs, { aiAddress: 'https://example.org/chat', aiModel: 'test' })
  ipc.mockReset().mockResolvedValue(undefined)
})
test('单个文档的会话隔离草稿与参考资料，成功后不重复发送', async () => {
  const n = setup('multi')
  const first = conversation(n)
  first.refs.push({ label: '注释', text: '只发送一次' })
  changeSession(n)
  expect(n.draft).toBe('')
  expect(conversation(n).refs).toHaveLength(0)
  n.draft = '另外一个问题'
  changeSession(n, 0)
  expect(n.draft).toBe('改写')
  await send(n)
  const call = ipc.mock.calls[0][1]
  expect(call.request.messages.at(-1).content).toContain('只发送一次')
  call.channel.onmessage({ delta: '收到', done: true })
  expect(first.refs).toHaveLength(0)
  clearChat(n)
  expect(sessions(n).items).toHaveLength(1)
  expect(n.draft).toBe('另外一个问题')
})
test('仅发送选区，完成前不产生替换建议', async () => {
  const n = setup('one'),
    doc = documents.get(n.id)
  doc.state = doc.state.update({ selection: EditorSelection.single(2, 4) }).state
  const c = conversation(n)
  c.edit = true
  await send(n)
  const { channel, request } = ipc.mock.calls[0][1]
  expect(request.messages.at(-1).content).toContain('正文')
  expect(request.messages.at(-1).content).not.toContain('开始')
  channel.onmessage({ delta: '原文', done: false })
  expect(c.proposal).toBeUndefined()
  channel.onmessage({ delta: '', done: true })
  expect(changes(c.proposal!)).toEqual({ prefix: '', removed: '正', added: '原', suffix: '文' })
  expect(doc.state.doc.toString()).toBe('开始正文结束')
})
test('移除引用、停止及晚到数据不会影响下一轮或其他文档', async () => {
  const a = setup('a'),
    b = setup('b'),
    c = conversation(a)
  c.include = false
  await send(a)
  const { request, channel } = ipc.mock.calls[0][1]
  expect(request.messages.at(-1).content).toBe('改写')
  stop(c)
  expect(ipc.mock.calls[1][0]).toBe('ai_cancel')
  channel.onmessage({ delta: '晚到', done: true })
  expect(c.turns[0].answer).toBe('')
  expect(conversation(b).turns).toHaveLength(0)
})
test('切换接口不带入旧会话', async () => {
  const a = setup('model')
  await send(a)
  ipc.mock.calls[0][1].channel.onmessage({ delta: '上轮', done: true })
  conversation(a).memory = true
  useSettings().prefs.aiAddress = 'https://new.example/chat'
  a.draft = '第二轮'
  await send(a)
  expect(ipc.mock.calls[1][1].request.messages).toHaveLength(2)
})
