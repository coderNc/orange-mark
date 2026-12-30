<script setup lang="ts">
import { invoke } from '@tauri-apps/api/core'
import { onMounted, ref, computed } from 'vue'
import { ensureSyntaxTree } from '@codemirror/language'
import type { EditorView } from '@codemirror/view'
import type { Note } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
import { relativeImage, copyImage } from './images'
import { uploadImage, httpsAddress } from './upload'
const props = defineProps<{ view: EditorView; note: Note }>()
const emit = defineEmits<{ close: [] }>()
const prefs = useSettings().prefs
const modal = ref<HTMLDialogElement>()
const busy = ref(false),
  all = ref(false),
  token = ref(''),
  message = ref(''),
  selected = ref(''),
  confirm = ref(false)
const endpoint = computed(() => httpsAddress(prefs.uploadEndpoint, true))
const original = props.view.state.doc
const paths = new Map<string, { from: number; to: number }[]>()
const tree = ensureSyntaxTree(props.view.state, original.length, 200)
tree?.iterate({
  enter(node) {
    if (node.name !== 'Image') return
    const url = node.node.getChild('URL')
    if (!url) return
    const path = relativeImage(original.sliceString(url.from, url.to).replace(/^<|>$/g, ''))
    if (!path) return
    const refs = paths.get(path) ?? []
    refs.push({ from: url.from, to: url.to })
    paths.set(path, refs)
  },
})
selected.value = paths.keys().next().value ?? ''
onMounted(() => modal.value?.showModal())
async function run(remote: boolean) {
  if (busy.value) return
  const target = props.note.file
  if (!target || !selected.value || (remote && all.value)) return
  const chosen = all.value ? [...paths.keys()] : [selected.value]
  busy.value = true
  message.value = ''
  const { id, version } = target
  const changes: { from: number; to: number; insert: string }[] = []
  const unchanged = () =>
    props.view.state.doc === original &&
    props.note.file?.id === id &&
    props.note.file.version === version
  let copies = 0
  try {
    for (const path of chosen) {
      if (!unchanged()) throw Error()
      const bytes = await invoke<ArrayBuffer>('local_image', { id, version, relative: path })
      const ext = path.split('.').pop()!.toLowerCase().replace('jpg', 'jpeg')
      const file = new File([bytes], 'image.' + ext, { type: 'image/' + ext })
      const link = remote
        ? await uploadImage(endpoint.value ?? '', file, token.value.trim())
        : await copyImage(file, target, prefs.imageFolder)
      if (!remote) copies++
      if (!unchanged()) {
        message.value =
          '文档已变化，未更新引用。' +
          (remote ? '新地址为 ' + link : '已复制 ' + copies + ' 张图片。')
        return
      }
      changes.push(...paths.get(path)!.map((range) => ({ ...range, insert: link })))
    }
    props.view.dispatch({
      changes: changes.sort((a, b) => a.from - b.from),
      userEvent: 'input.attachment',
    })
    emit('close')
  } catch {
    message.value = remote
      ? '上传未确认，请检查图片、接口、跨域权限与返回地址。原链接未修改。'
      : '复制中断，已复制 ' + copies + ' 张。请检查文档、图片路径和权限。原链接未修改。'
  } finally {
    busy.value = false
    token.value = ''
    confirm.value = false
  }
}
</script>
<template>
  <dialog
    ref="modal"
    class="assets-modal"
    aria-label="管理图片附件"
    @cancel.prevent="!busy && emit('close')"
  >
    <strong>管理图片附件</strong>
    <p v-if="!note.file">请先保存文档。</p>
    <p v-else-if="!tree">文档仍在解析，请稍后重试。</p>
    <p v-else-if="!paths.size">当前没有可管理的本地行内图片。</p>
    <template v-else>
      <p>更新当前文档中所选图片的全部同路径引用，保留原文件。可撤销链接修改。</p>
      <label v-if="paths.size > 1 && !confirm" class="flex gap-2 items-center mb-2"
        ><input type="checkbox" v-model="all" :disabled="busy" style="width: auto" />复制全部
        {{ paths.size }} 张图片并更新引用</label
      >
      <select v-if="!all" v-model="selected" aria-label="图片路径" :disabled="busy || confirm">
        <option v-for="[path, refs] in paths" :key="path" :value="path">
          {{ path }} · {{ refs.length }} 处
        </option>
      </select>
      <template v-if="confirm">
        <p>将把这张图片发送至 {{ endpoint }}。图片可能公开，上传后仅显示远程链接占位。</p>
        <input
          v-model="token"
          type="password"
          placeholder="Bearer 令牌（可选，仅本次）"
          autocomplete="off"
          :disabled="busy"
        />
      </template>
      <p v-else-if="!endpoint">可在设置的「图片与附件」中填写不含查询参数的 HTTPS 图床地址。</p>
    </template>
    <p role="status">{{ busy ? '处理中…' : message }}</p>
    <footer>
      <button :disabled="busy" @click="emit('close')">关闭</button>
      <template v-if="note.file && selected">
        <button v-if="!confirm" :disabled="busy" @click="run(false)">
          复制到{{ prefs.imageFolder === 'shared' ? '共享' : '文档' }}目录并替换
        </button>
        <button
          v-if="!all"
          :disabled="busy || !endpoint"
          @click="confirm ? run(true) : (confirm = true)"
        >
          {{ confirm ? '确认上传并替换' : '上传到图床…' }}
        </button>
      </template>
    </footer>
  </dialog>
</template>
<style scoped>
.assets-modal {
  margin: auto;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--shadow);
  width: 490px;
}
.assets-modal::backdrop {
  background: #17120c55;
}
p {
  margin: 12px 0;
  color: var(--sub);
  font-size: 13px;
  overflow-wrap: anywhere;
}
input,
select {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 8px;
}
footer {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
button {
  border-radius: 6px;
  background: var(--hover);
  padding: 6px 10px;
  font-size: 13px;
}
button:last-child {
  background: var(--tint);
  color: var(--accent);
}
button:disabled {
  opacity: 0.45;
}
</style>
