export function httpsAddress(value: unknown, endpoint = false) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\s\\<>]/.test(value)) return
  try {
    const url = new URL(value)
    if (url.username || url.password || (endpoint && (url.search || url.hash))) return
    return url.href.replaceAll('(', '%28').replaceAll(')', '%29')
  } catch {
    return
  }
}
export async function uploadImage(endpoint: string, file: File, token: string) {
  const url = httpsAddress(endpoint, true)
  if (!url) throw Error()
  const body = new FormData()
  body.append('file', file)
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    body,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw Error()
  const data = await response.json()
  const link = httpsAddress(data?.url ?? data?.data?.url)
  if (!link) throw Error()
  return link
}
