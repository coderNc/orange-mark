import { it, expect } from 'vitest'
import { chatAddress, migrateProviders, baseAddress } from '../src/features/ai/providers'
it('keeps version prefixes for discovery and chat', () => {
  for (const suffix of ['', '/', '/models', '/chat/completions/']) {
    const base = 'http://127.0.0.1:11434/api/v1'
    expect(chatAddress(base + suffix)).toBe(base + '/chat/completions')
    expect(baseAddress(chatAddress(base + suffix))).toBe(base)
  }
})
it('rejects unsafe API addresses', () => {
  for (const raw of [
    'http://example.org',
    'https://x:key@a',
    'https://a/?key=x',
    'https://a/#x',
    'file:///tmp',
  ])
    expect(chatAddress(raw)).toBe('')
})
it('groups existing favorites without changing their endpoints', () => {
  const address = 'https://example.org/custom'
  const providers = migrateProviders(['x', 'y', 'x'].map((model) => ({ address, model })))
  expect(providers.map((p) => p.address)).toEqual([
    'https://api.deepseek.com/chat/completions',
    address,
  ])
  expect(providers[1]?.models).toEqual(['x', 'y'])
})
