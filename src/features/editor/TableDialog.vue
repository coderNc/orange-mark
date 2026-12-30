<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { writeTable, type Grid } from './table'
const props = defineProps<{ initial: Grid }>()
const emit = defineEmits<{ close: []; apply: [text: string] }>()
const modal = ref<HTMLDialogElement>()
const grid = ref(props.initial)
onMounted(() => modal.value?.showModal())
function column(index: number, remove = false) {
  grid.value.align.splice(index, remove ? 1 : 0, ...(remove ? [] : ['---']))
  for (const row of grid.value.rows) row.splice(index, remove ? 1 : 0, ...(remove ? [] : ['']))
}
</script>
<template>
  <dialog ref="modal" class="grid-modal" aria-label="编辑表格" @cancel.prevent="emit('close')">
    <header><strong>编辑表格</strong><span>首行为表头 · 支持 Markdown</span></header>
    <div class="grid-scroll">
      <table>
        <thead>
          <tr>
            <th v-for="(_, j) in grid.align" :key="j">
              <select v-model="grid.align[j]" aria-label="列对齐">
                <option
                  v-if="!['---', ':---', ':---:', '---:'].includes(grid.align[j])"
                  :value="grid.align[j]"
                >
                  原对齐
                </option>
                <option value="---">默认</option>
                <option value=":---">左对齐</option>
                <option value=":---:">居中</option>
                <option value="---:">右对齐</option>
              </select>
              <button :disabled="grid.align.length === 1" @click="column(j, true)">删列</button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in grid.rows" :key="i">
            <td v-for="(_, j) in row" :key="j">
              <input v-model="row[j]" :aria-label="i + 1 + ' 行 ' + (j + 1) + ' 列'" />
            </td>
            <td><button v-if="i" @click="grid.rows.splice(i, 1)">删行</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer>
      <button :disabled="grid.rows.length >= 101" @click="grid.rows.push(grid.align.map(() => ''))">
        ＋ 行
      </button>
      <button :disabled="grid.align.length >= 20" @click="column(grid.align.length)">＋ 列</button>
      <button class="ml-auto" @click="emit('close')">取消</button>
      <button class="apply" @click="emit('apply', writeTable(grid))">应用</button>
    </footer>
  </dialog>
</template>
<style scoped>
.grid-modal {
  margin: auto;
  max-width: 82vw;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 20px;
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--shadow);
}
.grid-modal::backdrop {
  background: #17120c55;
}
header,
footer {
  display: flex;
  gap: 10px;
  align-items: center;
}
span {
  font-size: 12px;
  color: var(--sub);
}
.grid-scroll {
  overflow: auto;
  max-height: 55vh;
  margin: 16px 0;
}
button,
select {
  white-space: nowrap;
  font-size: 13px;
  padding: 5px 10px;
  border-radius: 6px;
  color: var(--sub);
  cursor: pointer;
}
button:hover,
select:hover {
  background: var(--hover);
  color: var(--accent);
}
button:disabled {
  opacity: 0.35;
  cursor: default;
}
button.apply {
  background: var(--action);
  color: var(--on);
  padding-inline: 18px;
}
input {
  min-width: 146px;
  width: 12em;
  border: 1px solid var(--line);
  padding: 8px;
  outline-color: var(--brand);
}
tbody tr:first-child input {
  font-weight: 600;
  background: var(--side);
}
</style>
