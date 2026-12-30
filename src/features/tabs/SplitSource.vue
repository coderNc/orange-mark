<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X, Save } from '@lucide/vue'
import { EditorView, keymap } from '@codemirror/view'
import { StateEffect, Transaction } from '@codemirror/state'
import { history, defaultKeymap, historyKeymap, undo, redo } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { searchKeymap } from '@codemirror/search'
import { format, formats } from '../editor/writing'
import type { Note } from '@/stores/workspace'
import { documents } from '../editor/documents'
const props = defineProps<{ note: Note; desktop: boolean }>()
const emit = defineEmits<{
  close: []
  save: [as: boolean]
  dirty: [id: string, dirty: boolean]
  composition: [id: string, active: boolean]
}>()
const host = ref<HTMLElement>()
let view: EditorView
let mirroring = false
let composing = false
const snapshot = documents.get(props.note.id)
onMounted(() => {
  const main = snapshot.main
  const ext = [
    EditorView.lineWrapping,
    markdown(),
    EditorView.contentAttributes.of({ 'aria-label': '拆分编辑器', spellcheck: 'false' }),
    EditorView.domEventHandlers({
      compositionstart() {
        composing = true
        emit('composition', props.note.id, true)
      },
      compositionend() {
        composing = false
        emit('composition', props.note.id, false)
      },
    }),
    ...(main ? [] : [history()]),
    keymap.of([
      ...formats.map((f) => ({
        key: f.keys.replaceAll('+', '-').replace(/[A-Z]$/, (c) => c.toLowerCase()),
        run: () => {
          if (composing) return false
          format(view, f.id)
          return true
        },
      })),
      ...searchKeymap,
      ...(main
        ? [
            { key: 'Mod-z', run: () => undo(main) },
            { key: 'Mod-y', run: () => redo(main) },
            { key: 'Mod-Shift-z', run: () => redo(main) },
          ]
        : historyKeymap),
      ...defaultKeymap,
    ]),
    EditorView.updateListener.of((u) => {
      if (!main) snapshot.state = u.state
      if (!u.docChanged || mirroring) return
      if (main) {
        mirroring = true
        try {
          main.dispatch({
            changes: u.changes,
            userEvent: u.transactions[0]?.annotation(Transaction.userEvent),
          })
        } finally {
          mirroring = false
        }
      } else emit('dirty', props.note.id, documents.changed(props.note.id))
    }),
  ]
  view = new EditorView({
    parent: host.value,
    state: snapshot.state.update({ effects: StateEffect.reconfigure.of(ext) }).state,
  })
  if (main)
    snapshot.mirror = (changes) => {
      if (mirroring) return
      mirroring = true
      try {
        view.dispatch({ changes })
      } finally {
        mirroring = false
      }
    }
})
onBeforeUnmount(() => {
  if (composing) emit('composition', props.note.id, false)
  snapshot.mirror = undefined
  view.destroy()
})
</script>
<template>
  <div class="split-source">
    <div class="pane-heading">
      <span class="truncate">{{ note.name }}{{ note.dirty ? ' •' : '' }}</span>
      <button
        class="icon ml-auto"
        :title="desktop ? '保存拆分文档' : '下载拆分文档'"
        @click="emit('save', false)"
      >
        <Save />
      </button>
      <button class="icon" title="关闭拆分" @click="emit('close')"><X /></button>
    </div>
    <div
      class="editor-host"
      ref="host"
      @keydown.ctrl.s.prevent.stop="emit('save', $event.shiftKey)"
      @keydown.ctrl.w.prevent.stop="emit('close')"
    />
  </div>
</template>
