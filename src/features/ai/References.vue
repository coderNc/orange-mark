<script setup lang="ts">
import { computed, ref, onMounted, watch, onBeforeUnmount } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { documents } from '../editor/documents'
import { useWorkspace } from '@/stores/workspace'
import { describe } from '@/services/files'
const props = defineProps<{ rootId?: number }>()
const emit = defineEmits<{ close: []; add: [r: { label: string; text: string }] }>()
const dialog = ref<HTMLDialogElement>()
const ws = useWorkspace()
const others = computed(() => ws.notes.filter((n) => n.id !== ws.active && ws.tabs.includes(n.id)))
const query = ref(''),
  error = ref(''),
  pending = ref(false)
type Hit = { path: string; line: number; excerpt: string }
const hits = ref<Hit[]>([])
let serial = 0,
  timer = 0
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => {
  serial++
  clearTimeout(timer)
})
watch([query, () => props.rootId], () => {
  const token = ++serial
  clearTimeout(timer)
  hits.value = []
  error.value = ''
  pending.value = false
  const term = query.value.trim(),
    id = props.rootId
  if (!term || !id) return
  pending.value = true
  timer = window.setTimeout(async () => {
    try {
      const response = await invoke<{ hits: Hit[]; limited: boolean; skipped: number }>(
        'search_workspace',
        { id, term },
      )
      if (serial !== token) return
      hits.value = response.hits.filter((h) => h.excerpt).slice(0, 20)
      if (!hits.value.length) error.value = '未找到可引用的正文片段'
      else if (response.limited || response.skipped) error.value = '部分文件未纳入搜索'
    } catch (e) {
      if (serial === token) error.value = describe(e)
    } finally {
      if (serial === token) pending.value = false
    }
  }, 220)
})
</script>
<template>
  <dialog ref="dialog" aria-label="添加参考资料" @cancel.prevent="emit('close')">
    <header><strong>添加参考资料</strong><button @click="emit('close')">关闭</button></header>
    <p>点击添加内容快照，发送时才交给模型。参考内容仅用于下一次成功请求。</p>
    <h4>其他标签 · 全文（含未保存修改）</h4>
    <button
      v-for="n in others"
      :key="n.id"
      class="item"
      :title="n.file?.path"
      @click="emit('add', { label: n.name, text: documents.content(n.id) })"
    >
      {{ n.name }} · {{ documents.get(n.id).state.doc.length }} 字符
    </button>
    <p v-if="!others.length">没有其他打开的文档</p>
    <h4>工作区检索 · 只引用下方片段</h4>
    <input
      v-if="rootId"
      v-model="query"
      aria-label="检索工作区片段"
      placeholder="输入关键词搜索已保存正文"
    />
    <p v-else>先打开一个文件夹即可检索。</p>
    <p v-if="pending">正在搜索…</p>
    <p v-if="error">{{ error }}</p>
    <button
      v-for="h in hits"
      :key="h.path"
      class="item"
      @click="
        emit('add', {
          label: h.path.split('/').at(-1) + ' · 第 ' + h.line + ' 行',
          text: h.excerpt,
        })
      "
    >
      <b>{{ h.path }} · {{ h.line }}</b>{{ h.excerpt }}
    </button>
  </dialog>
</template>
<style scoped>
dialog {
  margin: auto;
  padding: 22px;
  width: min(510px, 88vw);
  max-height: 78vh;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow);
}
dialog::backdrop {
  background: #17120c55;
}
header {
  display: flex;
  justify-content: space-between;
}
header button,
p {
  font-size: 12px;
  color: var(--sub);
}
p {
  margin: 8px 0;
}
h4 {
  font-weight: 600;
  margin: 18px 0 8px;
}
.item,
input {
  width: 100%;
  padding: 8px;
  border-radius: 6px;
  font-size: 13px;
  text-align: left;
  display: block;
  overflow-wrap: anywhere;
}
input {
  border: 1px solid var(--line);
}
b {
  display: block;
  color: var(--accent);
  font-size: 12px;
}
</style>
