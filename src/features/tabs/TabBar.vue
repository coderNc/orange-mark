<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import {
  ContextMenuRoot,
  ContextMenuTrigger,
  ContextMenuPortal,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from 'reka-ui'
import {
  Pin,
  PinOff,
  RotateCw,
  PanelLeft,
  PanelRight,
  PanelTop,
  PanelBottom,
  ExternalLink,
} from '@lucide/vue'
import { closing, directions, targets, type Direction } from './actions'
const icons = { left: PanelLeft, right: PanelRight, up: PanelTop, down: PanelBottom }
defineProps<{ desktop: boolean }>()
import { ChevronDown, FileText, Plus, Settings, X, Check } from '@lucide/vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
} from 'reka-ui'
import { settingsId, useWorkspace } from '@/stores/workspace'
const ws = useWorkspace()
const emit = defineEmits<{
  command: [id: string]
  close: [id: string]
  reload: [id: string]
  detach: [id: string]
  split: [id: string, side: Direction]
  batch: [ids: string[]]
}>()
function canReload(id: string) {
  const n = ws.notes.find((item) => item.id === id)
  return n?.file && !n.saving
}
const strip = ref<HTMLElement>()
let dragging = ''
function scroll(e: WheelEvent) {
  if (strip.value && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    strip.value.scrollLeft += e.deltaY
    e.preventDefault()
  }
}
watch(
  () => [ws.active, ws.tabs.join(',')],
  () =>
    nextTick(() =>
      strip.value
        ?.querySelector('.active')
        ?.scrollIntoView({ inline: 'nearest', block: 'nearest' }),
    ),
  { immediate: true },
)
function keyboard(e: KeyboardEvent, id: string) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Delete'].includes(e.key)) return
  e.preventDefault()
  if (e.key === 'Delete') emit('close', id)
  else if (e.key === 'Home' || e.key === 'End') ws.show(ws.tabs.at(e.key === 'Home' ? 0 : -1)!)
  else ws.cycle(e.key === 'ArrowLeft' ? -1 : 1)
  nextTick(() => strip.value?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus())
}
</script>
<template>
  <div class="tabbar">
    <div class="tabstrip" ref="strip" role="tablist" aria-label="已打开文档" @wheel="scroll">
      <ContextMenuRoot v-for="id in ws.tabs" :key="id">
        <ContextMenuTrigger as-child>
          <div
            class="tab"
            :class="{ active: id === ws.active }"
            draggable="true"
            @dragstart="dragging = id"
            @dragover.prevent
            @drop.prevent="ws.move(dragging, id)"
            @dragend="dragging = ''"
            @mousedown.middle.prevent
            @auxclick.middle.prevent="emit('close', id)"
          >
            <button
              role="tab"
              :tabindex="id === ws.active ? 0 : -1"
              :aria-selected="id === ws.active"
              :title="ws.notes.find((n) => n.id === id)?.file?.path ?? ws.title(id)"
              @click="ws.show(id)"
              @keydown="keyboard($event, id)"
            >
              <Pin v-if="ws.pinned.has(id)" class="brand-icon" aria-label="已固定" /><Settings
                v-else-if="id === settingsId"
              /><FileText v-else /><span>{{ ws.title(id) }}</span>
            </button>
            <button
              class="icon tab-close"
              :class="{ dirty: ws.notes.find((n) => n.id === id)?.dirty }"
              :title="'关闭 ' + ws.title(id)"
              @click="emit('close', id)"
            >
              <X />
            </button>
          </div>
        </ContextMenuTrigger>
        <ContextMenuPortal>
          <ContextMenuContent class="pop tab-menu" :collision-padding="8" aria-label="标签页操作">
            <ContextMenuItem :disabled="!desktop || !canReload(id)" @select="emit('reload', id)"
              ><RotateCw />从磁盘重新加载</ContextMenuItem
            >
            <ContextMenuItem @select="ws.pin(id)"
              ><PinOff v-if="ws.pinned.has(id)" /><Pin v-else />{{
                ws.pinned.has(id) ? '取消固定标签页' : '固定标签页'
              }}</ContextMenuItem
            >
            <ContextMenuSeparator />
            <ContextMenuItem @select="emit('close', id)">关闭<kbd>Ctrl+W</kbd></ContextMenuItem>
            <ContextMenuItem
              v-for="(label, group) in closing"
              :key="group"
              :disabled="!targets(ws.tabs, ws.pinned, id, group).length"
              @select="emit('batch', targets(ws.tabs, ws.pinned, id, group))"
              >{{ label }}</ContextMenuItem
            >
            <ContextMenuSeparator />
            <ContextMenuItem
              v-for="(label, side) in directions"
              :key="side"
              :disabled="id === settingsId"
              @select="emit('split', id, side)"
              ><component :is="icons[side]" />{{ label }}</ContextMenuItem
            >
            <ContextMenuSeparator />
            <ContextMenuItem :disabled="!desktop || id === settingsId" @select="emit('detach', id)"
              ><ExternalLink />移动到新窗口</ContextMenuItem
            >
          </ContextMenuContent>
        </ContextMenuPortal>
      </ContextMenuRoot>
    </div>
    <button class="icon" title="新建标签页" @click="emit('command', 'file.new')"><Plus /></button>
    <DropdownMenuRoot>
      <DropdownMenuTrigger class="icon ml-auto" title="所有标签页" :disabled="!ws.tabs.length"
        ><ChevronDown
      /></DropdownMenuTrigger>
      <DropdownMenuPortal
        ><DropdownMenuContent align="end" class="pop">
          <DropdownMenuItem v-for="id in ws.tabs" :key="id" @select="ws.show(id)"
            >{{ ws.title(id) }}<Check v-if="id === ws.active"
          /></DropdownMenuItem> </DropdownMenuContent
      ></DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>
