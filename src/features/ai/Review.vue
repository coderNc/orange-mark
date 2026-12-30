<script setup lang="ts">
import { ref } from 'vue'
import { splitProposal, mergeParts } from './review'
import type { Suggestion } from './chat'
const props = defineProps<{ suggestion: Suggestion }>()
const emit = defineEmits<{ accept: [s: Suggestion]; reject: [] }>()
const parts = splitProposal(props.suggestion)
const use = ref(parts.map(() => true))
function submit() {
  const s = props.suggestion
  emit('accept', { ...s, insert: mergeParts(s.source.slice(s.from, s.to), parts, use.value) })
}
</script>
<template>
  <div class="review-list">
    <small>审阅替换 · 红色删除 / 绿色新增</small>
    <label v-for="(part, i) in parts" :key="i" :class="{ skipped: !use[i] }">
      <span v-if="parts.length > 1"
        ><input type="checkbox" v-model="use[i]" /> 修改 {{ i + 1 }} · 第
        {{ suggestion.source.slice(0, suggestion.from + part.from).split('\n').length }} 行</span
      >
      <p>
        {{ part.diff.prefix }}<del>{{ part.diff.removed }}</del><ins>{{ part.diff.added }}</ins
        >{{ part.diff.suffix }}
      </p>
    </label>
    <div class="flex justify-end gap-2">
      <button @click="emit('reject')">放弃</button>
      <button :disabled="!use.some(Boolean)" @click="submit">
        {{ parts.length === 1 ? '接受替换' : '接受选中（' + use.filter(Boolean).length + '）' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
label {
  display: block;
  margin: 8px 0;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--paper);
}
span {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--sub);
  margin-bottom: 6px;
}
.skipped p {
  opacity: 0.5;
}
p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
del {
  background: #f4494936;
}
ins {
  background: #14b5773b;
  text-decoration: none;
}
button {
  padding: 5px 9px;
  border-radius: 6px;
  font-size: 12px;
}
button:last-child {
  color: var(--accent);
  background: var(--tint);
}
</style>
