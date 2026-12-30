import { test, expect } from '@playwright/test'
test('数学公式、离线图表、代码复制与表格撤销', async ({ page, context }) => {
  await context.addInitScript(() => {
    let value = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (t: string) => {
          value = t
        },
        readText: async () => value,
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('.cm-editor')).toBeVisible()
  const text = [
    '# 发布流程',
    '',
    '耗时 $x^2$ 毫秒',
    '',
    '$$',
    '\\frac{1}{2}',
    '$$',
    '',
    '~~~ts',
    'const stage = 1',
    '~~~',
    '',
    '~~~mermaid',
    'flowchart LR',
    'A[编写] --> B[预览] --> C[发布]',
    '~~~',
    '',
    '| 阶段 | 状态 |',
    '| :--- | ---: |',
    '| 开发 | 完成 |',
  ].join('\n')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'rich.md', buffer: Buffer.from(text), mimeType: 'text/markdown' })
  const p = page.locator('.preview')
  await expect(p.locator('.katex')).toHaveCount(2)
  await expect(p.locator('.language-ts span').first()).toBeVisible()
  const keyword = p.locator('.language-ts span').first()
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await expect(keyword).toHaveCSS('color', 'rgb(215, 58, 73)')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await expect(keyword).toHaveCSS('color', 'rgb(249, 117, 131)')
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await expect(p.locator('.diagram')).toBeVisible({ timeout: 15000 })
  await p.getByText('复制', { exact: true }).first().click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('const stage = 1\n')
  await p.getByText('编辑表格').click()
  await page.getByLabel('2 行 2 列').fill('审核中')
  await page.getByText('＋ 行', { exact: true }).click()
  await page.getByLabel('3 行 1 列').fill('发布')
  await page.getByText('应用', { exact: true }).click()
  await expect(p.locator('td')).toHaveCount(4)
  await page.keyboard.press('Control+z')
  await expect(p.locator('td')).toHaveCount(2)
  await expect(p.locator('table')).toContainText('完成')
  await page.keyboard.press('Control+Alt+t')
  await expect(page.locator('dialog.grid-modal')).toBeVisible()
  await page.keyboard.press('Escape')
})
