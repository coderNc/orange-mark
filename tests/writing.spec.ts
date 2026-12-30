import { test, expect } from '@playwright/test'
const sample = [
  '# 示例',
  '',
  '海岸记录',
  '',
  '| 时间 | 内容 |',
  '| --- | --- |',
  '| 上午 | 观察 |',
  '',
  '散步',
].join('\n')
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: '写作.md', mimeType: 'text/markdown', buffer: Buffer.from(sample) })
  await expect(page.locator('.preview table')).toBeVisible()
})
test('选区格式、切换与撤销，字数和阅读时间', async ({ page }) => {
  const input = page.locator('.cm-content')
  await input.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Shift+End')
  await expect(page.locator('.reading')).toContainText('选中 4 字 · 16 字 · 1 分钟')
  await page
    .getByRole('toolbar', { name: '选区格式' })
    .getByRole('button', { name: '加粗' })
    .click()
  await expect(page.locator('.preview strong')).toHaveText('海岸记录')
  await page.keyboard.press('Control+i')
  await expect(input).toContainText('***海岸记录***')
  await page.keyboard.press('Control+i')
  await expect(input).toContainText('**海岸记录**')
  await page.keyboard.press('Control+b')
  await expect(page.locator('.preview strong')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(input).toContainText('**海岸记录**')
})
test('预览直接编辑与原位表格右键操作', async ({ page }) => {
  const td = page.locator('.preview td').last()
  await td.dblclick()
  await page.getByLabel('单元格内容').fill('观察潮汐')
  await page.keyboard.press('Enter')
  await expect(td).toHaveText('观察潮汐')
  await page.getByRole('button', { name: '所见即所得', exact: true }).click()
  const table = page.locator('.live-grid')
  await expect(table).toContainText('观察潮汐')
  await table.locator('td').first().click({ button: 'right' })
  await page.getByRole('button', { name: '右侧插入列' }).click()
  await expect(table.locator('th')).toHaveCount(3)
  await page.keyboard.press('Control+z')
  await expect(table.locator('th')).toHaveCount(2)
})
test('小窗口下暖色纸张和字体设置持久化', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 620 })
  await page.keyboard.press('Control+,')
  await page.getByRole('button', { name: '编辑器', exact: true }).click()
  await page.getByLabel('正文字体').selectOption('serif')
  await page.getByRole('switch', { name: '暖色纸张' }).click()
  await page.getByRole('tab', { name: /写作.md/ }).click()
  await expect(page.locator('.sheets .preview')).toHaveCSS('font-family', /SimSun/)
  await page.reload()
  await expect(page.locator('.sheets .preview')).toHaveCSS('font-family', /SimSun/)
})
