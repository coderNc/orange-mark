<script setup lang="ts">
import { version as appVersion } from '../package.json'
import { computed, ref, watch, nextTick, onMounted, onUnmounted, watchEffect } from 'vue'
import { usePreferredDark, useWindowSize } from '@vueuse/core'
import { isTauri, invoke } from '@tauri-apps/api/core'
import {
  PanelLeft,
  PanelRight,
  ListTree,
  CodeXml,
  Columns2,
  SquarePen,
  Search,
  Scan,
  Settings,
  Ellipsis,
  FolderOpen,
  FileInput,
  Clock3,
  History,
  FolderSearch,
  Folder,
  ChevronDown,
  FilePlus2,
  FileText,
  Keyboard,
  Command,
  Download,
  Printer,
  FileCode,
  Save,
  SaveAll,
  ImagePlus,
  SunMoon,
  Undo2,
  X,
} from '@lucide/vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuItem,
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
import { Button } from '@/components/ui/button'
import WindowTools from '@/components/WindowTools.vue'
import ResizeHandle from '@/components/ResizeHandle.vue'
import TabBar from '@/features/tabs/TabBar.vue'
import SplitSource from '@/features/tabs/SplitSource.vue'
import { detach } from '@/features/tabs/detach'
import { targets, closing, directions, type Direction } from '@/features/tabs/actions'
import EditorPane from '@/features/editor/EditorPane.vue'
import AssistantPanel from '@/features/ai/AssistantPanel.vue'
import { conversation, eraseHistory, openAISettings, stop } from '@/features/ai/chat'
import SettingsPage from '@/features/settings/SettingsPage.vue'
import { documents } from '@/features/editor/documents'
import { publish } from '@/features/editor/export'
import { attach } from '@/features/editor/images'
import { describe } from '@/services/files'
import { useFileSession } from '@/features/editor/useFileSession'
import { useLibrary } from '@/features/workspace/library'
import WorkspaceTree from '@/features/workspace/WorkspaceTree.vue'
import LibraryDialogs from '@/features/workspace/LibraryDialogs.vue'
import { CommandRegistry } from '@/services/commands'
import { useWorkspace, settingsId } from '@/stores/workspace'
import { useSettings, modes, defaults, fonts } from '@/stores/settings'
import { formats, wordCount } from '@/features/editor/writing'

const native = isTauri()
const desktop = native && navigator.platform.startsWith('Win')
const ws = useWorkspace(),
  settings = useSettings(),
  p = computed(() => settings.prefs)
const preferred = usePreferredDark()
const dark = computed(
  () => p.value.theme === 'dark' || (p.value.theme === 'system' && preferred.value),
)
const { width } = useWindowSize()
const small = computed(() => width.value < 1160)
const modeIcons = { source: CodeXml, split: Columns2, live: SquarePen }
const focus = ref(false),
  folder = ref(true),
  fileInput = ref<HTMLInputElement>()
const editor = ref<InstanceType<typeof EditorPane>>()
const assistant = ref<InstanceType<typeof AssistantPanel>>()
watch(
  () => p.value.chatHistory,
  (enabled) => {
    if (!enabled) eraseHistory()
  },
)
watch(
  () => ws.tabs.slice(),
  (tabs, old) => {
    for (const note of ws.notes)
      if (old.includes(note.id) && !tabs.includes(note.id)) stop(conversation(note))
  },
)
const imageInput = ref<HTMLInputElement>()
const attaching = ref(false)
const heads = ref<{ level: number; line: number; title: string }[]>([]),
  line = ref(1),
  col = ref(1),
  count = ref(0),
  stats = ref({ words: 0, minutes: 0 }),
  selection = ref('')
const outlineLine = computed(() => heads.value.findLast((h) => h.line <= line.value)?.line)
const palette = ref(false),
  query = ref(''),
  message = ref('')
let timeout: number | undefined
const left = computed(() => !focus.value && p.value.left)
const right = computed(() => !focus.value && p.value.right && !!ws.current)
const maxLeft = computed(() => Math.min(400, width.value * 0.28))
const maxRight = computed(() => Math.min(560, width.value * 0.36))
const styles = computed(() => ({
  '--lw': Math.min(p.value.leftPx, maxLeft.value) + 'px',
  '--rw': Math.min(p.value.rightPx, maxRight.value) + 'px',
  '--split': p.value.ratio + '%',
  '--fs': p.value.size + 'px',
  '--writing-font': fonts[p.value.typeface] ?? fonts.sans,
  '--writing-paper': p.value.warm && !dark.value ? '#fff9ee' : 'var(--paper)',
  '--lh': p.value.lineHeight,
  '--max': p.value.width + 'px',
}))
watchEffect(() => {
  document.documentElement.classList.toggle('dark', dark.value)
  document.documentElement.dataset.accent = p.value.accent
  document.title = [ws.title(ws.active), 'OrangeMark'].filter(Boolean).join(' · ')
})
function status(l: number, c: number, n: number) {
  line.value = l
  col.value = c
  count.value = n
}
function notify(s: string) {
  clearTimeout(timeout)
  message.value = s
  timeout = window.setTimeout(() => (message.value = ''), 3400)
}
const library = useLibrary(desktop, editor, notify)
const dialogs = ref<InstanceType<typeof LibraryDialogs>>()
async function pickFolder(search = false) {
  if (!library.tree || !search) await library.openFolder()
  if (!library.tree) return
  focus.value = false
  p.value.left = true
  if (small.value) p.value.right = false
  if (search) library.searching = true
}
async function compare() {
  const note = ws.current
  if (!note?.file) return
  try {
    const disk = await invoke<string | null>('inspect_document', { id: note.file.id })
    if (note === ws.current) conflict.value = { note, disk, local: documents.content(note.id) }
  } catch (e) {
    notify(describe(e))
  }
}
function reload() {
  if (conflict.value?.note.id === ws.active) void library.reload()
  conflict.value = undefined
}
const { save, open, change, composition, conflict, saving, flushDrafts, release } = useFileSession(
  desktop,
  notify,
  library.startup,
)
const fileStatus = computed(() => {
  const n = ws.current
  if (!n) return ''
  if (n.saving) return '正在保存…'
  if (n.external) return '磁盘有变化'
  if (n.saveError) return n.saveError
  if (n.recovered) return '已恢复草稿 · Ctrl+S'
  if (!desktop) return n.dirty ? '未导出修改 · Ctrl+S 下载' : '本地副本'
  if (n.dirty) return '未保存 · Ctrl+S'
  return n.file ? '已保存' : '本地副本'
})
function saveCopy() {
  const note = conflict.value?.note
  conflict.value = undefined
  if (note) void save(note, true)
}
function close(id: string) {
  if (ws.notes.find((n) => n.id === id)?.dirty) notify('修改仍在左侧文件列表中')
  ws.close(id)
}
const split = ref<{ id: string; side: Direction }>()
const secondary = computed(() => ws.notes.find((n) => n.id === split.value?.id))
watch(
  () => ws.tabs.slice(),
  (tabs) => {
    if (split.value && !tabs.includes(split.value.id)) split.value = undefined
  },
)
function divide(id: string, side: Direction) {
  if (!ws.notes.some((n) => n.id === id)) return
  if (!ws.current) ws.show(id)
  split.value = { id, side }
}
function batch(ids: string[]) {
  const pending = ws.notes.filter((n) => ids.includes(n.id) && n.dirty).length
  for (const id of ids) ws.close(id)
  if (pending) notify(pending + ' 份未保存修改仍在左侧文件列表中')
}
async function reloadTab(id: string) {
  const note = ws.notes.find((n) => n.id === id)
  if (!note?.file || note.saving) return
  ws.show(id)
  await nextTick()
  if (ws.active !== id) return
  if (note.dirty) await compare()
  else await library.reload()
}
async function moveOut(id: string) {
  const note = ws.notes.find((n) => n.id === id)
  if (!note) return
  try {
    await detach(note, release)
  } catch (e) {
    notify(e instanceof Error ? e.message : '无法移动标签页')
  }
}
function toggle(part: 'left' | 'right' | 'outline') {
  focus.value = false
  if (part === 'outline' && !p.value.left) {
    p.value.left = true
    p.value.outline = true
  } else p.value[part] = !p.value[part]
  if (small.value && part !== 'right' && p.value.left) p.value.right = false
  if (small.value && part === 'right' && p.value.right) p.value.left = false
}
async function load(e: Event) {
  const input = e.target as HTMLInputElement,
    files = Array.from(input.files ?? [])
  input.value = ''
  for (const f of files) {
    if (f.size > 2_000_000) {
      notify('当前预览版仅支持 2 MB 以内的文件')
      continue
    }
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      ws.add(f.name, content)
    } catch {
      notify('无法读取文件，请选择 UTF-8 文档')
    }
  }
}
async function addImage(file: File) {
  const note = ws.current,
    pane = editor.value
  if (!note || !pane || attaching.value) return
  if (!desktop) return notify('请使用 Windows 桌面版保存本地图片')
  if (file.size > 10_000_000) return notify(describe({ code: 'image' }))
  if (note.saving) return notify('请在文档保存完成后再次插入图片')
  attaching.value = true
  try {
    if (!note.file && !(await save(note))) return
    if (!note.file || pane !== editor.value) return
    const target = note.file
    const link = await attach(file, target, p.value.imageFolder)
    if (pane !== editor.value || target.path !== note.file?.path) {
      notify('已复制图片，文档已切换，未插入链接。' + link)
      return
    }
    pane.insert(link)
    notify('已保存本地图片并插入相对路径')
  } catch (error) {
    notify(describe(error))
  } finally {
    attaching.value = false
  }
}
function chooseImage(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void addImage(file)
}
let exporting = false
async function exportDocument(print = false) {
  const note = ws.current
  if (!note || exporting) return
  exporting = true
  try {
    const result = await publish(
      note,
      documents.content(note.id),
      p.value.localImages,
      print,
      desktop,
    )
    if (result) notify(result)
  } catch {
    notify(
      print
        ? '无法准备打印，请检查图片是否可读'
        : 'HTML 导出失败，请检查扩展名、文件权限及大小（最多 80 MB）',
    )
  } finally {
    exporting = false
  }
}
function download(n = ws.current) {
  if (!n) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([documents.content(n.id)], { type: 'text/markdown;charset=utf-8' }),
  )
  a.download = n.name.replace(/\.(md|markdown|txt)$/i, '') + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  notify('已请求下载文档副本，请确认文件已保存。')
}
const registry = new CommandRegistry().register(
  ...formats.map((f) => ({
    id: 'format.' + f.id,
    label: f.label,
    keys: f.keys,
    run: () => editor.value?.formatSelection(f.id),
  })),
  { id: 'file.html', label: '导出 HTML', keys: 'Ctrl+Alt+E', run: () => exportDocument() },
  {
    id: 'file.print',
    label: '打印 / 导出 PDF',
    keys: 'Ctrl+Alt+P',
    run: () => exportDocument(true),
  },
  {
    id: 'file.new',
    label: '新建文档',
    keys: 'Alt+N',
    run: () => {
      ws.create()
      nextTick(() => editor.value?.focus())
    },
  },
  {
    id: 'file.open',
    label: desktop ? '打开文件' : '打开本地副本',
    keys: 'Ctrl+O',
    run: () => (desktop ? open() : fileInput.value?.click()),
  },
  {
    id: 'file.save',
    label: desktop ? '保存' : '下载 Markdown 副本',
    keys: 'Ctrl+S',
    run: () => (desktop ? save() : download()),
  },
  ...(desktop
    ? [
        {
          id: 'file.recent',
          label: '最近打开',
          keys: 'Ctrl+P',
          run: () => dialogs.value?.recent(),
        },
        {
          id: 'workspace.open',
          label: '打开文件夹',
          keys: 'Ctrl+Shift+O',
          run: () => pickFolder(),
        },
        {
          id: 'workspace.search',
          label: '搜索工作区',
          keys: 'Ctrl+Shift+F',
          run: () => pickFolder(true),
        },
        {
          id: 'file.history',
          label: '历史版本',
          keys: 'Ctrl+Alt+H',
          run: () => dialogs.value?.history(),
        },
        {
          id: 'file.saveAs',
          label: '另存为',
          keys: 'Ctrl+Shift+S',
          run: () => save(ws.current, true),
        },
        {
          id: 'file.assets',
          label: '管理图片附件',
          keys: 'Ctrl+Alt+I',
          run: () => editor.value?.attachments(),
        },
        {
          id: 'file.image',
          label: '插入本地图片',
          keys: 'Alt+I',
          run: () => {
            if (ws.current) imageInput.value?.click()
          },
        },
      ]
    : []),
  {
    id: 'editor.table',
    label: '插入表格',
    keys: 'Ctrl+Alt+T',
    run: () => editor.value?.newTable(),
  },
  { id: 'editor.find', label: '文内查找和替换', keys: 'Ctrl+F', run: () => editor.value?.find() },
  { id: 'view.left', label: '左侧栏', keys: 'Alt+1', run: () => toggle('left') },
  { id: 'view.outline', label: '文档大纲', keys: 'Alt+2', run: () => toggle('outline') },
  { id: 'view.right', label: 'AI 助手', keys: 'Alt+3', run: () => toggle('right') },
  {
    id: 'ai.edit',
    label: 'AI 编辑',
    keys: 'Ctrl+K',
    run: () => {
      if (!ws.current) return
      if (!right.value) toggle('right')
      nextTick(() => assistant.value?.edit())
    },
  },
  {
    id: 'view.focus',
    label: '专注模式',
    keys: 'F8',
    run: () => {
      focus.value = !focus.value
    },
  },
  { id: 'settings.open', label: '设置', keys: 'Ctrl+,', run: () => ws.show(settingsId) },
  {
    id: 'view.theme',
    label: '切换深浅色',
    run: () => {
      p.value.theme = dark.value ? 'light' : 'dark'
    },
  },
  {
    id: 'view.commands',
    label: '命令面板',
    keys: 'Ctrl+Shift+P',
    run: () => {
      query.value = ''
      palette.value = true
    },
  },
  { id: 'tab.prev', label: '上一个标签页', keys: 'Alt+[', run: () => ws.cycle(-1) },
  { id: 'tab.next', label: '下一个标签页', keys: 'Alt+]', run: () => ws.cycle(1) },
  { id: 'tab.close', label: '关闭当前标签', keys: 'Ctrl+W', run: () => close(ws.active) },
  { id: 'tab.pin', label: '固定或取消固定标签页', run: () => ws.pin(ws.active) },
  ...Object.entries(closing).map(([group, label]) => ({
    id: 'tab.close.' + group,
    label: label + '标签页',
    run: () => batch(targets(ws.tabs, ws.pinned, ws.active, group as keyof typeof closing)),
  })),
  ...Object.entries(directions).map(([side, label]) => ({
    id: 'tab.split.' + side,
    label,
    run: () => divide(ws.active, side as Direction),
  })),
  {
    id: 'tab.split.end',
    label: '关闭拆分',
    run: () => {
      split.value = undefined
    },
  },
  ...(desktop
    ? [
        { id: 'tab.reload', label: '从磁盘重新加载', run: () => reloadTab(ws.active) },
        { id: 'tab.detach', label: '移动到新窗口', run: () => moveOut(ws.active) },
      ]
    : []),
  ...modes.map((m) => ({
    id: 'mode.' + m,
    label: { source: '源码', split: '分栏预览', live: '所见即所得' }[m],
    run: () => {
      if (ws.current) ws.current.mode = m
    },
  })),
)
const run = (id: string) => registry.execute(id),
  title = (id: string) => registry.label(id)
const filtered = computed(() =>
  registry
    .all()
    .filter((c) => c.label.includes(query.value.trim()) || c.id.includes(query.value.trim())),
)
function choose(id?: string) {
  if (id) {
    palette.value = false
    nextTick(() => run(id))
  }
}
function keys(e: KeyboardEvent) {
  if (
    (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) &&
    formats.some(
      (f) =>
        f.keys.toLowerCase() ===
        ['Ctrl', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', e.key]
          .filter(Boolean)
          .join('+')
          .toLowerCase(),
    )
  )
    return
  if (palette.value || conflict.value || document.querySelector('[role="dialog"],dialog[open]'))
    return
  if (e.key === 'Escape' && !e.defaultPrevented) focus.value = false
  if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'w') {
    e.preventDefault()
    close(ws.active)
    return
  }
  registry.handle(e)
}
function unload(e: BeforeUnloadEvent) {
  if (ws.dirty && !native) {
    e.preventDefault()
    e.returnValue = true
  }
}
onMounted(() => {
  window.addEventListener('keydown', keys)
  window.addEventListener('beforeunload', unload)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keys)
  window.removeEventListener('beforeunload', unload)
  clearTimeout(timeout)
})
watch(
  () => ws.active,
  () => {
    heads.value = []
    selection.value = ''
  },
)
</script>
<template>
  <div class="workspace" :class="{ native, compact: small }" :style="styles">
    <header data-tauri-drag-region>
      <div class="toolbar" data-tauri-drag-region>
        <div class="brand" data-tauri-drag-region>
          <img src="/orange.svg" alt="" /><b>OrangeMark</b>
        </div>
        <i />
        <button
          class="icon"
          :title="title('view.left')"
          :aria-pressed="left"
          @click="run('view.left')"
        >
          <PanelLeft />
        </button>
        <button
          class="icon"
          :title="title('view.outline')"
          :aria-pressed="left && p.outline"
          @click="run('view.outline')"
        >
          <ListTree />
        </button>
      </div>
      <div class="modes" aria-label="编辑模式" role="group">
        <button
          v-for="m in modes"
          :key="m"
          :aria-label="$t(m)"
          :disabled="!ws.current"
          :aria-pressed="ws.current?.mode === m"
          @click="run('mode.' + m)"
        >
          <component :is="modeIcons[m]" /><span>{{ $t(m) }}</span>
        </button>
      </div>
      <div class="toolbar end" data-tauri-drag-region>
        <button
          class="icon"
          :disabled="!ws.current"
          :title="title('editor.find')"
          @click="run('editor.find')"
        >
          <Search />
        </button>
        <button
          class="icon"
          :title="title('view.focus')"
          :aria-pressed="focus"
          @click="run('view.focus')"
        >
          <Scan />
        </button>
        <button
          class="icon"
          :title="title('settings.open')"
          :aria-pressed="ws.active === settingsId"
          @click="run('settings.open')"
        >
          <Settings />
        </button>
        <DropdownMenuRoot>
          <DropdownMenuTrigger title="更多操作" class="icon"><Ellipsis /></DropdownMenuTrigger>
          <DropdownMenuPortal
            ><DropdownMenuContent class="pop" align="end" :side-offset="8">
              <DropdownMenuItem
                v-for="(ico, id) in {
                  'file.new': FilePlus2,
                  'file.open': FileInput,
                  ...(desktop
                    ? {
                        'workspace.open': FolderOpen,
                        'file.recent': Clock3,
                        'workspace.search': FolderSearch,
                      }
                    : {}),
                  'file.save': desktop ? Save : Download,
                  'file.html': FileCode,
                  'file.print': Printer,
                  ...(desktop
                    ? {
                        'file.saveAs': SaveAll,
                        'file.image': ImagePlus,
                        'file.assets': ImagePlus,
                        'file.history': History,
                      }
                    : {}),
                  'view.commands': Command,
                  'view.theme': SunMoon,
                }"
                :key="id"
                :disabled="
                  (id.startsWith('file.save') ||
                    ['file.html', 'file.print', 'file.image', 'file.assets'].includes(id)) &&
                  !ws.current
                "
                @select="run(id)"
              >
                <component :is="ico" />{{ registry.all().find((c) => c.id === id)?.label
                }}<kbd>{{ registry.all().find((c) => c.id === id)?.keys }}</kbd>
              </DropdownMenuItem>
            </DropdownMenuContent></DropdownMenuPortal
          >
        </DropdownMenuRoot>
        <i /><button
          class="icon"
          :disabled="!ws.current"
          :title="title('view.right')"
          :aria-pressed="right"
          @click="run('view.right')"
        >
          <PanelRight />
        </button>
        <WindowTools
          v-if="native"
          :saving="saving || attaching || library.busy"
          :flush-drafts="flushDrafts"
          :remember="library.remember"
        />
      </div>
    </header>
    <input ref="fileInput" type="file" hidden accept=".md,.txt,.markdown" multiple @change="load" />
    <input
      v-if="desktop"
      ref="imageInput"
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp,image/gif"
      @change="chooseImage"
    />
    <main>
      <aside v-if="left" class="left-panel">
        <div class="files">
          <div class="bar">
            <b>{{ $t('file') }}</b
            ><button class="icon ml-auto" :title="title('file.new')" @click="run('file.new')">
              <FilePlus2 /></button
            ><button class="icon" :title="title('file.open')" @click="run('file.open')">
              <FileInput />
            </button>
            <button
              v-if="desktop"
              class="icon"
              :title="title('workspace.open')"
              @click="run('workspace.open')"
            >
              <FolderOpen />
            </button>
          </div>
          <WorkspaceTree v-if="desktop" :library="library" @history="run('file.history')" />
          <button
            v-if="library.other.length"
            class="item folder"
            :aria-expanded="folder"
            @click="folder = !folder"
          >
            <ChevronDown :class="{ folded: !folder }" /><Folder />{{
              library.tree ? '其他文档' : '我的笔记'
            }}
          </button>
          <template v-if="folder">
            <button
              v-for="note of library.other"
              :key="note.id"
              class="item file"
              :title="note.file?.path ?? note.name"
              :class="{ chosen: note.id === ws.active }"
              @click="ws.show(note.id)"
            >
              <FileText /><span>{{ note.recovered ? '恢复 · ' : '' }}{{ note.name }}</span
              ><em v-if="note.dirty" />
            </button>
          </template>
        </div>
        <div v-if="p.outline && ws.current" class="outline">
          <div class="bar">
            <b>{{ $t('outline') }}</b
            ><button class="icon ml-auto" title="收起大纲" @click="run('view.outline')">
              <ChevronDown />
            </button>
          </div>
          <small v-if="!heads.length" class="px-4">还没有标题</small>
          <button
            v-for="h in heads"
            :key="h.line"
            class="item"
            :class="{ here: outlineLine === h.line }"
            :style="{ paddingLeft: 10 + (h.level - 1) * 14 + 'px' }"
            @click="editor?.jump(h.line)"
          >
            <span>{{ h.title }}</span>
          </button>
        </div>
      </aside>
      <ResizeHandle
        v-if="left"
        label="左栏宽度"
        :value="Math.min(p.leftPx, maxLeft)"
        :initial="defaults.leftPx"
        :min="170"
        :max="maxLeft"
        @change="p.leftPx = $event"
      />
      <section class="center">
        <TabBar
          :desktop="desktop"
          @command="run"
          @close="close"
          @batch="batch"
          @reload="reloadTab"
          @detach="moveOut"
          @split="divide"
        />
        <div v-if="ws.current?.external" class="external">
          <span>磁盘文件已变化，自动保存已暂停</span>
          <button @click="compare">查看差异</button>
          <button @click="run('file.saveAs')">另存为</button>
        </div>
        <SettingsPage
          v-if="ws.active === settingsId"
          :desktop="desktop"
          :commands="registry.all()"
        />
        <div
          v-else-if="ws.current"
          class="edit-group"
          :class="secondary ? 'divide-' + split?.side : ''"
        >
          <EditorPane
            :key="ws.active"
            ref="editor"
            :note="ws.current"
            @dirty="change"
            @composition="composition"
            @attach="addImage"
            @feedback="notify"
            @status="status"
            @reading="stats = $event"
            @heads="heads = $event"
            @selection="selection = $event"
          >
            <ResizeHandle
              label="编辑器分栏"
              :value="p.ratio"
              :initial="50"
              :min="28"
              :max="72"
              percent
              @change="p.ratio = $event"
            />
          </EditorPane>
          <SplitSource
            v-if="secondary"
            :key="secondary.id + '-' + ws.active"
            :desktop="desktop"
            :note="secondary"
            @dirty="change"
            @composition="composition"
            @save="desktop ? save(secondary, $event) : download(secondary)"
            @close="split = undefined"
          />
        </div>
        <section v-else class="empty">
          <img src="/orange.svg" width="52" alt="" />
          <h2>OrangeMark</h2>
          <Button v-if="ws.lastClosed" variant="outline" @click="ws.show(ws.lastClosed)"
            ><Undo2 />重新打开上个标签</Button
          >
          <Button v-if="desktop" variant="outline" @click="run('workspace.open')"
            ><FolderOpen />打开文件夹</Button
          >
          <Button variant="ghost" @click="run('file.new')"><FilePlus2 />新建文档</Button
          ><Button variant="ghost" @click="run('file.open')"
            ><FolderOpen />{{ desktop ? '打开文件' : '打开本地副本' }}</Button
          >
        </section>
      </section>
      <template v-if="right && ws.current">
        <ResizeHandle
          label="AI 侧栏宽度"
          :value="Math.min(p.rightPx, maxRight)"
          :initial="defaults.rightPx"
          :min="250"
          :max="maxRight"
          reverse
          @change="p.rightPx = $event"
        />
        <AssistantPanel
          :root-id="library.tree?.root.id"
          ref="assistant"
          :key="ws.current.id"
          :desktop="desktop"
          :apply="(s) => editor?.applySuggestion(s) ?? false"
          @settings="
            openAISettings = true;
            ws.show(settingsId)
          "
          :note="ws.current"
          v-model:draft="ws.current.draft"
          :selection="selection"
        />
      </template>
    </main>
    <footer>
      <button
        v-if="ws.current"
        class="file-status"
        :class="{ warning: ws.current.saveError }"
        :title="ws.current.file?.path || title('file.save')"
        @click="run('file.save')"
      >
        <Save v-if="desktop" /><FileText v-else />{{ fileStatus }}
      </button>
      <span v-if="ws.current">{{ $t(ws.current.mode) }}</span>
      <span v-else>OrangeMark · {{ appVersion }}</span>
      <button
        v-if="desktop && ws.current?.file"
        class="icon"
        :title="title('file.history')"
        @click="run('file.history')"
      >
        <History />
      </button>
      <span class="ml-auto" />
      <template v-if="ws.current"
        ><span>行 {{ line }}，列 {{ col }}</span
        ><span class="reading" :title="count + ' 个源码字符 · 正文按每分钟 300 字估算'"
          >{{ selection ? '选中 ' + wordCount(selection) + ' 字 · ' : '' }}{{ stats.words }} 字 ·
          {{ stats.minutes }} 分钟</span
        ><span
          >UTF-8{{ ws.current.file?.bom ? ' BOM' : '' }} {{ ws.current.file?.eol }}</span
        ></template
      >
      <button class="icon" :title="title('view.commands')" @click="run('view.commands')">
        <Keyboard />
      </button>
    </footer>
    <div v-if="message" class="toast" role="status">{{ message }}</div>
    <LibraryDialogs
      v-if="desktop"
      ref="dialogs"
      :library="library"
      @notify="notify"
      @replace="editor?.replaceAll($event)"
    />
    <DialogRoot :open="!!conflict" @update:open="!$event && (conflict = undefined)">
      <DialogPortal>
        <DialogOverlay class="overlay" />
        <DialogContent v-if="conflict" class="palette conflict">
          <DialogTitle class="text-lg font-semibold"
            >{{ conflict.note.name }} 已在外部更改</DialogTitle
          >
          <DialogDescription class="my-3"
            >写入已暂停。原文件保持不变，你可以将当前修改另存到其他位置。</DialogDescription
          >
          <div class="versions">
            <section>
              <b>当前修改</b>
              <pre>{{ conflict.local }}</pre>
            </section>
            <section>
              <b>磁盘内容</b>
              <pre>{{ conflict.disk ?? '文件已被删除，或内容无法读取。' }}</pre>
            </section>
          </div>
          <div class="flex justify-end gap-3 mt-4">
            <DialogClose as-child><Button variant="outline">继续编辑</Button></DialogClose>
            <Button
              v-if="conflict.disk !== null && ws.active === conflict.note.id"
              variant="outline"
              @click="reload"
              >载入磁盘版本</Button
            >
            <Button @click="saveCopy">另存为</Button>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
    <DialogRoot v-model:open="palette">
      <DialogPortal
        ><DialogOverlay class="overlay" /><DialogContent class="palette">
          <DialogTitle class="sr-only">命令面板</DialogTitle
          ><DialogDescription class="sr-only">搜索命令，回车执行首项</DialogDescription>
          <div class="search-row">
            <Search /><input
              v-model="query"
              placeholder="搜索命令…"
              aria-label="搜索命令"
              @keydown.enter="!$event.isComposing && choose(filtered[0]?.id)"
            /><DialogClose class="icon" title="关闭"><X /></DialogClose>
          </div>
          <div class="results">
            <button v-for="c in filtered" :key="c.id" @click="choose(c.id)">
              {{ c.label }}<kbd>{{ c.keys }}</kbd></button
            ><small v-if="!filtered.length">没有匹配的命令</small>
          </div>
        </DialogContent></DialogPortal
      >
    </DialogRoot>
  </div>
</template>
