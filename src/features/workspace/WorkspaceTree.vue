<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import {
  ChevronDown,
  Folder,
  FileText,
  FolderPlus,
  FilePlus2,
  Search,
  X,
  Ellipsis,
  FolderOpen,
  Trash2,
  Undo2,
  RefreshCw,
  FilePenLine,
  History,
} from '@lucide/vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
} from 'reka-ui'
import { useWorkspace } from '@/stores/workspace'
import { leaf, type Library } from './library'
const props = defineProps<{ library: Library }>()
const emit = defineEmits<{ history: [] }>()
const lib = props.library
const ws = useWorkspace()
const collapsed = ref(false)
const input = ref<HTMLInputElement>()
const trash = computed(() => lib.tree?.trash ?? [])
const current = (path: string) => lib.filesByPath.get(path.toLowerCase())
function search() {
  lib.searching = !lib.searching
  if (!lib.searching) lib.term = ''
}
watch(
  () => lib.searching,
  async (value) => {
    if (value) {
      await nextTick()
      input.value?.focus()
    }
  },
  { immediate: true },
)
watch(
  () => lib.tree?.root.id,
  () => (collapsed.value = false),
)
async function viewHistory(path: string) {
  await lib.openFile(path)
  if (current(path)?.id === ws.active) emit('history')
}
</script>
<template>
  <div v-if="lib.tree" class="library">
    <div class="tree-root">
      <button
        :title="lib.tree.root.path"
        :aria-expanded="!collapsed"
        class="tree-label"
        @click="collapsed = !collapsed"
      >
        <ChevronDown :class="{ folded: collapsed }" /><span>{{ lib.tree.root.name }}</span>
      </button>
      <button title="在根目录新建文档" class="icon" @click="lib.operate('create')">
        <FilePlus2 />
      </button>
      <button
        title="搜索工作区  Ctrl+Shift+F"
        class="icon"
        :aria-pressed="lib.searching"
        @click="search"
      >
        <Search />
      </button>
      <DropdownMenuRoot>
        <DropdownMenuTrigger class="icon" title="工作区操作"><Ellipsis /></DropdownMenuTrigger>
        <DropdownMenuPortal
          ><DropdownMenuContent class="pop" align="start" :side-offset="5">
            <DropdownMenuItem @select="lib.operate('folder')"
              ><FolderPlus />新建文件夹</DropdownMenuItem
            >
            <DropdownMenuItem @select="lib.refresh(true)"><RefreshCw />刷新目录</DropdownMenuItem>
            <DropdownMenuItem @select="lib.showTrash = true"
              ><Trash2 />回收站<kbd>{{ trash.length }}</kbd></DropdownMenuItem
            >
            <DropdownMenuItem @select="lib.openFolder"><FolderOpen />切换文件夹</DropdownMenuItem>
            <DropdownMenuItem @select="lib.closeFolder"><X />关闭文件夹</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenuPortal
        >
      </DropdownMenuRoot>
    </div>
    <div v-if="lib.offline" class="tree-hint">工作区暂时不可用</div>
    <template v-if="lib.searching">
      <div class="library-search">
        <Search /><input
          ref="input"
          v-model="lib.term"
          placeholder="搜索文件名和正文"
          aria-label="搜索文件名和正文"
          maxlength="128"
          @keydown.esc.stop="search"
        />
        <button class="icon" title="退出搜索" @click="search"><X /></button>
      </div>
      <div class="tree-hint">
        {{
          lib.pending
            ? '搜索中…'
            : lib.matches
              ? lib.matches.limited
                ? '前 100 个文件'
                : lib.matches.hits.length + ' 个匹配文件'
              : '搜索已保存的文档'
        }}
      </div>
      <button
        v-for="hit in lib.matches?.hits"
        :key="hit.path"
        class="hit"
        :title="hit.path"
        @click="lib.openFile(hit.path, hit.line)"
      >
        <b>{{ hit.path }}</b><span>第 {{ hit.line }} 行 · {{ hit.excerpt }}</span>
      </button>
      <p v-if="lib.matches?.skipped" class="tree-hint">
        {{ lib.matches.skipped }} 项不可读或超过限制
      </p>
    </template>
    <template v-else-if="!collapsed">
      <div v-if="!lib.rows.length" class="tree-hint">文件夹里还没有文档</div>
      <div
        v-for="e of lib.rows"
        :key="e.path"
        class="tree-row"
        :class="{ chosen: !e.folder && current(e.path)?.id === ws.active }"
        :style="{ paddingLeft: Math.min(5, e.path.split('/').length - 1) * 13 + 5 + 'px' }"
      >
        <button
          class="tree-label"
          :class="{ doc: !e.folder }"
          :title="e.path"
          :aria-expanded="e.folder ? lib.expanded.includes(e.path) : undefined"
          @click="e.folder ? lib.toggle(e.path) : lib.openFile(e.path)"
          @keydown.f2.prevent="!e.folder && lib.operate('move', e.path)"
        >
          <template v-if="e.folder"
            ><ChevronDown :class="{ folded: !lib.expanded.includes(e.path) }" /><Folder
          /></template>
          <FileText v-else />
          <span>{{ leaf(e.path) }}</span>
          <i v-if="current(e.path)?.dirty || current(e.path)?.external" class="mark" />
        </button>
        <DropdownMenuRoot>
          <DropdownMenuTrigger class="icon more" :title="'操作 ' + e.path"
            ><Ellipsis
          /></DropdownMenuTrigger>
          <DropdownMenuPortal
            ><DropdownMenuContent class="pop" align="start" :side-offset="4">
              <template v-if="e.folder">
                <DropdownMenuItem @select="lib.operate('create', e.path)"
                  ><FilePlus2 />新建文档</DropdownMenuItem
                >
                <DropdownMenuItem @select="lib.operate('folder', e.path)"
                  ><FolderPlus />新建子文件夹</DropdownMenuItem
                >
              </template>
              <template v-else>
                <DropdownMenuItem @select="lib.operate('move', e.path)"
                  ><FilePenLine />重命名或移动<kbd>F2</kbd></DropdownMenuItem
                >
                <DropdownMenuItem @select="viewHistory(e.path)"
                  ><History />历史版本</DropdownMenuItem
                >
                <DropdownMenuItem @select="lib.operate('trash', e.path)"
                  ><Trash2 />移入回收站</DropdownMenuItem
                >
              </template>
            </DropdownMenuContent></DropdownMenuPortal
          >
        </DropdownMenuRoot>
      </div>
      <button v-if="trash.length" class="tree-row bin" @click="lib.showTrash = true">
        <Undo2 />回收站 · {{ trash.length }}
      </button>
    </template>
  </div>
</template>
