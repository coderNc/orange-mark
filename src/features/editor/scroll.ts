import type { EditorView } from '@codemirror/view'

export type Anchor = [number, number]

export function anchors(view: EditorView, paper: HTMLElement): Anchor[] {
  const points: Anchor[] = [[0, 0]]
  const srcMax = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight
  const dstMax = paper.scrollHeight - paper.clientHeight
  if (srcMax <= 0 || dstMax <= 0) return points
  const offset = paper.scrollTop - paper.getBoundingClientRect().top
  const padding = view.documentPadding.top
  for (const element of paper.querySelectorAll<HTMLElement>('[data-line]')) {
    const n = Number(element.dataset.line)
    if (n <= 1 || n > view.state.doc.lines) continue
    const last = points[points.length - 1]
    const x = view.lineBlockAt(view.state.doc.line(n).from).top + padding
    if (x <= last[0] || x >= srcMax) continue
    const y = element.getBoundingClientRect().top + offset
    if (y > last[1] && y < dstMax) points.push([x, y])
  }
  points.push([srcMax, dstMax])
  return points
}

export function translate(points: Anchor[], position: number, reverse = false) {
  const src = reverse ? 1 : 0,
    dst = 1 - src
  let lo = 0,
    hi = points.length - 1
  if (lo === hi || position <= 0) return 0
  if (position >= points[hi][src]) return points[hi][dst]
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid][src] < position) lo = mid
    else hi = mid
  }
  const a = points[lo],
    b = points[hi]
  return a[dst] + ((b[dst] - a[dst]) * (position - a[src])) / (b[src] - a[src])
}
