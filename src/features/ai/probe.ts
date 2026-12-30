import { Channel, invoke } from '@tauri-apps/api/core'

export function probeModel(address: string, model: string) {
  const id = crypto.randomUUID()
  const channel = new Channel<{ delta: string; done: boolean }>()
  channel.onmessage = () => {}
  let reason = ''
  const cancel = (message = '已取消测试') => {
    if (reason) return
    reason = message
    void invoke('ai_cancel', { id }).catch(() => {})
  }
  const started = performance.now()
  const timer = setTimeout(() => cancel('连接测试超时，请检查网络和模型响应速度'), 30000)
  const result = invoke<void>('ai_chat', {
    request: { id, address, model, messages: [{ role: 'user', content: '请只回复 OK' }] },
    channel,
  })
    .catch((e: unknown) => {
      throw new Error(reason || (typeof e === 'string' ? e : '连接测试失败'))
    })
    .then(() => {
      if (reason) throw new Error(reason)
      return Math.round(performance.now() - started)
    })
    .finally(() => clearTimeout(timer))
  return { result, cancel: () => cancel() }
}
