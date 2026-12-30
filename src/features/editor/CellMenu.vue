<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import type { Grid } from './table'
const props = defineProps<{
  grid: Grid
  row: number
  col: number
  x: number
  y: number
  direct: boolean
}>()
const emit = defineEmits<{ close: []; apply: [value: Grid]; source: [] }>()
const grid = props.grid
const input = ref<HTMLInputElement>()
const editing = ref(props.direct)
watch(input, (el) => el?.select(), { flush: 'post' })
function dismiss() {
  emit('close')
}
onMounted(() => {
  input.value?.select()
  window.addEventListener('resize', dismiss)
})
onUnmounted(() => window.removeEventListener('resize', dismiss))
function change(action: string) {
  const { row, col } = props
  if (action === 'row')
    grid.rows.splice(
      row + 1,
      0,
      grid.align.map(() => ''),
    )
  if (action === 'col') {
    grid.align.splice(col + 1, 0, '---')
    grid.rows.forEach((r) => r.splice(col + 1, 0, ''))
  }
  if (action === 'removeRow' && row) grid.rows.splice(row, 1)
  if (action === 'removeCol' && grid.align.length > 1) {
    grid.align.splice(col, 1)
    grid.rows.forEach((r) => r.splice(col, 1))
  }
  emit('apply', grid)
}
</script>
<template>
  <Teleport to="body">
    <div
      class="cell-mask"
      @mousedown.self="dismiss"
      @contextmenu.prevent
      @keydown.esc.stop="dismiss"
    >
      <div
        class="cell-actions"
        role="dialog"
        aria-label="表格操作"
        :style="{
          left: 'clamp(8px,' + x + 'px,100vw - 262px)',
          top: 'clamp(8px,' + y + 'px,100vh - 232px)',
        }"
      >
        <form v-if="editing" @submit.prevent="change('edit')">
          <input ref="input" v-model="grid.rows[row][col]" aria-label="单元格内容" autofocus />
          <div class="flex justify-end">
            <button type="button" @click="dismiss">取消</button
            ><button type="submit">保存单元格</button>
          </div>
        </form>
        <template v-else>
          <button autofocus @click="editing = true">编辑单元格</button>
          <button :disabled="grid.rows.length >= 101" @click="change('row')">下方插入行</button>
          <button :disabled="grid.align.length >= 20" @click="change('col')">右侧插入列</button>
          <button :disabled="row === 0" @click="change('removeRow')">删除当前行</button>
          <button :disabled="grid.align.length === 1" @click="change('removeCol')">
            删除当前列
          </button>
          <button @click="emit('source')">定位到源码</button>
        </template>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.cell-mask {
  position: fixed;
  inset: 0;
  z-index: 90;
}
.cell-actions {
  position: fixed;
  padding: 6px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: var(--shadow);
}
button {
  justify-content: start;
  padding: 6px 10px;
  min-width: 132px;
  border-radius: 6px;
  font-size: 13px;
}
form button {
  min-width: auto;
}
input {
  padding: 7px;
  width: 228px;
  border: 1px solid var(--line);
  border-radius: 6px;
  outline-color: var(--brand);
}
</style>
