<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { probeModel } from './probe'
import { invoke } from '@tauri-apps/api/core'
import {
  Bot,
  Plus,
  SlidersHorizontal,
  Trash2,
  Eye,
  EyeOff,
  RefreshCw,
  Check,
  Server,
  Waves,
  Star,
} from '@lucide/vue'
import { useSettings } from '@/stores/settings'
import { eraseHistory } from './chat'
import { chatAddress, baseAddress, migrateProviders } from './providers'

const s = useSettings()
const providers = computed(() => {
  const p = s.prefs
  if (!p.providers.length)
    return migrateProviders([...p.profiles, { address: p.aiAddress, model: p.aiModel }])
  return p.providers
})
watch(
  providers,
  (list) => {
    if (!s.prefs.providers.length) s.prefs.providers = list
  },
  { immediate: true },
)
const selected = ref(providers.value.find((p) => p.address === s.prefs.aiAddress)?.id || 'deepseek')
const platform = computed(
  () => providers.value.find((p) => p.id === selected.value) || providers.value[0]!,
)
const preset = computed(() => platform.value.id === 'deepseek')
const url = ref(''),
  secret = ref(''),
  stored = ref(false),
  reveal = ref(false),
  busy = ref(false),
  checking = ref(false)
const models = ref(false),
  filter = ref(''),
  manual = ref(''),
  message = ref(''),
  error = ref(false),
  confirmDelete = ref(false)
const address = computed(() =>
  url.value === baseAddress(platform.value.address)
    ? platform.value.address
    : chatAddress(url.value),
)
const duplicate = computed(
  () =>
    !!address.value &&
    providers.value.some((p) => p !== platform.value && p.address === address.value),
)
const valid = computed(() => !!address.value && !duplicate.value)
const testing = ref('')
let probe: ReturnType<typeof probeModel> | undefined
onBeforeUnmount(() => probe?.cancel())
const locked = computed(() => checking.value || busy.value || !!testing.value)
async function testModel(model: string) {
  if (locked.value) return
  testing.value = model
  report('正在测试 ' + model + ' …')
  probe = probeModel(platform.value.address, model)
  try {
    const elapsed = await probe.result
    report(model + ' 流式连接正常 · ' + elapsed + ' ms')
  } catch (e) {
    report(model + ' · ' + (e instanceof Error ? e.message : '连接测试失败'), true)
  } finally {
    testing.value = ''
    probe = undefined
  }
}
const matches = computed(() =>
  platform.value.models.filter((id) =>
    id.toLowerCase().includes(filter.value.trim().toLowerCase()),
  ),
)
let generation = 0
watch(
  platform,
  (p) => {
    url.value = baseAddress(p.address)
    models.value = reveal.value = confirmDelete.value = false
    filter.value = manual.value = message.value = secret.value = ''
  },
  { immediate: true, flush: 'sync' },
)
watch(
  [platform, address],
  async () => {
    const n = ++generation
    message.value = secret.value = ''
    stored.value = checking.value = reveal.value = false
    if (!valid.value) return
    checking.value = true
    try {
      const exists = await invoke<boolean>('ai_has_key', { address: address.value })
      if (n === generation) stored.value = exists
    } catch (e) {
      if (n === generation) report(String(e), true)
    } finally {
      if (n === generation) checking.value = false
    }
  },
  { immediate: true, flush: 'sync' },
)
function report(text: string, failed = false) {
  message.value = text
  error.value = failed
}
function add() {
  const id = crypto.randomUUID()
  s.prefs.providers.push({ id, name: '自定义平台', address: '', models: [] })
  selected.value = id
}
function forget(endpoint: string) {
  s.prefs.profiles = s.prefs.profiles.filter((p) => p.address !== endpoint)
  if (s.prefs.aiAddress === endpoint) s.prefs.aiAddress = s.prefs.aiModel = ''
}
function commit() {
  const p = platform.value
  if (!valid.value || address.value === p.address) return
  if (p.address) forget(p.address)
  p.models = []
  p.address = address.value
}
async function run(action: 'detect' | 'save' | 'clear' | 'remove') {
  if (locked.value || (!valid.value && action !== 'remove')) return
  const p = platform.value
  const endpoint = address.value
  const key = secret.value.trim() || null
  busy.value = true
  message.value = ''
  try {
    if (action === 'remove') {
      if (p.address) {
        await invoke('ai_key', { address: p.address, key: null })
        forget(p.address)
      }
      selected.value = 'deepseek'
      s.prefs.providers = s.prefs.providers.filter((item) => item.id !== p.id)
      return
    }
    if (action === 'detect') {
      const ids = await invoke<string[]>('ai_models', { address: endpoint, key })
      if (platform.value !== p) return
      commit()
      p.models = ids
      stored.value ||= !!key
      filter.value = ''
      models.value = true
      report(ids.length ? '已检测到 ' + ids.length + ' 个模型' : '该平台未返回模型，可手动添加。')
    } else {
      await invoke('ai_key', { address: endpoint, key: action === 'clear' ? null : key })
      if (platform.value !== p) return
      commit()
      stored.value = action === 'save'
      report(stored.value ? '已存入 Windows 凭据管理器' : '密钥已删除')
    }
    secret.value = ''
    reveal.value = false
  } catch (e) {
    report(String(e), true)
  } finally {
    busy.value = false
  }
}
function choose(id: string) {
  if (!id || !valid.value || secret.value.trim()) return
  commit()
  if (!platform.value.models.includes(id)) platform.value.models.push(id)
  s.prefs.aiAddress = platform.value.address
  s.prefs.aiModel = id
  s.pinModel()
  manual.value = filter.value = ''
  report('AI 侧栏已选用 ' + id)
}
function current(id: string) {
  return s.prefs.aiAddress === platform.value.address && s.prefs.aiModel === id
}
function pinned(id: string) {
  return s.prefs.profiles.findIndex((p) => p.address === platform.value.address && p.model === id)
}
function togglePin(id: string) {
  const i = pinned(id)
  if (i < 0) s.prefs.profiles.push({ address: platform.value.address, model: id })
  else s.prefs.profiles.splice(i, 1)
}
</script>
<template>
  <div class="ai-settings">
    <p>管理模型提供商，选择 AI 助手使用的对话模型。</p>
    <div class="workbench">
      <div class="box platforms">
        <b>模型提供商</b>
        <div class="platform-list">
          <button
            v-for="p in providers"
            :key="p.id"
            :disabled="busy || !!testing"
            :aria-pressed="platform.id === p.id"
            @click="selected = p.id"
          >
            <Waves v-if="p.id === 'deepseek'" class="blue" /><Server v-else /><span
              class="truncate"
              >{{ p.name || '自定义平台' }}</span
            >
          </button>
        </div>
        <button class="add" :disabled="busy || !!testing" @click="add">
          <Plus />添加自定义平台
        </button>
      </div>
      <div class="detail" :key="platform.id">
        <div class="box">
          <div class="line">
            <Waves v-if="preset" class="blue" /><Server v-else />
            <b v-if="preset">DeepSeek</b>
            <input
              v-else
              v-model="platform.name"
              aria-label="平台名称"
              maxlength="50"
              placeholder="自定义平台"
            />
            <span class="chip">{{
              platform.address && platform.address === s.prefs.aiAddress && s.prefs.aiModel
                ? '使用中'
                : platform.models.length
                  ? '已配置'
                  : '待配置'
            }}</span>
            <button
              v-if="!preset"
              title="删除平台"
              aria-label="删除平台"
              :disabled="busy || !!testing"
              @click="confirmDelete = !confirmDelete"
            >
              <Trash2 />
            </button>
          </div>
          <p class="truncate">
            {{ baseAddress(platform.address) || '尚未配置服务地址' }} ·
            {{ platform.models.length }} 个模型
          </p>
          <div v-if="confirmDelete" class="line">
            同时删除密钥和收藏？<button :disabled="locked" @click="run('remove')">确认删除</button
            ><button @click="confirmDelete = false">取消</button>
          </div>
        </div>
        <div class="tabs">
          <button :aria-pressed="!models" :disabled="!!testing" @click="models = false">
            <SlidersHorizontal />连接设置
          </button>
          <button
            :aria-pressed="models"
            :disabled="!valid || busy || !!secret.trim() || address !== platform.address"
            @click="models = true"
          >
            <Bot />模型列表
          </button>
        </div>
        <div class="box">
          <template v-if="!models">
            <b>连接设置</b>
            <p>支持 OpenAI 兼容的 Chat Completions 接口。</p>
            <label for="api-url">API 地址</label>
            <input
              id="api-url"
              v-model="url"
              :readonly="
                preset || busy || !!platform.models.length || (!!platform.address && stored)
              "
              placeholder="https://api.example.com/v1"
              @blur="commit"
            />
            <p v-if="duplicate || (url && !address)" class="failure">
              {{
                duplicate
                  ? '该地址已有平台，请在左侧选择。'
                  : '请填写 HTTPS 地址，本机可用 HTTP。请移除查询参数和账户信息。'
              }}
            </p>
            <p v-else>
              {{
                preset
                  ? 'DeepSeek 官方接口'
                  : platform.models.length || stored
                    ? '如需更换地址，请添加自定义平台。'
                    : '包含版本路径，例如 /v1。检测时会自动追加 /models。'
              }}
            </p>
            <label for="api-secret">API Key</label>
            <div class="secret">
              <input
                id="api-secret"
                :type="reveal ? 'text' : 'password'"
                autocomplete="off"
                v-model="secret"
                :disabled="busy || !valid"
                :placeholder="stored ? '密钥已保存，输入新密钥可更新' : '输入平台提供的 API Key'"
              />
              <button :aria-label="reveal ? '隐藏密钥' : '显示密钥'" @click="reveal = !reveal">
                <EyeOff v-if="reveal" /><Eye v-else />
              </button>
            </div>
            <p>检测成功后，密钥会保存到 Windows 凭据管理器。</p>
            <div class="line actions">
              <button
                class="primary"
                :disabled="locked || !valid || (preset && !stored && !secret.trim())"
                @click="run('detect')"
              >
                <RefreshCw />{{ busy ? '处理中…' : '检测模型' }}
              </button>
              <button v-if="secret.trim()" :disabled="locked || !valid" @click="run('save')">
                保存密钥
              </button>
              <button v-if="stored" :disabled="locked" @click="run('clear')">删除密钥</button>
            </div>
          </template>
          <template v-else>
            <div class="line">
              <b>模型列表</b
              ><button :disabled="locked" @click="run('detect')">
                <RefreshCw />{{ busy ? '检测中…' : '重新检测' }}
              </button>
            </div>
            <p>选用后自动收藏。测试连接仅发送「请只回复 OK」，可能产生费用。</p>
            <input
              v-model="filter"
              :disabled="!!testing"
              aria-label="搜索模型"
              placeholder="搜索模型 ID"
            />
            <div v-if="testing" class="line">
              <p>{{ message }}</p>
              <button @click="probe?.cancel()">取消测试</button>
            </div>
            <div class="model-results">
              <div class="line" v-for="id in matches" :key="id">
                <button
                  :aria-label="pinned(id) >= 0 ? '取消收藏' : '收藏模型'"
                  @click="togglePin(id)"
                >
                  <Star :fill="pinned(id) >= 0 ? 'currentColor' : 'none'" />
                </button>
                <span>{{ id }}</span>
                <button :disabled="locked" @click="testModel(id)">
                  {{ testing === id ? '测试中…' : '测试连接' }}
                </button>
                <button :disabled="locked || current(id)" @click="choose(id)">
                  <Check v-if="current(id)" />{{ current(id) ? '使用中' : '选用' }}
                </button>
              </div>
              <p v-if="!matches.length">
                {{ filter ? '没有匹配的模型' : '请先检测模型，或在下方手动添加。' }}
              </p>
            </div>
            <div class="line">
              <input
                v-model.trim="manual"
                aria-label="模型 ID"
                placeholder="手动输入模型 ID"
              /><button :disabled="locked || !manual" @click="choose(manual)">添加并选用</button>
            </div>
          </template>
          <p v-if="!testing" role="status" :class="{ failure: error }">{{ message }}</p>
        </div>
        <details class="box">
          <summary>对话历史</summary>
          <label><input type="checkbox" v-model="s.prefs.chatHistory" /> 保存对话历史</label>
          <p>
            按文档路径在本机明文保留最近 20
            轮，可能包含正文。关闭后清除落盘记录，已打开的会话仍保留在内存中。
          </p>
          <button
            @click="
              eraseHistory();
              report('已清除本机对话历史')
            "
          >
            清除本机对话历史
          </button>
        </details>
      </div>
    </div>
  </div>
</template>
<style scoped src="./platforms.css"></style>
