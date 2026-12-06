import { api } from './api'

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('Не удалось прочитать медиа'))
  reader.readAsDataURL(blob)
})

function dataUrlToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const mime = head.match(/data:([^;]+)/)?.[1] || 'application/octet-stream'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export async function exportDeck(onProgress) {
  const fants = await api.list({ sort: 'manual' })
  const payload = { app: 'fanty', version: 2, exportedAt: new Date().toISOString(), items: [] }
  let done = 0
  onProgress?.(0, fants.length || 1)

  for (const f of fants) {
    const item = {
      description: f.description,
      mode: f.mode,
      target: f.target,
      timer_seconds: f.timer_seconds,
      heat: f.heat,
      boldness: f.boldness,
      media: null,
      media_name: null,
    }
    if (f.media_filename) {
      const res = await fetch(`/media/${f.media_filename}`, { credentials: 'include' })
      if (res.ok) {
        item.media = await blobToDataUrl(await res.blob())
        item.media_name = f.media_filename
      }
    }
    payload.items.push(item)
    onProgress?.(++done, fants.length)
  }

  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `fanty-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  return payload.items.length
}

export async function importDeck(file, onProgress) {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'fanty' || !Array.isArray(data.items)) {
    throw new Error('Это не файл бэкапа Fanty')
  }
  const order = []
  let done = 0
  onProgress?.(0, data.items.length || 1)

  for (const item of data.items) {
    const blob = item.media ? dataUrlToBlob(item.media) : null
    const mediaFile = blob ? new File([blob], item.media_name || 'media.gif', { type: blob.type }) : null
    if (!mediaFile && !(item.description || '').trim()) continue

    const res = await api.quick(mediaFile, item.description || '')
    const created = res.fantasy
    await api.update(created.id, {
      description: item.description || '',
      mode: item.mode || 'talk',
      target: item.target || 'both',
      timer_seconds: item.timer_seconds ?? 60,
      heat: item.heat || 'warm',
      boldness: item.boldness ?? 50,
    })
    order.push(created.id)
    onProgress?.(++done, data.items.length)
  }

  if (order.length) await api.reorder(order)
  return order.length
}