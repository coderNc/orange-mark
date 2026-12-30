<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import {
  Sparkles,
  ArrowUp,
  Square,
  Settings2,
  Trash2,
  ScanText,
  FileText,
  Pencil,
  Check,
  X,
} from '@lucide/vue'
import type { Note } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
import {
  conversation,
  clearChat,
  send,
  stop,
  type Suggestion,
  sessions,
  changeSession,
  renameSession,
} from './chat'
import References from './References.vue'
import Review from './Review.vue'
import Answer from './Answer.vue'
const props = defineProps<{
  note: Note
  selection: string
  desktop: boolean
  rootId?: number
  apply: (s: Suggestion) => boolean
}>()
defineEmits<{ settings: [] }>()
const draft = defineModel<string>('draft', { required: true })
const list = sessions(props.note)
const chat = computed(() => conversation(props.note)),
  settings = useSettings()
const adding = ref(false)
const editingTitle = ref(false),
  titleDraft = ref(''),
  titleInput = ref<HTMLInputElement>()
function startRename() {
  confirmClear.value = false
  titleDraft.value = chat.value.title
  editingTitle.value = true
  nextTick(() => {
    titleInput.value?.focus()
    titleInput.value?.select()
  })
}
function finishRename() {
  renameSession(props.note, titleDraft.value)
  editingTitle.value = false
}
watch(chat, () => {
  editingTitle.value = false
})
function addReference(r: { label: string; text: string }) {
  adding.value = false
  if (!r.text.trim() || r.text.length > 40000) {
    chat.value.error = '请选择有正文且不超过 4 万字符的参考资料'
    return
  }
  chat.value.error = ''
  if (!chat.value.refs.some((v) => v.text === r.text && v.label === r.label))
    chat.value.refs.push(r)
}
const ready = computed(
  () => props.desktop && !!settings.prefs.aiAddress && !!settings.prefs.aiModel,
)
const context = computed(() =>
  props.selection ? '选区 · ' + props.selection.length + ' 字' : '全文 · ' + props.note.name,
)
const input = ref<HTMLTextAreaElement>(),
  thread = ref<HTMLElement>(),
  confirmClear = ref(false)
const address = computed(() => {
  try {
    return new URL(settings.prefs.aiAddress).host
  } catch {
    return '请检查接口'
  }
})
const same = computed(
  () => chat.value.provider === JSON.stringify([settings.prefs.aiAddress, settings.prefs.aiModel]),
)
const actions = ['提炼文章要点', '润色选中段落', '检查错别字', '扩写细节', '翻译成英文']
function edit() {
  chat.value.edit = true
  chat.value.include = true
  input.value?.focus()
}
defineExpose({ edit })
function submit() {
  if (!ready.value || !draft.value.trim()) return
  void send(props.note)
}
function enter(e: KeyboardEvent) {
  if (!e.isComposing && !e.shiftKey) {
    e.preventDefault()
    submit()
  }
}
function accept(s: Suggestion) {
  if (!chat.value.proposal) return
  if (!props.apply(s)) {
    chat.value.error = '原文已变化，无法替换。请放弃后重新生成。'
    return
  }
  chat.value.proposal = undefined
  chat.value.error = ''
}
function scroll() {
  if (thread.value) thread.value.scrollTop = thread.value.scrollHeight
}
watch(
  () => [chat.value.turns.at(-1)?.answer, chat.value.busy],
  () => {
    const el = thread.value
    if (!el || el.scrollHeight - el.scrollTop - el.clientHeight < 100 || !chat.value.busy)
      nextTick(scroll)
  },
)
onMounted(scroll)
</script>
<template>
  <aside class="assistant">
    <div class="bar">
      <Sparkles class="brand-icon" /><b>AI 助手</b>
      <select
        v-if="desktop && settings.prefs.profiles.length"
        aria-label="切换模型"
        class="badge truncate min-w-0"
        :title="settings.prefs.aiAddress"
        :disabled="!!chat.busy || !!chat.proposal"
        :value="settings.profileIndex()"
        @change="settings.switchModel(Number(($event.target as HTMLSelectElement).value))"
      >
        <option value="-1" disabled>{{ settings.prefs.aiModel || '选择模型' }}</option>
        <option v-for="(p, i) in settings.prefs.profiles" :key="i" :value="i">
          {{ p.model }} ·
          {{
            settings.prefs.providers.find((item) => item.address === p.address)?.name || p.address
          }}
        </option>
      </select>
      <span v-else class="badge truncate" :title="settings.prefs.aiAddress">{{
        ready ? settings.prefs.aiModel : '未配置'
      }}</span>
      <button v-if="desktop" class="icon ml-auto" title="模型设置" @click="$emit('settings')">
        <Settings2 />
      </button>
      <button
        v-if="chat.turns.length || list.items.length > 1"
        class="icon"
        :disabled="!!chat.busy"
        title="清空对话"
        @click="
          editingTitle = false;
          confirmClear = !confirmClear
        "
      >
        <Trash2 />
      </button>
    </div>
    <div v-if="desktop && editingTitle" class="ai-tools conversation-list">
      <input
        ref="titleInput"
        v-model="titleDraft"
        aria-label="会话名称"
        maxlength="60"
        placeholder="留空使用首条提问"
        @keydown.enter.stop="!$event.isComposing && finishRename()"
        @keydown.esc.stop="editingTitle = false"
      />
      <button title="取消改名" @click="editingTitle = false"><X /></button>
      <button title="保存名称" @click="finishRename"><Check /></button>
    </div>
    <div v-else-if="desktop" class="ai-tools conversation-list">
      <select
        aria-label="切换会话"
        :disabled="!!chat.busy || !!chat.proposal"
        :value="list.active"
        @change="
          confirmClear = false;
          changeSession(note, Number(($event.target as HTMLSelectElement).value))
        "
      >
        <option v-for="(session, i) in list.items" :key="session.key" :value="i">
          {{ i + 1 }} · {{ session.title || session.turns[0]?.prompt.slice(0, 26) || '新对话' }}
        </option>
      </select>
      <button title="重命名会话" @click="startRename"><Pencil /></button>
      <button
        :disabled="!!chat.busy || !!chat.proposal"
        @click="
          confirmClear = false;
          changeSession(note)
        "
      >
        新建对话
      </button>
    </div>
    <div v-if="confirmClear" class="ai-tools">
      清空当前对话？<button
        @click="
          clearChat(note);
          confirmClear = false
        "
      >
        确认清空
      </button>
    </div>
    <div v-if="!chat.turns.length" class="ai-info">
      <div class="spark"><Sparkles /></div>
      <h3>与文档一起写作</h3>
      <p>
        {{
          !desktop
            ? '请使用 Windows 桌面版连接模型。'
            : ready
              ? '选中文字即可引用，编辑结果由你审阅。'
              : '先配置模型，再发送问题或编辑选区。'
        }}
      </p>
      <button
        v-for="(label, i) in actions"
        :key="label"
        @click="
          draft = label;
          chat.edit = !!i;
          chat.include = true;
          input?.focus()
        "
      >
        <ScanText />{{ label }}
      </button>
    </div>
    <div v-else ref="thread" class="thread">
      <section v-for="(turn, i) in chat.turns" :key="i">
        <small>{{ turn.label }}</small>
        <p class="ask">{{ turn.prompt }}</p>
        <Review
          v-if="i === chat.turns.length - 1 && chat.proposal"
          :suggestion="chat.proposal"
          @reject="
            chat.proposal = undefined;
            chat.error = ''
          "
          @accept="accept"
        />
        <Answer v-else-if="turn.complete" :text="turn.answer" />
        <template v-else
          ><p>{{ turn.answer }}</p>
          <small v-if="!turn.complete">{{
            chat.busy && i === chat.turns.length - 1 ? '正在生成…' : '未完成'
          }}</small></template
        >
      </section>
    </div>
    <div v-if="chat.turns.length && !same" class="notice">已切换模型，再次发送会开始新对话。</div>
    <div v-if="chat.error" role="status" class="notice">{{ chat.error }}</div>
    <div v-if="!ready && desktop" class="ai-tools">
      <button @click="$emit('settings')">配置模型</button>
    </div>
    <References v-if="adding" :root-id="rootId" @close="adding = false" @add="addReference" />
    <div class="composer">
      <div v-if="chat.refs.length" class="refs">
        <button
          v-for="(r, i) in chat.refs"
          :key="i"
          :disabled="!!chat.busy"
          :title="r.text.slice(0, 500)"
          @click="chat.refs.splice(i, 1)"
        >
          <b class="truncate">{{ r.label }} · {{ r.text.length }} 字符</b> ×
        </button>
      </div>
      <div class="controls">
        <button :aria-pressed="!chat.edit" @click="chat.edit = false">问答</button>
        <button :aria-pressed="chat.edit" @click="edit">编辑</button>
        <button v-if="desktop" :disabled="!!chat.busy" @click="adding = true" title="添加参考资料">
          @ 引用
        </button>
        <label
          v-if="!chat.edit && same && chat.turns.length"
          title="额外发送最近 4 轮已完成的问答内容"
          ><input type="checkbox" v-model="chat.memory" />带上对话</label
        >
      </div>
      <label class="reference" :title="context"
        ><input type="checkbox" v-model="chat.include" /><FileText /><b class="truncate">{{
          chat.include ? context : '不引用正文'
        }}</b></label
      >
      <textarea
        ref="input"
        v-model="draft"
        aria-label="AI 草稿"
        :placeholder="chat.edit ? '描述希望怎样改写…' : '写下你的问题…'"
        rows="3"
        @keydown.enter="enter"
      />
      <div class="flex items-center justify-between gap-1">
        <small class="truncate" :title="settings.prefs.aiAddress">{{
          ready ? '发送至 ' + address : 'Enter 发送 · Shift+Enter 换行'
        }}</small>
        <button v-if="chat.busy" class="icon shrink-0" title="停止生成" @click="stop(chat)">
          <Square />
        </button>
        <button
          v-else
          class="icon shrink-0"
          title="发送"
          :disabled="!ready || !draft.trim() || !!chat.proposal"
          @click="submit"
        >
          <ArrowUp />
        </button>
      </div>
    </div>
  </aside>
</template>
<style scoped>
.conversation-list input {
  min-width: 0;
  flex: 1;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.conversation-list select {
  min-width: 0;
  flex: 1;
  color: var(--sub);
  text-overflow: ellipsis;
}
.refs {
  max-height: 74px;
  overflow: auto;
}
.refs button {
  max-width: 100%;
  background: var(--hover);
  color: var(--sub);
  padding: 3px 6px;
  border-radius: 4px;
  font-size: 12px;
  margin-bottom: 4px;
}
.controls {
  flex-wrap: wrap;
}
.assistant .bar {
  flex: none;
}
.assistant .bar b {
  white-space: nowrap;
}
.ai-tools,
.controls,
.reference,
.controls label {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
}
.ai-tools {
  justify-content: flex-end;
  padding: 8px 14px;
  color: var(--sub);
}
.ai-tools button,
.controls button {
  background: transparent;
  color: var(--sub);
  padding: 4px 8px;
  border-radius: 6px;
  white-space: nowrap;
}
.ai-tools button:last-child,
.controls button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--tint);
}
.controls label {
  margin-left: auto;
  color: var(--sub);
}
.reference {
  margin-top: 8px;
  color: var(--sub);
  cursor: pointer;
}
.reference svg {
  width: 14px;
}
.reference b {
  font-weight: 400;
}
.composer {
  flex: none;
  margin-top: 6px;
}
.thread {
  overflow: auto;
  min-height: 0;
  padding: 8px 16px;
  flex: 1;
  font-size: 13px;
  line-height: 1.75;
}
.thread section {
  margin-bottom: 20px;
}
.thread p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ask {
  background: var(--tint);
  border-radius: 10px 2px 10px 10px;
  margin: 4px 0 12px;
  padding: 8px 10px;
}
.notice {
  padding: 6px 14px;
  color: var(--accent);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
