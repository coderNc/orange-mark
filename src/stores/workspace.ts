import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { documents } from '@/features/editor/documents'
import type { Opened } from '@/services/files'
import { useSettings, type Mode } from './settings'
import type { FileBinding } from '@/services/files'

export const settingsId = ':settings'
export interface Note {
  id: string
  name: string
  mode: Mode
  dirty: boolean
  draft: string
  file?: FileBinding
  saving?: boolean
  saveError?: string
  recovered?: boolean
  external?: boolean
  sample?: boolean
  draftKey?: string
}
const samples = [
  [
    '海岸观察手记.md',
    [
      '# 海岸观察手记',
      '',
      '> 在潮水退去之前，记录这片海。',
      '',
      '![白色灯塔](./assets/coast.png)',
      '',
      '## 01  潮间带',
      '清晨六点，雾还没有散。',
      '礁石之间，藏着一座微型森林。',
      '',
      '## 02  观察清单',
      '- [x] 记录潮汐时间',
      '- [ ] 拍摄岩石纹理',
      '- [ ] 整理沿途录音',
      '',
      '## 03  沿岸漫步',
      '沿着白色灯塔向北走，风渐渐大了起来。',
      '岸边的石头被海水磨得光滑。',
      '',
      '## 04  归途',
      '回程时，口袋里还装着一小把细沙。',
      '',
      '> 海风把脚印留在了身后。',
      '',
      '## 05  现场记录',
      '六月十二日，晴转多云。',
      '',
      '### 拍摄位置',
      '沿海堤向东走，经过第二处石阶后停下。',
      '从这里可以看见灯塔的全貌。',
      '',
      '### 录音片段',
      '第一段是浪花拍过石滩的声音。',
      '第二段录下了海鸟起飞时的振翅声。',
      '',
      '## 06  下次出发',
      '- [ ] 检查录音设备',
      '- [ ] 带上素描本',
      '- [ ] 整理拍摄路线',
    ].join('\n'),
  ],
  [
    '潮汐记录.md',
    '# 潮汐记录\n\n## 六月十二日\n清晨六点，潮位很低。岸边留下了许多小水洼。\n\n## 下次观察\n- [ ] 带上水温计\n- [ ] 检查电池',
  ],
  [
    '灯塔资料.md',
    '# 灯塔资料\n\n![白色灯塔](./assets/coast.png)\n\n## 外观\n白色圆塔，黑色灯室，塔下有一座白房子。',
  ],
  [
    '沿途录音.md',
    '# 沿途录音\n\n## 清晨\n风声、海浪和远处的汽笛。\n\n## 傍晚\n渔船靠岸，海鸟在码头盘旋。',
  ],
  ['灵感随笔.md', '# 灵感随笔\n\n## 题目备选\n- 寻找消失的海岸线\n- 只有潮水知道\n- 灯塔以北'],
]
export const useWorkspace = defineStore('workspace', () => {
  const settings = useSettings()
  const notes = ref<Note[]>([])
  const tabs = ref<string[]>([])
  const pinned = ref(new Set<string>())
  function pin(id: string) {
    const i = tabs.value.indexOf(id)
    if (i < 0) return
    tabs.value.splice(i, 1)
    const wasPinned = pinned.value.delete(id)
    tabs.value.splice(pinned.value.size, 0, id)
    if (!wasPinned) pinned.value.add(id)
  }
  const active = ref('')
  const lastClosed = ref('')
  const current = computed(() => notes.value.find((n) => n.id === active.value))
  const dirty = computed(() => notes.value.some((n) => n.dirty))
  let seq = 0
  let untitled = 0
  function add(name: string, body: string, open = true) {
    const id = 'doc-' + ++seq
    const note = {
      id,
      name,
      mode: body ? settings.prefs.mode : ('source' as Mode),
      dirty: false,
      draft: '',
    }
    documents.create(id, body)
    if (open) {
      notes.value.unshift(note)
      show(id)
    } else notes.value.push(note)
    return id
  }
  function create() {
    return add('未命名 ' + ++untitled + '.md', '')
  }
  function bind({ file, content }: Opened) {
    const existing = notes.value.find((n) => n.file?.id === file.id)
    if (existing) show(existing.id)
    else {
      add(file.name, content)
      current.value!.file = file
    }
    return current.value!
  }
  function forget(id: string) {
    close(id)
    if (lastClosed.value === id) lastClosed.value = ''
    notes.value = notes.value.filter((n) => n.id !== id)
    documents.remove(id)
  }
  function hideSamples() {
    for (const n of notes.value) if (n.sample && !n.file && !n.dirty && !n.draft) forget(n.id)
  }
  function title(id: string) {
    return id === settingsId ? '设置' : (notes.value.find((n) => n.id === id)?.name ?? '')
  }
  function show(id: string) {
    if (!title(id)) return
    if (!tabs.value.includes(id)) tabs.value.push(id)
    active.value = id
  }
  function close(id: string) {
    const i = tabs.value.indexOf(id)
    if (i < 0) return
    lastClosed.value = id
    pinned.value.delete(id)
    tabs.value.splice(i, 1)
    if (active.value === id) active.value = tabs.value[i] ?? tabs.value.at(-1) ?? ''
  }
  function cycle(d: number) {
    const { length } = tabs.value
    if (length) show(tabs.value[(tabs.value.indexOf(active.value) + d + length) % length])
  }
  function move(from: string, to: string) {
    const i = tabs.value.indexOf(from),
      j = tabs.value.indexOf(to)
    if (i < 0 || j < 0 || i === j || pinned.value.has(from) !== pinned.value.has(to)) return
    tabs.value.splice(i, 1)
    tabs.value.splice(j, 0, from)
  }
  samples.forEach(([name, source]) => add(name, source, false))
  notes.value.forEach((n) => (n.sample = true))
  tabs.value = notes.value.slice(0, 3).map((n) => n.id)
  active.value = tabs.value[0]
  return {
    notes,
    tabs,
    pinned,
    pin,
    active,
    lastClosed,
    current,
    dirty,
    add,
    bind,
    forget,
    hideSamples,
    create,
    title,
    show,
    close,
    cycle,
    move,
  }
})
