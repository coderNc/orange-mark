import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { nextTick } from 'vue'
import { documents } from '../editor/documents'
import { useWorkspace, type Note } from '@/stores/workspace'
import { sessions, conversation } from '../ai/chat'
const label = isTauri() ? getCurrentWindow().label : ''
export const detached = label.startsWith('tab-')

function pack(n: Note) {
  const snapshot = documents.get(n.id)
  return JSON.stringify({
    note: { ...n, external: !!n.external, saving: false },
    text: documents.content(n.id),
    saved: n.dirty ? snapshot.saved?.toString() : undefined,
    cursor: snapshot.state.selection.main.head,
    chats: sessions(n),
    pinned: useWorkspace().pinned.has(n.id),
  })
}
let moving = false
export async function detach(note: Note, release: (id: string) => void) {
  if (moving || note.saving || conversation(note).busy) throw Error('请等保存或对话完成后再移动')
  const ws = useWorkspace()
  const token = crypto.randomUUID()
  const channel = new BroadcastChannel('tab-' + token)
  moving = true
  let timer = 0
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(Error('窗口交接未完成，已保留原标签'))
      timer = window.setTimeout(fail, 15000)
      let payload = ''
      channel.onmessage = ({ data }) => {
        if (!ws.notes.includes(note) || note.saving || conversation(note).busy) return fail()
        if (data === 'ready') {
          // Draft persistence may start while the second webview is mounting.
          if (note.dirty) note.draftKey ??= crypto.randomUUID()
          payload = pack(note)
          channel.postMessage(payload)
        }
        if (data === 'received' && payload) {
          if (pack(note) !== payload) return fail()
          release(note.id)
          ws.forget(note.id)
          channel.postMessage('committed')
          resolve()
        }
      }
      invoke('detach_tab', { token }).catch(fail)
    })
  } finally {
    clearTimeout(timer)
    channel.close()
    moving = false
  }
}

export async function receiveTab() {
  const channel = new BroadcastChannel(label)
  const ws = useWorkspace()
  ws.hideSamples()
  try {
    await new Promise<void>((resolve, reject) => {
      let timer = window.setTimeout(() => reject(Error('窗口交接超时')), 12000)
      channel.onmessage = async ({ data }) => {
        clearTimeout(timer)
        try {
          const { note, text, saved, cursor, chats, pinned } = JSON.parse(data)
          const id = ws.add(note.name, text)
          const current = ws.current!
          // Keep the target independent until the source releases the file and draft.
          Object.assign(current, note, { id, file: undefined, draftKey: undefined })
          const snapshot = documents.get(id)
          if (note.dirty)
            snapshot.saved = saved === undefined ? undefined : snapshot.state.toText(saved)
          snapshot.state = snapshot.state.update({ selection: { anchor: cursor } }).state
          for (const chat of chats.items) if (chat.proposal) chat.proposal.id = id
          Object.assign(sessions(current), chats)
          if (pinned) ws.pin(id)
          await nextTick()
          channel.onmessage = ({ data: reply }) => {
            if (reply !== 'committed') return
            clearTimeout(timer)
            current.file = note.file
            current.draftKey = note.draftKey
            resolve()
          }
          timer = window.setTimeout(() => {
            current.dirty = true
            snapshot.saved = undefined
            reject(Error('原窗口未确认，已保留独立副本'))
          }, 3000)
          channel.postMessage('received')
        } catch (e) {
          reject(e)
        }
      }
      channel.postMessage('ready')
    })
  } finally {
    channel.close()
  }
}
