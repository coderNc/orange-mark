import { describe, expect, it } from 'vitest'
import { documents } from '../src/features/editor/documents'
import { relativeImage } from '../src/features/editor/images'
import { SaveQueue, type FileBinding } from '../src/services/files'
import { translate, type Anchor } from '../src/features/editor/scroll'
import type { Note } from '../src/stores/workspace'

const file: FileBinding = {
  id: 8,
  version: 1,
  name: 'test.md',
  path: 'test.md',
  bom: false,
  eol: 'LF',
}
function setup() {
  const n: Note = {
    id: 'queue',
    name: 'test.md',
    mode: 'split',
    dirty: true,
    draft: '',
    file: { ...file },
  }
  documents.create(n.id, 'first')
  const doc = documents.get(n.id)
  const append = (insert: string) => {
    doc.state = doc.state.update({ changes: { from: doc.state.doc.length, insert } }).state
  }
  append('2')
  return { n, append }
}

describe('保存与滚动', () => {
  it('图片仅解析文档目录内的相对路径', () => {
    expect(relativeImage('./assets/%E6%B5%B7%E5%B2%B8%20A/1.png')).toBe('./assets/海岸 A/1.png')
    for (const path of [
      '../a.png',
      '%2e%2e/a.jpg',
      '//host/a.jpg',
      'https://host/b.jpg',
      'file:///C:/c.png',
      'a.svg',
      '%zz.png',
    ]) {
      expect(relativeImage(path)).toBeUndefined()
    }
  })
  it('保存时新增的输入不能误标记为已保存', async () => {
    const { n, append } = setup()
    const queue = new SaveQueue(async () => ({ ...file, version: 2 }))
    const request = queue.save(n)
    append('3')
    expect(await request).toBe(true)
    expect(n.dirty).toBe(true)
    expect(documents.get(n.id).saved?.toString()).toBe('first2')
    expect(documents.content(n.id)).toBe('first23')
  })
  it('同一文件连续写入等待上次响应并使用新版本', async () => {
    const { n, append } = setup()
    const calls: [number | null, string][] = []
    const queue = new SaveQueue(async ({ version, content }) => {
      calls.push([version, content])
      return { ...file, version: version! + 1 }
    })
    const a = queue.save(n)
    append('3')
    const b = queue.save(n)
    expect(n.saving).toBe(true)
    expect(calls).toHaveLength(1)
    await Promise.all([a, b])
    expect(calls).toEqual([
      [1, 'first2'],
      [2, 'first23'],
    ])
    expect(n.file?.version).toBe(3)
    expect(n.dirty).toBe(false)
    expect(n.saving).toBe(false)
  })
  it('取消或失败不重设保存基线', async () => {
    const { n } = setup()
    const cancel = new SaveQueue(async () => null)
    expect(await cancel.save(n, true)).toBe(false)
    const failure = new SaveQueue(async () => {
      throw { code: 'conflict' }
    })
    await expect(failure.save(n)).rejects.toEqual({ code: 'conflict' })
    expect(documents.get(n.id).saved?.toString()).toBe('first')
    expect(n.dirty).toBe(true)
    expect(n.saving).toBe(false)
  })
  it('不同高度的段落在相邻锚点间双向插值', () => {
    const anchors: Anchor[] = [
      [0, 0],
      [100, 500],
      [200, 550],
      [1000, 1500],
    ]
    expect(translate(anchors, 100)).toBe(500)
    expect(translate(anchors, 150)).toBe(525)
    expect(translate(anchors, 525, true)).toBe(150)
    expect(translate(anchors, 1600, true)).toBe(1000)
    expect(translate([[0, 0]], 70)).toBe(0)
  })
})
