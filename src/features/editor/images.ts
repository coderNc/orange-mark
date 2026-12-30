import { invoke } from '@tauri-apps/api/core'
import type { Note } from '@/stores/workspace'
import type { FileBinding } from '@/services/files'

export function relativeImage(link: string) {
  try {
    const path = decodeURIComponent(link)
    if (
      !/\.(png|webp|gif|jpe?g)$/i.test(path) ||
      /[:\\]/.test(path) ||
      path.startsWith('/') ||
      path.split('/').includes('..')
    )
      return
    return path
  } catch {
    return
  }
}

export async function attach(file: File, target: FileBinding, folder: string) {
  return '![图片](' + (await copyImage(file, target, folder)) + ')'
}
export async function copyImage(file: Blob, target: FileBinding, folder: string) {
  if (file.size > 10_000_000) throw { code: 'image' }
  const bytes = await file.arrayBuffer()
  const path = await invoke<string>('attach_image', bytes, {
    headers: {
      'x-document': String(target.id),
      'x-version': String(target.version),
      'x-folder': folder === 'shared' ? 'shared' : 'note',
    },
  })
  const url = path
    .split('/')
    .map((segment) => encodeURIComponent(segment).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/')
  return url
}

export class Images {
  private urls = new Map<string, string>()
  private size = 0
  private disposed = false
  private loading = Promise.resolve()
  constructor(
    private note: Note,
    private enabled: boolean,
    private refresh: () => void,
    private embed = false,
  ) {}
  resolve(link: string) {
    const path = relativeImage(link)
    if (!path || !this.enabled || this.disposed) return
    if (this.note.sample && !this.note.file && path === './assets/coast.png' && !this.embed)
      return '/assets/coast.png'
    const file = this.note.file
    if (!file && this.note.sample && this.embed && path === './assets/coast.png') {
      if (!this.urls.has(path)) {
        this.urls.set(path, '')
        this.loading = this.loading.then(async () => {
          const response = await fetch('/assets/coast.png')
          if (response.ok) this.urls.set(path, await asDataURL(await response.blob()))
        })
      }
      return this.urls.get(path)
    }
    if (!file) return
    if (this.urls.has(path)) return this.urls.get(path)
    if (this.urls.size >= 64 || this.size >= 48_000_000) return
    this.urls.set(path, '')
    this.loading = this.loading.then(() => this.load(file, path))
  }
  ready() {
    return this.loading
  }
  private async load(file: FileBinding, path: string) {
    if (this.disposed || this.size >= 48_000_000) return
    try {
      const bytes = await invoke<ArrayBuffer>('local_image', {
        id: file.id,
        version: file.version,
        relative: path,
      })
      if (this.disposed || this.size + bytes.byteLength > 48_000_000) return
      this.size += bytes.byteLength
      const ext = path.split('.').pop()!.toLowerCase()
      const blob = new Blob([bytes], { type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) })
      this.urls.set(path, this.embed ? await asDataURL(blob) : URL.createObjectURL(blob))
      this.refresh()
    } catch {
      // Missing, unsupported and blocked images retain their source or label.
    }
  }
  dispose() {
    this.disposed = true
    for (const link of this.urls.values()) if (link.startsWith('blob:')) URL.revokeObjectURL(link)
    this.urls.clear()
  }
}
function asDataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
