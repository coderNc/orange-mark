import { test, expect, vi } from 'vitest'
import { httpsAddress, uploadImage } from '../src/features/editor/upload'
import { readTable, writeTable } from '../src/features/editor/table'
test('保留表格对齐、转义和行内标记', () => {
  const text = '| a | b |\n| --- | :---: |\n| **c** | a\\|b |'
  const grid = readTable(text)!
  expect(writeTable(grid)).toBe(text)
  grid.rows[1][0] = 'a|b'
  expect(writeTable(grid)).toContain('a\\|b')
  expect(readTable('a | b\n---|---')).toBeUndefined()
})
test('上传地址与返回值限制', () => {
  for (const url of [
    'http://img.test',
    'javascript:alert(1)',
    'https://a:b@img.test',
    'https://img.test/?key=1',
  ])
    expect(httpsAddress(url, true)).toBeUndefined()
  expect(httpsAddress('https://img.test/a(b)')).toBe('https://img.test/a%28b%29')
})
test('模拟图床确认请求格式，拒绝非 HTTPS 返回值', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { url: 'https://img.test/p.png' } }))
    .mockResolvedValueOnce(Response.json({ url: 'file:///p.png' }))
  vi.stubGlobal('fetch', send)
  try {
    const file = new File(['test'], 'image.png')
    expect(await uploadImage('https://img.test/upload', file, 'test')).toBe(
      'https://img.test/p.png',
    )
    const [, options] = send.mock.calls[0]
    expect(options.body.get('file').name).toBe('image.png')
    expect(options.headers.Authorization).toBe('Bearer test')
    expect(options.redirect).toBe('error')
    await expect(uploadImage('https://img.test/upload', file, '')).rejects.toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
})
