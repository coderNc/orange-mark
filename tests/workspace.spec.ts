import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.cm-editor')).toBeVisible()
})
test('标签切换时保留独立撤销历史和 AI 草稿', async ({ page }) => {
  const input = page.locator('.cm-content')
  await input.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('orange')
  await page.locator('.composer textarea').fill('草稿 A')
  await page.locator('#app [role=tab]').nth(1).click()
  await expect(page.locator('.composer textarea')).toHaveValue('')
  await expect(input).not.toContainText('orange')
  await page.locator('[role=tab]').first().click()
  await expect(page.locator('.composer textarea')).toHaveValue('草稿 A')
  await expect(input).toContainText('orange')
  await input.click()
  await page.keyboard.press('Control+z')
  await expect(input).not.toContainText('orange')
  await expect(page.locator('.tab-close.dirty')).toHaveCount(0)
})
test('打开多文件、切换三种视图、原文保留和导出', async ({ page }) => {
  const md =
    '## 标题\n\n__保留粗体__\n\n* 特殊格式\n\n<script>window.bad=true</script>\n![图片](https://example.org/img.png)'
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('example.org')) requests.push(r.url())
  })
  await page.locator('input[type=file]').setInputFiles(
    ['a.md', 'b.md'].map((name) => ({
      name,
      buffer: Buffer.from(md),
      mimeType: 'text/markdown',
    })),
  )
  await expect(page.locator('[role=tab]')).toHaveCount(5)
  for (const label of ['所见即所得', '源码', '分栏预览'])
    await page.getByRole('button', { name: label, exact: true }).click()
  await expect(page.locator('.preview h2')).toHaveText('标题')
  expect(requests).toEqual([])
  const promise = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const dl = await promise
  expect(dl.suggestedFilename()).toBe('b.md')
  const stream = await dl.createReadStream()
  const buffers: Buffer[] = []
  for await (const chunk of stream) buffers.push(chunk)
  expect(Buffer.concat(buffers).toString()).toBe(md)
})
test('设置标签单例，主题持久化，任务勾选写回源文', async ({ page }) => {
  await page.locator('.task input').nth(1).check()
  await expect(page.locator('.cm-content')).toContainText('[x] 拍摄岩石纹理')
  for (let i = 0; i < 2; i++) await page.locator('[title^="设置"]').first().click()
  await expect(page.locator('[role=tab][title="设置"]')).toHaveCount(1)
  await page.locator('.settings-page select').first().selectOption('dark')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.locator('.settings-page nav button').nth(1).click()
  await page.getByRole('switch', { name: '显示行号' }).click()
  await page.locator('[role=tab]').first().click()
  await expect(page.locator('.cm-lineNumbers')).toHaveCount(0)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('.cm-content')).toBeVisible()
})
test('快捷键、命令面板、专注与分栏伸缩', async ({ page }) => {
  await page.keyboard.press('F8')
  await expect(page.locator('.left-panel')).toHaveCount(0)
  await expect(page.locator('.assistant')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const divider = page.getByRole('separator', { name: '左栏宽度' })
  await divider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow', '252')
  await divider.dblclick()
  await expect(divider).toHaveAttribute('aria-valuenow', '240')
  await page.keyboard.press('Control+Shift+p')
  await page.getByLabel('搜索命令').fill('file.new')
  await page.keyboard.press('Enter')
  await expect(page.locator('.tab.active')).toContainText('未命名')
  await page.keyboard.press('Alt+w')
  await expect(page.locator('[role=tab]')).toHaveCount(3)
})
test('拖动标签、关闭全部、重开与窄窗口', async ({ page }) => {
  const tabs = page.locator('[role=tab]')
  await tabs.nth(2).dragTo(tabs.first())
  await expect(tabs.first()).toHaveText('灯塔资料.md')
  for (let i = 0; i < 3; i++) await page.locator('.tab-close').first().click()
  await expect(page.locator('.empty')).toBeVisible()
  await page.getByText('重新打开上个标签').click()
  await page.setViewportSize({ width: 800, height: 540 })
  await expect(page.locator('.cm-content')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(800)
})
