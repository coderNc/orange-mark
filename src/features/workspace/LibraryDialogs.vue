<script setup lang="ts">
import { computed, ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import {
  DialogRoot,
  DialogOverlay,
  DialogPortal,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
import { Undo2, X, History } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { useWorkspace } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
import { describe, type Opened } from '@/services/files'
import type { Library } from './library'
const props = defineProps<{ library: Library }>()
const lib = props.library
const ws = useWorkspace(),
  settings = useSettings()
const emit = defineEmits<{ replace: [text: string]; notify: [message: string] }>()
interface Revision {
  id: number
  time: number
  size: number
}
const historyId = ref<number>(),
  versions = ref<Revision[]>([]),
  selected = ref<number>(),
  text = ref<string>()
const clearing = ref(false)
const trash = computed(() => lib.tree?.trash ?? [])
const date = (time: number) => new Date(time).toLocaleString('zh-CN', { hour12: false })
const op = computed(() => lib.request)
async function select(id: number, revision: number) {
  selected.value = revision
  text.value = undefined
  clearing.value = false
  try {
    const data = await invoke<string>('revision', { id, revision })
    if (historyId.value === id && selected.value === revision) text.value = data
  } catch (error) {
    emit('notify', describe(error))
  }
}
async function history() {
  const id = ws.current?.file?.id
  if (!id) return emit('notify', '请先打开或保存本地文件')
  try {
    versions.value = await invoke<Revision[]>('versions', { id })
    if (ws.current?.file?.id !== id) return
    historyId.value = id
    text.value = undefined
    clearing.value = false
    if (versions.value.length) await select(id, versions.value[0].id)
  } catch (error) {
    emit('notify', describe(error))
  }
}
async function clear() {
  if (!clearing.value) {
    clearing.value = true
    return
  }
  try {
    await invoke('clear_versions', { id: historyId.value })
    historyId.value = undefined
    emit('notify', '已清空当前文档的历史版本')
  } catch (error) {
    emit('notify', describe(error))
  }
}
function restore() {
  if (ws.current?.file?.id !== historyId.value || text.value === undefined) return
  historyId.value = undefined
  emit('replace', text.value)
}
const recentList = ref<[number, string][]>([])
const recentOpen = ref(false)
async function recent() {
  try {
    recentList.value = settings.prefs.resume ? await invoke<[number, string][]>('recent_files') : []
    recentOpen.value = true
  } catch (error) {
    emit('notify', describe(error))
  }
}
async function openRecent(id: number) {
  try {
    ws.bind(await invoke<Opened>('open_recent', { id }))
    recentOpen.value = false
  } catch (error) {
    emit('notify', describe(error))
  }
}
async function clearRecent() {
  try {
    await invoke('clear_recent')
    recentList.value = []
  } catch (error) {
    emit('notify', describe(error))
  }
}
defineExpose({ history, recent })
</script>
<template>
  <DialogRoot v-model:open="recentOpen">
    <DialogPortal
      ><DialogOverlay class="overlay" /><DialogContent class="palette file-dialog">
        <DialogTitle>最近打开</DialogTitle>
        <DialogClose class="icon absolute right-4 top-4" title="关闭"><X /></DialogClose>
        <DialogDescription>{{
          settings.prefs.resume
            ? '按最近访问时间排列，最多保留 20 份文档。'
            : '在工作区设置中开启启动时恢复工作区，可记住最近文件。'
        }}</DialogDescription>
        <div class="results">
          <small v-if="!recentList.length">暂无最近文件</small>
          <button
            class="recent-item"
            v-for="[id, path] in recentList"
            :key="id"
            :title="path"
            @click="openRecent(id)"
          >
            <b>{{ path.split('\\').at(-1) }}</b><small>{{ path }}</small>
          </button>
        </div>
        <Button v-if="recentList.length" variant="ghost" size="sm" class="mt-3" @click="clearRecent"
          >清空记录</Button
        >
      </DialogContent></DialogPortal
    >
  </DialogRoot>
  <DialogRoot :open="!!op" @update:open="!$event && !lib.busy && (lib.request = undefined)">
    <DialogPortal
      ><DialogOverlay class="overlay" /><DialogContent v-if="op" class="palette file-dialog">
        <DialogTitle>{{ op.title }}</DialogTitle>
        <DialogDescription>
          <template v-if="op.kind === 'trash'"
            >将 {{ op.path }} 移入工作区的
            .orangemark/trash，可从回收站恢复。附件保留在原处。</template
          >
          <template v-else-if="op.kind === 'move'"
            >当前文件为 {{ op.path }}。移动后请检查相对链接，附件会留在原处。</template
          >
          <template v-else>选择文件夹并输入名称。</template>
        </DialogDescription>
        <form @submit.prevent="lib.apply">
          <template v-if="op.kind !== 'trash'">
            <label
              >名称<input
                v-model="op.name"
                aria-label="名称"
                required
                autocomplete="off"
                maxlength="200"
                :placeholder="op.kind === 'folder' ? '文件夹名称' : '文档名称，默认 .md'"
            /></label>
            <label
              >位置<select v-model="op.parent" aria-label="位置">
                <option v-for="dir of lib.folders" :key="dir" :value="dir">
                  {{ dir || '根目录' }}
                </option>
              </select></label
            >
          </template>
          <div class="flex justify-end gap-3 mt-4">
            <DialogClose as-child
              ><Button type="button" variant="outline" :disabled="lib.busy"
                >取消</Button
              ></DialogClose
            >
            <Button type="submit" :disabled="lib.busy">{{
              op.kind === 'trash' ? '移入回收站' : op.kind === 'move' ? '确认更改' : '创建'
            }}</Button>
          </div>
        </form>
      </DialogContent></DialogPortal
    >
  </DialogRoot>
  <DialogRoot v-model:open="lib.showTrash">
    <DialogPortal
      ><DialogOverlay class="overlay" /><DialogContent class="palette file-dialog">
        <DialogTitle>工作区回收站</DialogTitle>
        <DialogClose class="icon absolute right-4 top-4" title="关闭"><X /></DialogClose>
        <DialogDescription>恢复时保留原目录结构。若有重名文件，请先调整名称。</DialogDescription>
        <div class="results">
          <small v-if="!trash.length">回收站是空的</small>
          <button
            v-for="item in trash"
            :key="item.path"
            :disabled="lib.busy"
            :title="'恢复 ' + item.path"
            @click="
              lib.operate('restore', item.path);
              lib.apply();
              lib.request = undefined
            "
          >
            <Undo2 /><span class="truncate">{{ item.path.split('/').slice(1).join('/') }}</span>
            <small class="ml-auto">{{ date(Number(item.path.split('-')[0])) }}</small>
          </button>
        </div>
      </DialogContent></DialogPortal
    >
  </DialogRoot>
  <DialogRoot :open="historyId !== undefined" @update:open="!$event && (historyId = undefined)">
    <DialogPortal
      ><DialogOverlay class="overlay" /><DialogContent class="palette file-dialog conflict">
        <DialogTitle class="flex items-center gap-2"
          ><History />历史版本 · {{ ws.current?.name }}</DialogTitle
        >
        <DialogClose class="icon absolute right-4 top-4" title="关闭"><X /></DialogClose>
        <DialogDescription
          >选择保存前的版本，恢复后可以撤销。{{
            settings.prefs.autoSave
              ? '已开启自动保存，恢复的内容会写回文件。'
              : '按 Ctrl+S 将恢复的内容写回文件。'
          }}</DialogDescription
        >
        <template v-if="versions.length">
          <div class="revisions">
            <div>
              <button
                v-for="v of versions"
                :key="v.id"
                :class="{ chosen: v.id === selected }"
                @click="select(historyId!, v.id)"
              >
                {{ date(v.time) }}<small>{{ v.size }} 字节</small>
              </button>
            </div>
            <pre>{{ text === undefined ? '读取中…' : text || '（空文档）' }}</pre>
          </div>
          <div class="flex gap-3 mt-4">
            <Button variant="ghost" @click="clear" @blur="clearing = false">{{
              clearing ? '确认清空此文档历史' : '清空历史'
            }}</Button>
            <DialogClose as-child
              ><Button variant="outline" class="ml-auto">取消</Button></DialogClose
            >
            <Button :disabled="text === undefined || ws.current?.saving" @click="restore"
              >恢复到编辑器</Button
            >
          </div>
        </template>
        <p v-else class="py-8 text-center">暂无历史版本</p>
      </DialogContent></DialogPortal
    >
  </DialogRoot>
</template>
