<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue'
import { CodeXml, Eye, Link2, Unlink } from '@lucide/vue'
import { EditorView, lineNumbers, highlightActiveLine, keymap } from '@codemirror/view'
import { Compartment, StateEffect, EditorSelection } from '@codemirror/state'
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { searchKeymap, openSearchPanel } from '@codemirror/search'
import { documents } from './documents'
import { liveStyle } from './live'
import { Images } from './images'
import { anchors, translate, type Anchor } from './scroll'
import { renderMarkdown, outline, parseMarkdown } from './markdown'
import type { Note } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
import type { Suggestion } from '../ai/chat'
import { isolateHistory } from '@codemirror/commands'
import TableDialog from './TableDialog.vue'
import Attachments from './Attachments.vue'
const assets = ref(false)
import { readTable, writeTable, type Grid } from './table'
import CellMenu from './CellMenu.vue'
import { liveTables } from './liveTables'
import './preview.css'
import { formats, format, reading } from './writing'
import './writing.css'

const props = defineProps<{ note: Note }>()
const emit = defineEmits<{
  dirty: [id: string, value: boolean]
  composition: [id: string, active: boolean]
  attach: [file: File]
  feedback: [message: string]
  status: [line: number, col: number, count: number]
  reading: [stats: ReturnType<typeof reading>]
  heads: [items: ReturnType<typeof outline>]
  selection: [value: string]
}>()
const settings = useSettings()
const snapshot = documents.get(props.note.id)
const host = ref<HTMLDivElement>(),
  paper = ref<HTMLElement>()
const blocks = ref<HTMLElement>()
let points: Anchor[] | undefined
let resize: ResizeObserver
let rendered = snapshot.state.doc
let parsed: ReturnType<typeof parseMarkdown> | undefined
let composing = false
function invalidate() {
  points = undefined
}
const live = computed(() => props.note.mode === 'live')
let view: EditorView,
  timer: number | undefined,
  locked = false
const prefs = new Compartment()
let imageFrame = 0
function refreshImages() {
  cancelAnimationFrame(imageFrame)
  imageFrame = requestAnimationFrame(() => {
    if (composing) return
    if (live.value) view.dispatch({ effects: prefs.reconfigure(appearance()) })
    else if (props.note.mode === 'split') preview()
  })
}
let images = new Images(props.note, settings.prefs.localImages, refreshImages)
const hl = HighlightStyle.define([
  {
    tag: [tags.heading, tags.processingInstruction, tags.list],
    color: 'var(--syntax)',
    fontWeight: '600',
  },
  { tag: [tags.url, tags.link, tags.quote, tags.monospace], color: 'var(--teal)' },
  { tag: tags.strong, fontWeight: 'bold' },
  { tag: tags.emphasis, fontStyle: 'italic' },
])
function appearance() {
  const p = settings.prefs
  return [
    p.lineNumbers && !live.value ? lineNumbers() : [],
    p.wrap || live.value ? EditorView.lineWrapping : [],
    live.value ? [liveStyle(images), liveTables] : highlightActiveLine(),
  ]
}
function preview() {
  if (composing) return
  if (!parsed || rendered !== snapshot.state.doc) {
    rendered = snapshot.state.doc
    parsed = parseMarkdown(rendered.toString())
    emit('reading', reading(parsed))
    emit('heads', outline(parsed))
  }
  const tokens = parsed
  if (props.note.mode === 'split' && blocks.value) renderMarkdown(tokens, blocks.value, images)
  invalidate()
}
function schedulePreview() {
  clearTimeout(timer)
  if (!composing) timer = window.setTimeout(preview, snapshot.state.doc.length > 100000 ? 240 : 100)
}
function composition(active: boolean) {
  composing = active
  emit('composition', props.note.id, active)
  if (!active) {
    schedulePreview()
    if (live.value) refreshImages()
  }
}
function status() {
  const { doc, selection } = snapshot.state
  const line = doc.lineAt(selection.main.head)
  emit('status', line.number, selection.main.head - line.from + 1, doc.length)
  emit('selection', doc.sliceString(selection.main.from, selection.main.to))
}
function follow(reverse = false) {
  if (locked || !settings.prefs.sync || !paper.value || props.note.mode !== 'split') return
  const [from, to] = reverse ? [paper.value, view.scrollDOM] : [view.scrollDOM, paper.value]
  if (rendered !== view.state.doc) return
  points ??= anchors(view, paper.value)
  if (points.length < 2) return
  locked = true
  to.scrollTop = translate(points, from.scrollTop, reverse)
  requestAnimationFrame(() => (locked = false))
}
const bar = ref<{ top: number; left: number }>()
let frame = 0
function position() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    bar.value = undefined
    if (!view.hasFocus || composing || !settings.prefs.toolbar) return
    const sel = view.state.selection.main
    if (sel.empty) return
    const point = view.coordsAtPos(sel.head)
    const area = view.scrollDOM.getBoundingClientRect()
    if (!point || point.bottom < area.top || point.top > area.bottom) return
    bar.value = {
      left: Math.max(
        8,
        Math.min(
          window.innerWidth - 242,
          Math.max(area.left + 5, Math.min(area.right - 240, point.left - 115)),
        ),
      ),
      top: Math.min(
        window.innerHeight - 48,
        point.top - area.top > 46 ? point.top - 44 : point.bottom + 4,
      ),
    }
  })
}
function formatSelection(id: string) {
  if (!composing) format(view, id)
}
function onScroll() {
  position()
  follow()
}
const table = ref<Grid>()
const cell = ref<{
  grid: Grid
  row: number
  col: number
  x: number
  y: number
  direct: boolean
  line: number
}>()
let commitCell: (grid: Grid) => void
function openCell(e: MouseEvent) {
  if (composing || !(e.target instanceof Element)) return
  const td = e.target.closest<HTMLTableCellElement>('td,th')
  const t = td?.closest<HTMLTableElement>('table[data-end]')
  if (!td || !t || (!live.value && rendered !== view.state.doc)) return
  const before = view.state.doc
  const line = Number(t.dataset.line)
  const from = before.line(line).from,
    to = before.line(Number(t.dataset.end)).to
  const grid = readTable(before.sliceString(from, to)),
    row = (td.parentNode as HTMLTableRowElement).rowIndex,
    col = td.cellIndex
  if (!grid || grid.rows[row]?.[col] === undefined) return
  const dimensions = [grid.rows.length, grid.align.length]
  e.preventDefault()
  cell.value = { grid, row, col, line, x: e.clientX, y: e.clientY, direct: e.type === 'dblclick' }
  commitCell = (next) => {
    cell.value = undefined
    if (view.state.doc !== before) return emit('feedback', '表格已变化，请重新编辑')
    let changes = { from, to, insert: writeTable(next) }
    if (next.rows.length === dimensions[0] && next.align.length === dimensions[1]) {
      const source = before.line(line + (row === 0 ? 0 : row + 1))
      const pipes = Array.from(source.text.matchAll(/(?<!\\)\|/g), (m) => m.index)
      if (pipes.length !== dimensions[1] + 1) return emit('feedback', '复杂表格请在源码中编辑')
      const start = pipes[col] + 1,
        end = pipes[col + 1]
      const raw = source.text.slice(start, end)
      const leading = raw.length - raw.trimStart().length
      const content = next.rows[row][col].trim().replace(/(?<!\\)\|/g, '\\|')
      const at = source.from + start + leading
      changes = {
        from: at,
        to: at + raw.trim().length,
        insert: content + (content.endsWith('\\') && raw.trimEnd() === raw ? ' ' : ''),
      }
    }
    view.dispatch({
      changes,
      annotations: isolateHistory.of('full'),
      userEvent: 'input.table',
    })
    nextTick(() => view.focus())
  }
}
let applyGrid: (text: string) => void
function openGrid(from: number, to: number, grid: Grid) {
  const before = view.state.doc
  table.value = grid
  applyGrid = (insert: string) => {
    table.value = undefined
    if (before !== view.state.doc) return
    view.dispatch({ changes: { from, to, insert }, userEvent: 'input.table' })
    nextTick(() => view.focus())
  }
}
function editTable(e: MouseEvent) {
  const el = e.target
  if (
    !(el instanceof HTMLButtonElement) ||
    !el.dataset.edit ||
    composing ||
    rendered !== view.state.doc
  )
    return
  const t = el.closest('table')!
  const from = rendered.line(Number(t.dataset.line)).from,
    to = rendered.line(Number(t.dataset.end)).to
  const grid = readTable(rendered.sliceString(from, to))
  if (grid) openGrid(from, to, grid)
  else el.textContent = '复杂表格请在源码中编辑'
}
function checkTask(e: Event) {
  const el = e.target
  if (!(el instanceof HTMLInputElement) || !el.dataset.task) return
  const number = Number(el.dataset.task)
  if (composing || rendered !== view.state.doc || number > view.state.doc.lines) {
    el.checked = el.defaultChecked
    return preview()
  }
  const line = view.state.doc.line(number)
  const match = line.text.match(/^(?:\s*>\s*)*\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\](?=\s|$)/)
  if (!match) return preview()
  const from = line.from + match[0].length - 2
  view.dispatch({ changes: { from, to: from + 1, insert: el.checked ? 'x' : ' ' } })
}
onMounted(() => {
  const ext = [
    history(),
    markdown({ base: markdownLanguage }),
    EditorView.domEventHandlers({
      dragover(e) {
        if (!e.dataTransfer?.types.includes('Files')) return false
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        return true
      },
      drop(e, v) {
        if (!e.dataTransfer?.files.length) return false
        e.preventDefault()
        if (composing) return true
        const files = Array.from(e.dataTransfer.files)
        if (files.length !== 1 || !files[0].type.startsWith('image/')) {
          emit('feedback', '请一次拖入一张 PNG、JPEG、GIF 或 WebP 图片')
          return true
        }
        const pos = v.posAtCoords({ x: e.clientX, y: e.clientY })
        if (pos !== null) v.dispatch({ selection: { anchor: pos } })
        emit('attach', files[0])
        return true
      },
      paste(e) {
        const file = e.clipboardData?.files[0]
        if (!file?.type.startsWith('image/') || composing) return false
        e.preventDefault()
        emit('attach', file)
        return true
      },
      compositionstart: () => {
        composition(true)
      },
      compositionend: () => {
        composition(false)
      },
    }),
    syntaxHighlighting(hl),
    // Run Markdown formatting before CodeMirror's Mod-i (selectParentSyntax).
    keymap.of([
      ...formats.map((f) => ({
        key: f.keys.replaceAll('+', '-').replace(/[A-Z]$/, (c) => c.toLowerCase()),
        run: () => {
          if (composing) return false
          formatSelection(f.id)
          return true
        },
      })),
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
    ]),
    prefs.of(appearance()),
    EditorView.contentAttributes.of({ 'aria-label': 'Markdown 编辑器', spellcheck: 'false' }),
    EditorView.updateListener.of((u) => {
      snapshot.state = u.state
      if (u.docChanged) {
        snapshot.mirror?.(u.changes)
        emit('dirty', props.note.id, documents.changed(props.note.id))
        schedulePreview()
      }
      if (u.geometryChanged) invalidate()
      if (u.docChanged || u.selectionSet) status()
      if (u.focusChanged || u.selectionSet || u.geometryChanged) position()
    }),
  ]
  // Reconfigure the existing EditorState so the history field survives tab switches.
  const state = snapshot.state.update({ effects: StateEffect.reconfigure.of(ext) }).state
  snapshot.state = state
  view = new EditorView({ state, parent: host.value })
  snapshot.main = view
  resize = new ResizeObserver(invalidate)
  resize.observe(blocks.value!)
  resize.observe(view.scrollDOM)
  preview()
  status()
  locked = true
  nextTick(() => {
    if (!host.value) return
    view.scrollDOM.scrollTop = snapshot.top
    view.scrollDOM.scrollLeft = snapshot.left
    if (paper.value) paper.value.scrollTop = snapshot.previewTop
    view.scrollDOM.addEventListener('scroll', onScroll)
    requestAnimationFrame(() => (locked = false))
  })
})
watch(
  () => [props.note.file?.path, settings.prefs.localImages] as const,
  ([path, enabled], [prev, wasEnabled]) => {
    if (path === prev && enabled === wasEnabled) return
    images.dispose()
    images = new Images(props.note, enabled, refreshImages)
    refreshImages()
  },
)
watch(
  () => [props.note.mode, settings.prefs.lineNumbers, settings.prefs.wrap],
  () => {
    view.dispatch({ effects: prefs.reconfigure(appearance()) })
    invalidate()
    if (props.note.mode === 'split') preview()
    nextTick(() => view.requestMeasure())
  },
)
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  images.dispose()
  cancelAnimationFrame(imageFrame)
  if (composing) emit('composition', props.note.id, false)
  resize.disconnect()
  clearTimeout(timer)
  snapshot.state = view.state
  snapshot.main = undefined
  snapshot.top = view.scrollDOM.scrollTop
  snapshot.left = view.scrollDOM.scrollLeft
  snapshot.previewTop = paper.value?.scrollTop ?? 0
  view.scrollDOM.removeEventListener('scroll', onScroll)
  view.destroy()
})
function jump(n: number) {
  const at = view.state.doc.line(Math.min(n, view.state.doc.lines)).from
  view.dispatch({
    selection: EditorSelection.cursor(at),
    effects: EditorView.scrollIntoView(at, { y: 'start' }),
  })
  paper.value?.querySelector('[data-line="' + n + '"]')?.scrollIntoView({ block: 'start' })
  view.focus()
}
function insert(text: string) {
  view.dispatch(view.state.replaceSelection(text), {
    userEvent: 'input.image',
    scrollIntoView: true,
  })
  view.focus()
}
function replaceAll(text: string, disk = false) {
  const doc = view.state.toText(text)
  if (disk) snapshot.saved = doc
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: doc },
    selection: EditorSelection.cursor(Math.min(view.state.selection.main.head, doc.length)),
    userEvent: 'input.restore',
    scrollIntoView: true,
  })
  emit('dirty', props.note.id, documents.changed(props.note.id))
}
defineExpose({
  formatSelection,
  applySuggestion(s: Suggestion) {
    if (
      composing ||
      props.note.id !== s.id ||
      props.note.file?.path !== s.path ||
      view.state.doc.toString() !== s.source
    )
      return false
    view.dispatch({
      changes: { from: s.from, to: s.to, insert: s.insert },
      annotations: isolateHistory.of('full'),
      userEvent: 'input.ai',
      scrollIntoView: true,
    })
    view.focus()
    return true
  },
  attachments: () => (assets.value = true),
  newTable: () => {
    const at = view.state.doc.lineAt(view.state.selection.main.head).to
    openGrid(at, at, {
      align: ['---', '---'],
      rows: [
        ['列 1', '列 2'],
        ['', ''],
      ],
    })
    const apply = applyGrid
    applyGrid = (text) => apply((at ? '\n\n' : '') + text + '\n\n')
  },
  jump,
  insert,
  replaceAll,
  find: () => openSearchPanel(view),
  focus: () => view.focus(),
})
</script>
<template>
  <div class="sheets" :class="note.mode" @dblclick="openCell" @contextmenu="openCell">
    <CellMenu
      v-if="cell"
      v-bind="cell"
      @apply="commitCell($event)"
      @close="cell = undefined"
      @source="
        jump(cell.line);
        cell = undefined
      "
    />
    <div
      v-if="bar && settings.prefs.toolbar"
      role="toolbar"
      aria-label="选区格式"
      class="format-bar"
      :style="{ left: bar.left + 'px', top: bar.top + 'px' }"
      @mousedown.prevent
    >
      <button
        v-for="f in formats"
        :key="f.id"
        class="icon"
        :aria-label="f.label"
        :title="f.label + '  ' + f.keys"
        @click="formatSelection(f.id)"
      >
        <component :is="f.icon" />
      </button>
    </div>
    <section class="source-pane">
      <div v-if="note.mode === 'split'" class="pane-heading"><CodeXml /> Markdown</div>
      <div ref="host" class="editor-host" />
    </section>
    <template v-if="note.mode === 'split'"><slot /></template>
    <section v-show="note.mode === 'split'" class="preview-pane">
      <div class="pane-heading">
        <Eye /> 实时预览
        <button
          class="icon ml-auto"
          title="同步滚动"
          :aria-pressed="settings.prefs.sync"
          @click="settings.prefs.sync = !settings.prefs.sync"
        >
          <Link2 v-if="settings.prefs.sync" /><Unlink v-else />
        </button>
      </div>
      <article
        ref="paper"
        class="preview"
        @scroll="follow(true)"
        @change="checkTask"
        @click="editTable"
      >
        <div ref="blocks" />
      </article>
    </section>
    <TableDialog
      v-if="table"
      :initial="table"
      @close="table = undefined"
      @apply="applyGrid($event)"
    />
    <Attachments v-if="assets" :view="view" :note="note" @close="assets = false" />
  </div>
</template>
