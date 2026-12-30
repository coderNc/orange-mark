<script setup lang="ts">
import { ref, computed } from 'vue'
import AISettings from '../ai/AISettings.vue'
import { openAISettings } from '../ai/chat'
import { Sparkles } from '@lucide/vue'
import { Images } from '@lucide/vue'
import { Palette, TextCursorInput, Columns2, Keyboard, Search, Check, RotateCcw } from '@lucide/vue'
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { Button } from '@/components/ui/button'
import { useSettings, modes } from '@/stores/settings'
import type { Command } from '@/services/commands'
const props = defineProps<{ commands: Command[]; desktop: boolean }>()
const s = useSettings()
const groups = [
  { name: '外观', icon: Palette, terms: '主题 颜色 橘色 橙色 深色 浅色 系统' },
  {
    name: '编辑器',
    icon: TextCursorInput,
    terms: '编辑 模式 字号 字体 行高 换行 行号 宽度 格式 工具栏 暖色 纸张',
  },
  {
    name: '工作区',
    icon: Columns2,
    terms: '同步 滚动 侧栏 大纲 AI 文件 自动保存 恢复 草稿 历史 版本 标签 启动 目录',
  },
  { name: '快捷键', icon: Keyboard, terms: '命令 键盘' },
  ...(props.desktop
    ? [
        { name: '图片与附件', icon: Images, terms: '图片 保存 预览 粘贴 目录 本地 图床 资源 路径' },
        {
          name: 'AI 助手',
          icon: Sparkles,
          terms:
            'AI 模型 服务 接口 OpenAI API Key 密钥 对话 历史 DeepSeek 自定义平台 供应商 提供商 检测',
        },
      ]
    : []),
]
const selected = ref(props.desktop && openAISettings.value ? 5 : 0),
  q = ref(''),
  confirm = ref(false)
openAISettings.value = false
const visible = computed(() =>
  groups.map((g, i) =>
    q.value.trim() ? (g.name + g.terms).includes(q.value.trim()) : selected.value === i,
  ),
)
const toggles = [
  ['lineNumbers', '显示行号'],
  ['wrap', '自动换行'],
  ['sync', '分栏同步滚动'],
  ['left', '显示左侧栏'],
  ['outline', '显示文档大纲'],
  ['right', '显示 AI 助手'],
] as const
</script>
<template>
  <div class="settings-page">
    <nav>
      <strong>设置</strong>
      <button
        v-for="(g, i) in groups"
        :key="i"
        :class="{ chosen: !q && selected === i }"
        @click="
          selected = i;
          q = ''
        "
      >
        <component :is="g.icon" />{{ g.name }}
      </button>
    </nav>
    <section>
      <div class="search-row">
        <Search /><input v-model="q" placeholder="搜索设置" aria-label="搜索设置" />
      </div>
      <p v-if="!visible.includes(true)">未找到匹配的设置</p>
      <template v-for="(g, i) in groups" :key="i">
        <template v-if="visible[i]">
          <h2>{{ i === 5 ? '模型平台' : g.name }}</h2>
          <template v-if="i === 0">
            <label
              >主题模式<select v-model="s.prefs.theme">
                <option value="system">跟随系统</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select></label
            >
            <div class="row">
              主题色
              <div class="flex gap-2">
                <button
                  v-for="[key, name, color] of [
                    ['orange', '活力橘', '#fa7118'],
                    ['blue', '海蓝', '#326fea'],
                    ['green', '松绿', '#148268'],
                  ]"
                  :key="key"
                  :style="{ background: color }"
                  class="swatch"
                  :title="name"
                  :aria-pressed="s.prefs.accent === key"
                  @click="s.prefs.accent = key"
                >
                  <Check v-if="s.prefs.accent === key" />
                </button>
              </div>
            </div>
          </template>
          <template v-if="i === 1">
            <label
              >正文字体<select v-model="s.prefs.typeface">
                <option value="sans">系统黑体</option>
                <option value="serif">宋体</option>
                <option value="kai">楷体</option>
                <option value="mono">等宽字体</option>
              </select></label
            >
            <div class="row">
              浅色模式使用暖色纸张<SwitchRoot
                v-model="s.prefs.warm"
                aria-label="暖色纸张"
                class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <div class="row">
              选区浮动工具栏<SwitchRoot
                v-model="s.prefs.toolbar"
                aria-label="选区浮动工具栏"
                class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <label
              >默认编辑模式<select v-model="s.prefs.mode">
                <option v-for="m in modes" :key="m" :value="m">{{ $t(m) }}</option>
              </select></label
            >
            <label
              >编辑字号 <span>{{ s.prefs.size }} px</span
              ><input v-model.number="s.prefs.size" type="range" min="12" max="24"
            /></label>
            <label
              >行高 <span>{{ s.prefs.lineHeight }}</span
              ><input
                v-model.number="s.prefs.lineHeight"
                type="range"
                min="1.3"
                max="2.2"
                step="0.1"
            /></label>
            <label
              >单栏最大宽度 <span>{{ s.prefs.width }} px</span
              ><input v-model.number="s.prefs.width" type="range" min="600" max="1240" step="20"
            /></label>
          </template>
          <template v-if="i === 1 || i === 2"
            ><div
              v-for="[key, title] in i === 1 ? toggles.slice(0, 2) : toggles.slice(2)"
              :key="key"
              class="row"
            >
              {{ title
              }}<SwitchRoot v-model="s.prefs[key]" :aria-label="title" class="switch"
                ><SwitchThumb
              /></SwitchRoot></div
          ></template>
          <template v-if="i === 2">
            <div v-if="desktop" class="row">
              <div>
                启动时恢复工作区<small class="pref-help"
                  >记住文件夹、已保存的标签、模式、光标和最近文件。关闭后清除会话和最近文件记录。</small
                >
              </div>
              <SwitchRoot v-model="s.prefs.resume" aria-label="启动时恢复工作区" class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <div v-if="desktop" class="row">
              <div>
                保存历史版本<small class="pref-help"
                  >写入前在本机保留旧正文，最长 30 天，每份文档最多 50
                  版。可在历史版本中清空。</small
                >
              </div>
              <SwitchRoot v-model="s.prefs.history" aria-label="保存历史版本" class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <div v-if="desktop" class="row">
              <div>
                自动保存<small class="pref-help"
                  >停止输入 1.5 秒、切换标签或窗口失焦时写回已打开的文件。</small
                >
              </div>
              <SwitchRoot v-model="s.prefs.autoSave" aria-label="自动保存" class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <div class="row">
              <div>
                恢复未保存的草稿<small class="pref-help"
                  >在本机保留未保存的正文，下次启动时单独打开。关闭后会清除草稿缓存。</small
                >
              </div>
              <SwitchRoot v-model="s.prefs.recover" aria-label="恢复未保存的草稿" class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
          </template>
          <template v-if="i === 4">
            <div class="row">
              <div>
                显示本地图片<small class="pref-help"
                  >仅在文档所在目录及其子目录中读取图片。远程图片保持为文字。</small
                >
              </div>
              <SwitchRoot v-model="s.prefs.localImages" aria-label="显示本地图片" class="switch"
                ><SwitchThumb
              /></SwitchRoot>
            </div>
            <label
              >图片保存目录
              <select v-model="s.prefs.imageFolder">
                <option value="note">每篇文档单独存放</option>
                <option value="shared">同目录文档共享</option>
              </select>
            </label>
            <div class="row">
              <div>
                路径示例<small class="pref-help">{{
                  s.prefs.imageFolder === 'shared'
                    ? './assets/时间戳.png'
                    : './assets/文档名/时间戳.png'
                }}</small>
              </div>
            </div>
            <div class="row">
              <div>
                粘贴或插入图片<small class="pref-help"
                  >使用 Ctrl+V 或 Alt+I，单张最大 10
                  MB。仅新图片使用此设置，原有附件留在原处。</small
                >
              </div>
            </div>
            <div class="row">
              <label class="w-full"
                >图床上传接口
                <input
                  v-model.trim="s.prefs.uploadEndpoint"
                  type="url"
                  placeholder="https://example.com/upload"
                  class="block my-2 rounded-md border px-3 py-2 w-full"
                />
                <small class="pref-help"
                  >仅填写 HTTPS 地址，请勿填入密钥。通过 Ctrl+Alt+I
                  选择附件后确认上传。接口需允许跨域，接收 multipart 文件字段 file，返回 url 或
                  data.url。粘贴图片仍保存在本机。</small
                ></label
              >
            </div>
          </template>
          <AISettings v-if="i === 5" />
          <template v-if="i === 3"
            ><div v-for="c of commands.filter((c) => c.keys)" :key="c.id" class="row">
              {{ c.label }}<kbd>{{ c.keys }}</kbd>
            </div></template
          >
        </template></template
      >
      <div class="settings-bottom">
        <small>更改自动保存在本机</small>
        <Button
          variant="outline"
          size="sm"
          @click="confirm ? (s.reset(), (confirm = false)) : (confirm = true)"
          @blur="confirm = false"
          ><RotateCcw />{{ confirm ? '确认恢复默认' : '恢复默认' }}</Button
        >
      </div>
    </section>
  </div>
</template>
