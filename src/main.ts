import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import App from './App.vue'
import './styles/main.css'
const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: {
    'zh-CN': {
      source: '源码',
      split: '分栏预览',
      live: '所见即所得',
      settings: '设置',
      file: '本地文件',
      outline: '文档大纲',
      assistant: 'AI 助手',
    },
  },
})
createApp(App).use(createPinia()).use(i18n).mount('#app')
