export type Grid = { rows: string[][]; align: string[] }
export function readTable(text: string): Grid | undefined {
  const lines = text.split('\n')
  if (
    lines.length < 2 ||
    lines.length > 102 ||
    lines.some((line) => !line.trim().startsWith('|') || !line.trim().endsWith('|'))
  )
    return
  const rows = lines.map((line) =>
    line
      .trim()
      .slice(1, -1)
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim()),
  )
  const [align] = rows.splice(1, 1)
  if (
    !align ||
    align.length > 20 ||
    align.some((v) => !/^:?-+:?$/.test(v)) ||
    rows.some((r) => r.length !== align.length)
  )
    return
  return { rows, align }
}
export function writeTable(grid: Grid) {
  const lines = [grid.rows[0], grid.align, ...grid.rows.slice(1)]
  return lines
    .map(
      (row) =>
        '| ' + row.map((cell) => cell.trim().replace(/(?<!\\)\|/g, '\\|')).join(' | ') + ' |',
    )
    .join('\n')
}
