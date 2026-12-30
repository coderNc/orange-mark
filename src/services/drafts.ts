import { documents } from '@/features/editor/documents'
import { modes, type Mode } from '@/stores/settings'
import type { Note } from '@/stores/workspace'

interface Draft {
  key: string
  name: string
  mode: Mode
  text: string
  updated: number
}

let connection: Promise<IDBDatabase> | undefined
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('orangemark.recovery', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'key' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  }))
}

async function transaction<T>(action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite')
    const request = action(tx.objectStore('drafts'))
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve(request.result)
  })
}

export async function recoverDrafts(): Promise<Draft[]> {
  const records: Draft[] = await transaction((s) => s.getAll())
  return records
    .filter(
      (d) =>
        typeof d.key === 'string' &&
        typeof d.name === 'string' &&
        typeof d.text === 'string' &&
        modes.includes(d.mode),
    )
    .sort((a, b) => a.updated - b.updated)
}

export function clearDrafts() {
  return transaction((s) => s.clear())
}

export function writeDraft(note: Note) {
  if (!note.dirty) {
    const key = note.draftKey
    if (key) return transaction((s) => s.delete(key))
    return Promise.resolve()
  }
  const draft: Draft = {
    key: (note.draftKey ??= crypto.randomUUID()),
    name: note.name,
    mode: note.mode,
    text: documents.content(note.id),
    updated: Date.now(),
  }
  return transaction((s) => s.put(draft))
}
