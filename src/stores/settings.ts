import { defineStore } from 'pinia'
import { useStorage } from '@vueuse/core'
import type { Provider } from '../features/ai/providers'

export const modes = ['source', 'split', 'live'] as const
export const fonts = {
  sans: '"Segoe UI", "Microsoft YaHei", sans-serif',
  serif: '"Songti SC", "SimSun", Georgia, serif',
  kai: '"KaiTi", "STKaiti", serif',
  mono: 'Consolas, "Microsoft YaHei", monospace',
}
export type Mode = (typeof modes)[number]
export const defaults = {
  theme: 'system' as 'system' | 'light' | 'dark',
  accent: 'orange',
  size: 16,
  typeface: 'sans' as keyof typeof fonts,
  toolbar: true,
  warm: false,
  lineHeight: 1.8,
  wrap: true,
  lineNumbers: true,
  sync: true,
  autoSave: false,
  resume: true,
  history: true,
  recover: true,
  localImages: true,
  imageFolder: 'note',
  uploadEndpoint: '',
  aiAddress: '',
  aiModel: '',
  providers: [] as Provider[],
  profiles: [] as { address: string; model: string }[],
  chatHistory: false,
  width: 860,
  mode: 'split' as Mode,
  left: true,
  outline: true,
  right: true,
  leftPx: 240,
  rightPx: 340,
  ratio: 50,
}
export const useSettings = defineStore('settings', () => {
  const prefs = useStorage('orangemark.preferences.v1', { ...defaults }, undefined, {
    mergeDefaults: true,
  })
  function reset() {
    prefs.value = { ...defaults, profiles: [], providers: [] }
  }
  function switchModel(index: number) {
    const profile = prefs.value.profiles[index]
    if (!profile) return
    prefs.value.aiAddress = profile.address
    prefs.value.aiModel = profile.model
  }
  const profileIndex = () =>
    prefs.value.profiles.findIndex(
      (p) => p.address === prefs.value.aiAddress && p.model === prefs.value.aiModel,
    )
  function pinModel() {
    const { aiAddress: address, aiModel: model } = prefs.value
    if (!address || !model || profileIndex() !== -1) return
    prefs.value.profiles = [...prefs.value.profiles, { address, model }]
  }
  return { prefs, reset, profileIndex, switchModel, pinModel }
})
