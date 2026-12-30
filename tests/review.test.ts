import { expect, test } from 'vitest'
import { mergeParts, splitProposal } from '../src/features/ai/review'
function split(before: string, after: string) {
  return splitProposal({
    id: 'test',
    from: 1,
    to: before.length + 1,
    source: '>' + before + '!',
    insert: after,
  })
}
test('保留未选中的行及其空白，替换选区偏移正确', () => {
  const text = '旧标题\n\n正文\n\n旧结尾'
  const parts = split(text, '新标题\n\n正文\n\n新结尾')
  expect(parts).toHaveLength(2)
  expect(mergeParts(text, parts, [false, true])).toBe('旧标题\n\n正文\n\n新结尾')
})
test('换行、重复段落、插入和删除均能无损重建，超长输入回退到整体审阅', () => {
  const inputs = [
    '',
    '一行',
    '标题\n',
    '正文\n\n正文\n',
    '一行\n正文\n结尾\n',
    '\n\n\n',
    '不同\n'.repeat(1500),
    '片段\n'.repeat(1500),
  ]
  for (const before of inputs)
    for (const after of inputs) {
      const parts = split(before, after)
      expect(
        mergeParts(
          before,
          parts,
          parts.map(() => true),
        ),
      ).toBe(after)
      expect(
        mergeParts(
          before,
          parts,
          parts.map(() => false),
        ),
      ).toBe(before)
    }
})
