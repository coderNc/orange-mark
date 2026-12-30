import { invoke } from '@tauri-apps/api/core'
import { detached, receiveTab } from '../tabs/detach'
import { reactive, ref, computed, shallowRef, watch, onUnmounted, nextTick, type Ref } from 'vue'
import type EditorPane from '@/features/editor/EditorPane.vue'
import { documents } from '@/features/editor/documents'
import { describe, type FileBinding, type Opened } from '@/services/files'
import { useSettings, modes, type Mode } from '@/stores/settings'
import { useWorkspace, type Note } from '@/stores/workspace'

export interface Entry {
  path: string
  folder: boolean
  modified: number
  size: number
}
interface Listing {
  root: { id: number; name: string; path: string }
  entries: Entry[]
  trash: Entry[]
  skipped: number
}
interface Change {
  metadata_warning: boolean
  listing: Listing
  file: FileBinding | null
  removed: number | null
}
interface Session {
  listing: Listing | null
  tabs: [Opened, { mode: Mode; cursor: number; active: boolean; pinned: boolean }][]
  expanded: string[]
  missing: number
}
interface Matches {
  hits: { path: string; line: number; excerpt: string }[]
  limited: boolean
  skipped: number
}
type Action = 'create' | 'folder' | 'move' | 'trash' | 'restore'
interface Request {
  kind: Action
  path: string
  name: string
  parent: string
  title: string
}
export const leaf = (s: string) => s.split('/').at(-1) ?? ''
export const parent = (s: string) => s.split('/').slice(0, -1).join('/')
export const join = (s: string, name: string) => (s ? s + '/' + name : name)
export function visible(entries: Entry[], expanded: string[]) {
  const folders = new Set(expanded)
  const parents = new Set([''])
  return entries.filter((entry) => {
    if (!parents.has(parent(entry.path))) return false
    if (entry.folder && folders.has(entry.path)) parents.add(entry.path)
    return true
  })
}

export function useLibrary(
  desktop: boolean,
  editor: Ref<InstanceType<typeof EditorPane> | undefined>,
  notify: (text: string) => void,
) {
  const ws = useWorkspace(),
    prefs = useSettings()
  const tree = shallowRef<Listing>()
  const expanded = ref<string[]>([])
  const request = ref<Request>()
  const busy = ref(false)
  const searching = ref(false),
    term = ref(''),
    pending = ref(false),
    matches = shallowRef<Matches>()
  const showTrash = ref(false)
  const offline = ref(false)
  let generation = 0,
    monitoring = false,
    ready = false,
    stopped = false
  let timer: number | undefined, monitor: number | undefined, searchTimer: number | undefined
  let writes = Promise.resolve()
  watch(
    () => ws.current?.file?.id,
    (id) => {
      if (!id || !desktop || !ready || !prefs.prefs.resume) return
      writes = writes
        .then(() => invoke<void>('record_recent', { id }))
        .catch((e) => notify(describe(e)))
    },
  )
  const filesByPath = computed(() => {
    const map = new Map<string, Note>()
    const prefix =
      tree.value?.root.path.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase() + '/'
    for (const n of ws.notes) {
      const path = n.file?.path.replaceAll('\\', '/').toLowerCase()
      if (path?.startsWith(prefix)) map.set(path.slice(prefix.length), n)
    }
    return map
  })
  const other = computed(() => {
    if (!tree.value) return ws.notes
    const inTree = new Set(
      tree.value.entries.map((e) => filesByPath.value.get(e.path.toLowerCase())?.id),
    )
    return ws.notes.filter((n) => !inTree.has(n.id))
  })
  const rows = computed(() => visible(tree.value?.entries ?? [], expanded.value))
  const folders = computed(() => [
    '',
    ...(tree.value?.entries.filter((n) => n.folder).map((n) => n.path) ?? []),
  ])
  function reveal(path: string) {
    let dir = parent(path)
    while (dir) {
      if (!expanded.value.includes(dir)) expanded.value.push(dir)
      dir = parent(dir)
    }
  }
  function toggle(path: string) {
    if (expanded.value.includes(path)) expanded.value = expanded.value.filter((p) => p !== path)
    else expanded.value.push(path)
  }
  async function openFolder() {
    if (busy.value) return
    busy.value = true
    try {
      const listing = await invoke<Listing | null>('choose_workspace')
      if (!listing) return
      tree.value = listing
      expanded.value = []
      showTrash.value = false
      searching.value = false
      term.value = ''
      offline.value = false
      ws.hideSamples()
      if (listing.skipped) notify('部分目录未读取，请检查访问权限或目录大小')
      const file = listing.entries.find((n) => !n.folder && n.size <= 2_000_000)
      if (!ws.current && file) await openFile(file.path)
    } catch (e) {
      notify(describe(e))
    } finally {
      busy.value = false
    }
  }
  async function openFile(path: string, line?: number) {
    const id = tree.value?.root.id
    if (!id) return
    try {
      const result = await invoke<Opened>('workspace_file', { id, path })
      if (tree.value?.root.id !== id) return
      ws.bind(result)
      reveal(path)
      if (line) {
        await nextTick()
        editor.value?.jump(line)
      }
    } catch (e) {
      notify(describe(e))
    }
  }
  async function closeFolder() {
    const id = tree.value?.root.id
    if (!id || busy.value) return
    busy.value = true
    try {
      await invoke('close_workspace', { id })
      tree.value = undefined
      expanded.value = []
      searching.value = false
      term.value = ''
      offline.value = false
      notify('已关闭文件夹，已打开的文档仍可编辑')
    } catch (e) {
      notify(describe(e))
    } finally {
      busy.value = false
    }
  }
  function operate(kind: Action, path = '') {
    const isNew = kind === 'create' || kind === 'folder'
    const note = filesByPath.value.get(path.toLowerCase())
    if (!isNew && note && (note.saving || (kind === 'trash' && note.dirty)))
      return notify('请先保存文档再操作')
    request.value = {
      kind,
      path,
      name: isNew ? '' : leaf(path),
      parent: isNew ? path : parent(path),
      title: {
        create: '新建文档',
        folder: '新建文件夹',
        move: '重命名或移动',
        trash: '移入回收站',
        restore: '恢复文件',
      }[kind],
    }
  }
  async function apply() {
    const op = request.value,
      id = tree.value?.root.id
    if (!op || !id || busy.value) return
    const creating = op.kind === 'create' || op.kind === 'folder'
    let name = op.name.trim()
    if (creating || op.kind === 'move') {
      if (!name || name.includes('/') || name.includes('\\')) return notify('请输入不含斜杠的名称')
      if (op.kind !== 'folder' && !/\.(md|markdown|txt)$/i.test(name)) name += '.md'
    }
    const dest = join(op.parent, name)
    const path = creating ? dest : op.path
    const note = filesByPath.value.get(path.toLowerCase())
    if (note && (note.saving || (op.kind === 'trash' && note.dirty)))
      return notify('请先保存文档再操作')
    busy.value = true
    generation++
    try {
      const change = await invoke<Change>('workspace_change', { id, op: op.kind, path, dest })
      tree.value = change.listing
      request.value = undefined
      if (change.file) {
        const moved = ws.notes.find((n) => n.file?.id === change.file?.id)
        if (moved) {
          moved.name = change.file.name
          moved.file = change.file
        }
      }
      if (change.removed) {
        const removed = ws.notes.find((n) => n.file?.id === change.removed)
        if (removed) ws.forget(removed.id)
      }
      if (op.kind === 'create') {
        await openFile(path)
        await nextTick()
        editor.value?.focus()
      } else if (op.kind === 'trash') notify('已移入工作区回收站')
      else if (op.kind === 'restore') {
        showTrash.value = false
        reveal(path.split('/').slice(1).join('/'))
        notify('已恢复到原目录')
      } else reveal(dest)
      if (change.metadata_warning) notify('文件操作已完成，但历史版本和最近记录未能同步')
      if (searching.value) scheduleSearch()
    } catch (e) {
      notify(describe(e))
    } finally {
      busy.value = false
    }
  }
  function scheduleSearch() {
    clearTimeout(searchTimer)
    const query = term.value.trim(),
      id = tree.value?.root.id,
      token = ++generation
    matches.value = undefined
    pending.value = false
    if (!query || !id || !searching.value) return
    pending.value = true
    searchTimer = window.setTimeout(async () => {
      try {
        const result = await invoke<Matches>('search_workspace', { id, term: query })
        if (token === generation) matches.value = result
      } catch (e) {
        notify(describe(e))
      } finally {
        if (token === generation) pending.value = false
      }
    }, 240)
  }
  watch([term, searching], scheduleSearch)
  async function refresh(manual = false) {
    if (stopped || busy.value || monitoring || !ready || (document.hidden && !manual)) return
    monitoring = true
    const root = tree.value?.root.id
    const ids = ws.notes.flatMap((n) => (n.file && ws.tabs.includes(n.id) ? [n.file.id] : []))
    try {
      if (ids.length) {
        const changes = await invoke<number[]>('check_documents', { ids })
        for (const n of ws.notes)
          if (n.file && ids.includes(n.file.id) && !n.saving)
            n.external = changes.includes(n.file.id)
      }
      if (root) {
        const listing = await invoke<Listing>('workspace_tree', { id: root })
        if (!busy.value && tree.value?.root.id === root) {
          offline.value = false
          if (JSON.stringify(tree.value) !== JSON.stringify(listing)) {
            tree.value = listing
            if (searching.value) scheduleSearch()
          }
        }
      }
      if (manual) notify('已刷新工作区')
    } catch (e) {
      if (root) offline.value = true
      if (manual) notify(describe(e))
    } finally {
      monitoring = false
    }
  }
  const onFocus = () => void refresh()
  function remember() {
    clearTimeout(timer)
    if (!desktop || !ready || detached) return Promise.resolve()
    const tabs = ws.tabs.flatMap((id) => {
      const n = ws.notes.find((note) => note.id === id)
      return n?.file
        ? [
            {
              id: n.file.id,
              mode: n.mode,
              active: ws.active === id,
              pinned: ws.pinned.has(id),
              cursor: documents.get(id).state.selection.main.head,
            },
          ]
        : []
    })
    const data = {
      enabled: prefs.prefs.resume,
      root: tree.value?.root.id ?? null,
      tabs,
      expanded: [...expanded.value],
    }
    writes = writes
      .then(() => invoke<void>('remember_session', data))
      .catch((e) => notify(describe(e)))
    return writes
  }
  watch(
    () => [
      prefs.prefs.resume,
      tree.value?.root.id,
      ws.active,
      ws.tabs.join(','),
      [...ws.pinned].join(','),
      expanded.value.join('/'),
      ...ws.notes.map((n) => n.file?.path + ' ' + n.mode),
    ],
    () => {
      if (!desktop || !ready) return
      clearTimeout(timer)
      timer = window.setTimeout(() => void remember(), 350)
    },
  )
  async function startup() {
    try {
      if (detached) await receiveTab().catch(() => notify('窗口交接未完成，请核对原窗口和文档副本'))
      else if (prefs.prefs.resume) {
        const session = await invoke<Session | null>('resume_session')
        if (session) {
          if (session.listing || session.tabs.length) ws.hideSamples()
          tree.value = session.listing ?? undefined
          expanded.value = session.expanded
          let active = ''
          for (const [file, tab] of session.tabs) {
            const note = ws.bind(file)
            if (tab.pinned) ws.pin(note.id)
            if (modes.includes(tab.mode)) note.mode = tab.mode
            const snapshot = documents.get(note.id)
            const pos = Math.min(snapshot.state.doc.length, tab.cursor)
            snapshot.state = snapshot.state.update({ selection: { anchor: pos } }).state
            if (tab.active) active = note.id
          }
          if (active) ws.show(active)
          if (session.missing) notify('部分文档已移动或无法读取，已跳过')
        }
      }
    } catch (e) {
      notify(describe(e))
    } finally {
      try {
        const launched = detached
          ? []
          : await invoke<({ Ok: Opened } | { Err: unknown })[]>('launch_documents')
        if (launched.some((r) => 'Ok' in r)) ws.hideSamples()
        for (const item of launched) {
          if ('Ok' in item) ws.bind(item.Ok)
          else notify(describe(item.Err))
        }
      } catch (error) {
        notify(describe(error))
      }
      ready = true
      monitor = window.setInterval(() => void refresh(), 3000)
      window.addEventListener('focus', onFocus)
    }
  }
  async function reload() {
    const note = ws.current,
      pane = editor.value
    if (!note?.file || note.saving || !pane) return
    const before = documents.get(note.id).state.doc
    note.saving = true
    try {
      const { id, version } = note.file
      const result = await invoke<Opened>('reload_document', { id, version })
      note.file = result.file
      note.external = false
      note.saveError = undefined
      const snapshot = documents.get(note.id)
      if (editor.value === pane && snapshot.state.doc === before) {
        pane.replaceAll(result.content, true)
        notify('已加载磁盘内容，可按 Ctrl+Z 撤销')
      } else {
        snapshot.saved = snapshot.state.toText(result.content)
        note.dirty = documents.changed(note.id)
        notify('编辑状态有变化，已保留当前修改')
      }
    } catch (e) {
      notify(describe(e))
    } finally {
      note.saving = false
    }
  }
  onUnmounted(() => {
    stopped = true
    clearInterval(monitor)
    clearTimeout(timer)
    clearTimeout(searchTimer)
    window.removeEventListener('focus', onFocus)
  })
  return reactive({
    tree,
    rows,
    other,
    expanded,
    showTrash,
    filesByPath,
    folders,
    offline,
    searching,
    term,
    pending,
    matches,
    request,
    busy,
    openFolder,
    closeFolder,
    openFile,
    toggle,
    operate,
    apply,
    refresh,
    startup,
    remember,
    reload,
  })
}
export type Library = ReturnType<typeof useLibrary>
