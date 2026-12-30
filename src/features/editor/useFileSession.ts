import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import { clearDrafts, recoverDrafts, writeDraft } from '@/services/drafts'
import { SaveQueue, describe, openDocuments, type FileProblem } from '@/services/files'
import { useWorkspace, type Note } from '@/stores/workspace'
import { useSettings } from '@/stores/settings'
import { documents } from './documents'
import { detached } from '../tabs/detach'

export function useFileSession(
  desktop: boolean,
  notify: (message: string) => void,
  startup?: () => Promise<void>,
) {
  const ws = useWorkspace()
  const settings = useSettings()
  const conflict = shallowRef<{ note: Note; disk: string | null; local: string }>()
  const queue = new SaveQueue()
  const writes = new Map<string, number>()
  const drafts = new Map<string, number>()
  const composing = new Set<string>()
  const saving = computed(() => ws.notes.some((n) => n.saving))
  let choosing = false

  function persist(note: Note) {
    clearTimeout(drafts.get(note.id))
    drafts.delete(note.id)
    return settings.prefs.recover ? writeDraft(note) : Promise.resolve()
  }

  function failedDraft() {
    notify('无法写入恢复草稿，请手动保存文档')
  }

  async function flushDrafts(discard = false) {
    try {
      if (discard) {
        for (const timer of [...drafts.values(), ...writes.values()]) clearTimeout(timer)
        drafts.clear()
        writes.clear()
        await Promise.all(
          ws.notes.filter((n) => n.draftKey).map((n) => writeDraft({ ...n, dirty: false })),
        )
        return true
      }
      await Promise.all(ws.notes.map(persist))
      return true
    } catch {
      failedDraft()
      return false
    }
  }

  async function open() {
    if (choosing) return
    choosing = true
    try {
      for (const result of await openDocuments()) {
        if ('Err' in result) {
          notify(describe(result.Err))
          continue
        }
        ws.bind(result.Ok)
      }
    } catch (error) {
      notify(describe(error))
    } finally {
      choosing = false
    }
  }

  async function save(note = ws.current, saveAs = false, automatic = false) {
    if (!note || !desktop || composing.has(note.id)) return false
    if (
      automatic &&
      (!note.file || !note.dirty || !settings.prefs.autoSave || note.saveError || note.external)
    )
      return false
    const dialog = !note.file || saveAs
    if (dialog && choosing) return false
    if (dialog) choosing = true
    clearTimeout(writes.get(note.id))
    writes.delete(note.id)
    try {
      const ok = await queue.save(note, saveAs)
      if (ok) {
        await persist(note).catch(failedDraft)
        if (!automatic) notify(note.dirty ? '已保存，仍有后续修改' : '已保存 ' + note.name)
        if (note.dirty && !note.saving) schedule(note)
      }
      return ok
    } catch (error) {
      note.saveError = describe(error)
      void persist(note).catch(failedDraft)
      const problem = error as FileProblem
      if (problem?.code === 'conflict' && !conflict.value) {
        note.external = true
        notify('')
        conflict.value = { note, disk: problem.disk ?? null, local: documents.content(note.id) }
      } else notify(note.name + ' · ' + note.saveError)
      return false
    } finally {
      if (dialog) choosing = false
    }
  }

  function schedule(note: Note) {
    clearTimeout(writes.get(note.id))
    clearTimeout(drafts.get(note.id))
    if (composing.has(note.id)) return
    if (settings.prefs.recover) {
      drafts.set(
        note.id,
        window.setTimeout(() => void persist(note).catch(failedDraft), 350),
      )
    }
    if (desktop && note.dirty && note.file && settings.prefs.autoSave && !note.saveError) {
      writes.set(
        note.id,
        window.setTimeout(() => void save(note, false, true), 1500),
      )
    }
  }

  function change(id: string, dirty: boolean) {
    const note = ws.notes.find((n) => n.id === id)
    if (!note) return
    note.dirty = dirty
    schedule(note)
  }
  function composition(id: string, active: boolean) {
    if (active) composing.add(id)
    else composing.delete(id)
    const note = ws.notes.find((n) => n.id === id)
    if (note) schedule(note)
  }
  function flush(id: string) {
    const note = ws.notes.find((n) => n.id === id)
    if (!note || composing.has(id)) return
    if (drafts.has(id)) void persist(note).catch(failedDraft)
    if (!note.saving && !choosing) void save(note, false, true)
  }
  const blur = () => flush(ws.active)
  watch(
    () => ws.active,
    (_, id) => flush(id),
  )
  watch(
    () => settings.prefs.autoSave,
    () => ws.notes.forEach(schedule),
  )
  watch(
    () => settings.prefs.recover,
    async (enabled) => {
      if (enabled) await flushDrafts()
      else {
        for (const timer of drafts.values()) clearTimeout(timer)
        drafts.clear()
        try {
          await clearDrafts()
        } catch {
          notify('未能清除本地恢复草稿')
        }
      }
    },
  )

  onMounted(async () => {
    window.addEventListener('blur', blur)
    if (desktop) await startup?.()
    if (detached) {
      if (ws.current?.dirty) schedule(ws.current)
      return
    }
    if (!settings.prefs.recover) return
    try {
      const records = await recoverDrafts()
      for (const r of records) {
        const id = ws.add(r.name, r.text)
        documents.get(id).saved = undefined
        Object.assign(ws.current!, { mode: r.mode, dirty: true, recovered: true, draftKey: r.key })
      }
      if (records.length) notify('已恢复 ' + records.length + ' 份草稿，请另存为文件')
    } catch {
      notify('无法读取本地恢复草稿')
    }
  })
  onUnmounted(() => {
    window.removeEventListener('blur', blur)
    for (const timer of [...writes.values(), ...drafts.values()]) clearTimeout(timer)
  })

  function release(id: string) {
    clearTimeout(drafts.get(id))
    clearTimeout(writes.get(id))
    drafts.delete(id)
    writes.delete(id)
  }
  return { save, open, change, composition, conflict, saving, flushDrafts, release }
}
