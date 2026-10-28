import { supabase } from './supabase'

/** Resize to max 1080px and re-encode as WebP before upload. */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), 'image/webp', 0.85),
  )
}

export async function uploadPhoto(uid: string, file: File) {
  const blob = await compress(file)
  const path = `${uid}/${crypto.randomUUID()}.webp`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/webp', upsert: false })
  if (error) throw error
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
}

export async function deletePhoto(url: string) {
  const marker = '/object/public/photos/'
  const i = url.indexOf(marker)
  if (i === -1) return
  await supabase.storage.from('photos').remove([url.slice(i + marker.length)])
}
