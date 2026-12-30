export interface Command {
  id: string
  label: string
  keys?: string
  run: () => void
}

export class CommandRegistry {
  private entries = new Map<string, Command>()
  register(...items: Command[]) {
    for (const c of items) {
      if (this.entries.has(c.id)) throw new Error('命令重复 ' + c.id)
      this.entries.set(c.id, c)
    }
    return this
  }
  all() {
    return [...this.entries.values()]
  }
  execute(id: string) {
    this.entries.get(id)?.run()
  }
  label(id: string) {
    const c = this.entries.get(id)
    return c ? [c.label, c.keys].filter(Boolean).join('  ') : id
  }
  handle(event: KeyboardEvent) {
    if (event.isComposing || event.defaultPrevented) return
    const key = [
      event.ctrlKey || event.metaKey ? 'Ctrl' : '',
      event.altKey ? 'Alt' : '',
      event.shiftKey ? 'Shift' : '',
      event.key,
    ]
      .filter(Boolean)
      .join('+')
    const c = this.all().find((c) => c.keys?.toLowerCase() === key.toLowerCase())
    if (c) {
      event.preventDefault()
      c.run()
    }
  }
}
