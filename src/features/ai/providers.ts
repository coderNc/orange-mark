export interface Provider {
  id: string
  name: string
  address: string
  models: string[]
}
export function chatAddress(raw: string) {
  try {
    const url = new URL(raw.trim())
    if (url.username || url.password || url.href.includes('?') || url.href.includes('#')) return ''
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      return ''
    return (
      url.href.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '') +
      '/chat/completions'
    )
  } catch {
    return ''
  }
}
export function baseAddress(address: string) {
  return address.replace(/\/chat\/completions\/?$/, '')
}
export function migrateProviders(profiles: { address: string; model: string }[]): Provider[] {
  const list: Provider[] = [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      address: chatAddress('https://api.deepseek.com'),
      models: [],
    },
  ]
  for (const { address, model } of profiles) {
    if (!address) continue
    let provider = list.find((p) => p.address === address)
    if (!provider) {
      provider = {
        id: 'legacy-' + list.length,
        name: baseAddress(address).replace(/^https?:\/\//, ''),
        address,
        models: [],
      }
      list.push(provider)
    }
    if (model && !provider.models.includes(model)) provider.models.push(model)
  }
  return list
}
