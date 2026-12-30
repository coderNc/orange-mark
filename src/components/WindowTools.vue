<script setup lang="ts">
import { Minus, Square, X } from '@lucide/vue'
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window'
import { onMounted, onUnmounted, ref } from 'vue'
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
import { Button } from '@/components/ui/button'
import { useWorkspace } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
const props = defineProps<{
  saving: boolean
  flushDrafts: (discard?: boolean) => Promise<boolean>
  remember: () => Promise<void>
}>()
const settings = useSettings()
const win = getCurrentWindow(),
  ws = useWorkspace()
let stop: (() => void) | undefined
const confirmExit = ref(false)
const closing = ref(false)
const failed = ref(false)
async function exit(discard = false) {
  if (closing.value || props.saving) return
  closing.value = true
  failed.value = false
  try {
    if (settings.prefs.recover) {
      if (!(await props.flushDrafts(discard))) throw new Error()
    }
    await props.remember()
    await win.destroy()
  } catch {
    failed.value = true
    confirmExit.value = true
  } finally {
    closing.value = false
  }
}
onMounted(async () => {
  stop = await win.onCloseRequested((e) => {
    if (ws.dirty || props.saving) {
      e.preventDefault()
      confirmExit.value = true
    } else {
      e.preventDefault()
      void exit()
    }
  })
  const { availWidth: w, availHeight: h } = window.screen
  if (w < 1440 || h < 900) {
    await win.setSize(new LogicalSize(Math.min(1440, w), Math.min(900, h)))
    await win.center()
  }
})
onUnmounted(() => stop?.())
</script>
<template>
  <div class="windows">
    <button title="最小化" @click="win.minimize()"><Minus /></button>
    <button title="最大化或还原" @click="win.toggleMaximize()"><Square /></button>
    <button title="关闭窗口" @click="win.close()"><X /></button>
  </div>
  <DialogRoot v-model:open="confirmExit">
    <DialogPortal>
      <DialogOverlay class="overlay" />
      <DialogContent class="palette">
        <DialogTitle class="text-lg font-semibold">退出 OrangeMark？</DialogTitle>
        <DialogDescription class="my-4">{{
          saving
            ? '正在保存，请稍候。'
            : settings.prefs.recover
              ? '仍有未保存的修改。保留草稿后，下次启动会以独立副本打开。'
              : '恢复草稿已关闭。若直接退出，未保存的修改将会丢失。'
        }}</DialogDescription>
        <p v-if="failed" role="alert" class="mb-4">草稿处理失败，请返回编辑器手动保存。</p>
        <div class="flex justify-end gap-3">
          <DialogClose as-child><Button variant="outline">继续编辑</Button></DialogClose>
          <Button variant="ghost" :disabled="saving || closing" @click="exit(true)"
            >放弃修改并退出</Button
          >
          <Button v-if="settings.prefs.recover" :disabled="saving || closing" @click="exit()"
            >保留草稿并退出</Button
          >
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
