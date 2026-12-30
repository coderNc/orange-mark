import vue from 'eslint-plugin-vue'
import parser from '@typescript-eslint/parser'
export default [...vue.configs['flat/essential'],{files:['**/*.vue'],languageOptions:{parserOptions:{parser}},rules:{'vue/multi-word-component-names':'off'}}]
