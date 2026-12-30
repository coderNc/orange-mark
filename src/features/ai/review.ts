import { changes, type Suggestion } from './chat'

export interface EditPart {
  from: number
  to: number
  insert: string
  diff: ReturnType<typeof changes>
}
// Align unchanged lines; keep delimiters so applying every part reconstructs the answer exactly.
export function splitProposal(s: Suggestion): EditPart[] {
  const before = s.source.slice(s.from, s.to)
  const lines = (value: string) => value.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const a = lines(before),
    b = lines(s.insert)
  const parts: EditPart[] = []
  let i = 0,
    j = 0,
    pos = 0
  while (i < a.length && a[i] === b[j]) {
    pos += a[i++].length
    j++
  }
  let n = a.length,
    m = b.length
  while (n > i && m > j && a[n - 1] === b[m - 1]) {
    n--
    m--
  }
  function part(start: number, end: number, insert: string) {
    const range = { ...s, from: s.from + start, to: s.from + end, insert }
    parts.push({ from: start, to: end, insert, diff: changes(range) })
  }
  const width = m - j + 1,
    size = (n - i + 1) * width
  const whole = () => {
    parts.length = 0
    part(0, before.length, s.insert)
    return parts
  }
  if (size > 800000 || n - i + m - j > 6000) return whole()
  const table = new Uint16Array(size)
  const index = (x: number, y: number) => (n - x) * width + (m - y)
  for (let x = n - 1; x >= i; x--)
    for (let y = m - 1; y >= j; y--) {
      const k = index(x, y)
      table[k] = a[x] === b[y] ? 1 + table[k - width - 1] : Math.max(table[k - width], table[k - 1])
    }
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      pos += a[i++].length
      j++
      continue
    }
    const start = pos,
      first = j
    while ((i < n || j < m) && !(i < n && j < m && a[i] === b[j])) {
      const k = index(i, j)
      if (i < n && (j >= m || table[k - width] >= table[k - 1])) pos += a[i++].length
      else j++
    }
    part(start, pos, b.slice(first, j).join(''))
    if (parts.length > 100) return whole()
  }
  return parts
}
export function mergeParts(before: string, parts: EditPart[], use: boolean[]) {
  let result = '',
    pos = 0
  parts.forEach((part, i) => {
    if (!use[i]) return
    result += before.slice(pos, part.from) + part.insert
    pos = part.to
  })
  return result + before.slice(pos)
}
