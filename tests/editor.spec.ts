import { test, expect } from '@playwright/test'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.cm-editor')).toBeVisible()
})
test('语法树区分围栏与真实任务，原位修改支持撤销', async ({ page }) => {
  const text = [
    '开头',
    '',
    '## 标题',
    '',
    '**强调**、_斜体_、~~删除~~、' +
      String.fromCharCode(96) +
      'x' +
      String.fromCharCode(96) +
      ' 和 [链接](https://example.org)',
    '',
    '- [ ] 父项',
    '  - [x] 子项',
    '',
    '~~~md',
    '# 不能变成标题',
    '- [ ] 不能变成任务',
    '**保留**',
    '~~~',
  ].join('\n')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'edge.md', buffer: Buffer.from(text), mimeType: 'text/markdown' })
  await page.getByRole('button', { name: '所见即所得', exact: true }).click()
  await expect(page.locator('.live-h2')).toHaveText('标题')
  await expect(page.locator('.live-h1')).toHaveCount(0)
  await expect(page.locator('.inline-strike')).toHaveText('删除')
  await expect(page.locator('.inline-code')).toHaveText('x')
  await expect(page.locator('.inline-link')).toHaveText('链接')
  await expect(page.locator('.cm-content')).toContainText('**保留**')
  const boxes = page.locator('.inline-task')
  await expect(boxes).toHaveCount(2)
  await boxes.last().uncheck()
  await page.getByRole('button', { name: '源码', exact: true }).click()
  await expect(page.locator('.cm-content')).toContainText('[ ] 子项')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await expect(page.locator('.cm-content')).toContainText('[x] 子项')
  await expect(page.locator('.tab.active .dirty')).toHaveCount(0)
})
test('同名草稿分别恢复，关闭恢复选项后清除缓存', async ({ page }) => {
  for (const body of ['第一份草稿', '第二份草稿']) {
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: '同名.md', buffer: Buffer.from('标题'), mimeType: 'text/markdown' })
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText(body)
    await page.keyboard.press('Alt+w')
  }
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const request = indexedDB.open('orangemark.recovery')
          request.onsuccess = () => resolve(request.result)
        })
        const count = await new Promise<number>((resolve) => {
          const r = db.transaction('drafts').objectStore('drafts').count()
          r.onsuccess = () => resolve(r.result)
        })
        db.close()
        return count
      }),
    )
    .toBe(2)
  await page.reload()
  await expect(page.locator('.tab-close.dirty')).toHaveCount(2)
  await expect(page.locator('.file-status')).toContainText('已恢复草稿')
  await expect(page.locator('.cm-content')).toContainText('第二份草稿')
  await page.locator('[role=tab][title="同名.md"]').first().click()
  await expect(page.locator('.cm-content')).toContainText('第一份草稿')
  await page.keyboard.press('Control+,')
  await page.getByRole('button', { name: '工作区', exact: true }).click()
  await page.getByRole('switch', { name: '恢复未保存的草稿' }).click()
  await page.reload()
  await expect(page.locator('[role=tab]')).toHaveCount(3)
  await expect(page.locator('.tab-close.dirty')).toHaveCount(0)
})
test('组合输入期间暂停预览，提交后更新正文', async ({ page }) => {
  const input = page.locator('.cm-content')
  await input.click()
  await page.keyboard.press('Control+Home')
  await input.dispatchEvent('compositionstart', { data: '' })
  await page.keyboard.insertText('中文')
  await page.waitForTimeout(220)
  await expect(page.locator('.preview')).not.toContainText('中文')
  await input.dispatchEvent('compositionend', { data: '中文' })
  await expect(page.locator('.preview')).toContainText('中文')
})
test('长文锚点双向滚动与分栏开关', async ({ page }) => {
  const text = Array.from(
    { length: 100 },
    (_, i) => '## 章 ' + i + '\n\n' + (i < 10 ? '\n\n\n正文' : '正文'),
  ).join('\n\n')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'long.md', buffer: Buffer.from(text), mimeType: 'text/markdown' })
  await expect(page.locator('.preview h2')).toHaveCount(100)
  await page.waitForTimeout(250)
  await page.locator('.cm-scroller').evaluate((el) => {
    el.scrollTop = el.scrollHeight * 0.5
  })
  const target = page.locator('.cm-line').filter({ hasText: /^## 章 48$/ })
  await target.waitFor({ state: 'attached' })
  await page.waitForTimeout(100)
  await target.evaluate((line) => {
    const scroller = line.closest('.cm-scroller')!
    scroller.scrollTop += line.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  })
  await expect
    .poll(() =>
      page
        .locator('.preview h2')
        .nth(48)
        .evaluate((h) =>
          Math.abs(
            h.getBoundingClientRect().top - h.closest('.preview')!.getBoundingClientRect().top,
          ),
        ),
    )
    .toBeLessThan(6)
  await page.waitForTimeout(150)
  await page.locator('.preview').evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect
    .poll(() =>
      page
        .locator('.cm-scroller')
        .evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop),
    )
    .toBeLessThan(10)
  await page.getByTitle('同步滚动').click()
  await page.locator('.preview').evaluate((el) => {
    el.scrollTop = 0
  })
  await page.waitForTimeout(100)
  expect(await page.locator('.cm-scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(500)
})
