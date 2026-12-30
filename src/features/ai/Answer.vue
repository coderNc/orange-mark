<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { parseMarkdown, renderMarkdown } from '../editor/markdown'
const props = defineProps<{ text: string }>()
const root = ref<HTMLElement>()
function render() {
  if (!root.value) return
  renderMarkdown(parseMarkdown(props.text), root.value, { resolve: () => undefined }, true)
}
onMounted(render)
watch(() => props.text, render)
</script>
<template><div ref="root" class="preview ai-answer" /></template>
<style scoped>
.ai-answer {
  padding: 0;
  overflow: auto;
  user-select: text;
  font-size: 13px;
  line-height: 1.75;
}
.ai-answer :deep(:is(h1, h2, h3)) {
  font-size: 1.1em;
  letter-spacing: normal;
}
.ai-answer :deep(pre) {
  font-size: 13px;
}
.ai-answer :deep(table) {
  font-size: 12px;
}
</style>
