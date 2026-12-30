import { it, expect, vi, afterEach } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { probeModel } from '../src/features/ai/probe'
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), Channel: class {} }))
const mock = vi.mocked(invoke)
afterEach(() => {
  mock.mockReset()
  vi.useRealTimers()
})
it('sends only the fixed test prompt to the specified model', async () => {
  mock.mockResolvedValue(undefined)
  await probeModel('https://example.com', 'test').result
  expect(mock).toHaveBeenCalledWith('ai_chat', {
    request: {
      address: 'https://example.com',
      model: 'test',
      id: expect.any(String),
      messages: [{ role: 'user', content: '请只回复 OK' }],
    },
    channel: expect.anything(),
  })
})
it('reports a rejected model', async () => {
  mock.mockRejectedValue('授权失败')
  await expect(probeModel('url', 'model').result).rejects.toThrow('授权失败')
})
it.each([true, false])('cancels only the running probe (manual %s)', async (manual) => {
  vi.useFakeTimers()
  let rejectJob!: (reason: string) => void
  mock
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectJob = reject
        }),
    )
    .mockImplementationOnce(async () => {
      rejectJob('已停止')
    })
  const job = probeModel('url', 'model')
  if (manual) job.cancel()
  else vi.advanceTimersByTime(30000)
  await expect(job.result).rejects.toThrow(manual ? '已取消' : '超时')
  expect(mock).toHaveBeenLastCalledWith('ai_cancel', {
    id: (mock.mock.calls[0][1] as { request: { id: string } }).request.id,
  })
})
