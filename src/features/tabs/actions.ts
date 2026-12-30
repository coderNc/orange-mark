export const closing = { other: '关闭其他', left: '关闭左侧', right: '关闭右侧', all: '关闭全部' }
export type Group = keyof typeof closing
export const directions = { left: '向左拆分', right: '向右拆分', up: '向上拆分', down: '向下拆分' }
export type Direction = keyof typeof directions
export function targets(tabs: string[], pinned: Set<string>, id: string, group: Group) {
  const at = tabs.indexOf(id)
  if (at < 0) return []
  return tabs.filter(
    (item, i) =>
      !pinned.has(item) &&
      (group === 'all' || (group === 'other' ? i !== at : group === 'left' ? i < at : i > at)),
  )
}
