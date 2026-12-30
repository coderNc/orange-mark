import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
test('HTML 自包含本地图片，隔离编辑器与助手，打印范围仅限正文', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.preview img')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+Alt+e')
  const file = await download
  const html = await readFile(await file.path(), 'utf8')
  expect(file.suggestedFilename()).toBe('海岸观察手记.html')
  expect(html).toContain('data:image/png;base64,')
  expect(html).not.toMatch(/<script|AI 助手|blob:|<button/)
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printCheck = String(
        !document.getElementById('app')?.getClientRects().length &&
          !!document.querySelector('.print-sheet h1')?.getClientRects().length,
      )
      document.body.append(document.querySelector('.print-sheet')!.cloneNode(true))
    }
  })
  await page.keyboard.press('Control+Alt+p')
  await expect(page.locator('body')).toHaveAttribute('data-print-check', 'true')
  const pdf = await page.pdf({ format: 'A4' })
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.length).toBeGreaterThan(10000)
})
test('源码模式导出渲染公式、图表、高亮并过滤远程资源', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: '示例.md',
      buffer: Buffer.from(
        [
          '# 示例',
          '',
          '公式 $a^2$',
          '',
          '~~~ts',
          'const x=1',
          '~~~',
          '',
          '~~~mermaid',
          'graph LR',
          'A-->B',
          '~~~',
          '',
          '![隐私](https://example.org/x.png)',
        ].join('\n'),
      ),
      mimeType: 'text/markdown',
    })
  await page.getByRole('button', { name: '源码', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+Alt+e')
  const html = await readFile(await (await download).path(), 'utf8')
  expect(html).toContain('<math')
  expect(html).toContain('data:image/svg+xml')
  expect(html).toContain('color: rgb')
  expect(html).not.toContain('example.org')
})
