import { supabase } from './supabase'

/** Resize to max 1080px and re-encode as WebP (or JPEG where the browser can't make WebP, e.g. Safari). */
export async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
  // Safari quietly returns a large PNG when asked for WebP; use JPEG there instead
  const webp = await encode('image/webp')
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/jpeg')
  if (!blob) throw new Error('Could not process image')
  return blob
}

export async function uploadPhoto(uid: string, file: File) {
  const blob = await compress(file)
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: blob.type, upsert: false })
  if (error) throw error
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
}

export async function deletePhoto(url: string) {
  const marker = '/object/public/photos/'
  const i = url.indexOf(marker)
  if (i === -1) return
  await supabase.storage.from('photos').remove([url.slice(i + marker.length)])
}
