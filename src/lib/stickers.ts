import { supabase } from './supabase'

/** dorcmeet's own sticker pack, shipped with the app in /stickers. */
export const PACK: { id: string; label: string }[] = [
  { id: 'rings-hi', label: 'Hi!' }, { id: 'rings-lol', label: 'LOL' }, { id: 'rings-love', label: 'Heart eyes' }, { id: 'rings-shy', label: 'Shy' },
  { id: 'rings-wink', label: 'Wink' }, { id: 'rings-hmm', label: 'Hmm' }, { id: 'rings-shock', label: 'Omo' }, { id: 'rings-sleepy', label: 'Good night' },
  { id: 'hey', label: 'Hey you' }, { id: 'library', label: 'Library?' }, { id: 'jollof', label: 'Jollof run?' }, { id: 'coffee', label: 'Coffee?' },
  { id: 'omw', label: 'On my way' }, { id: 'vespers', label: 'See you at vespers' }, { id: 'morning', label: 'Good morning' }, { id: 'night', label: 'Good night' },
  { id: 'no-wahala', label: 'No wahala' }, { id: 'abeg', label: 'Abeg' }, { id: 'proud', label: 'Proud of you' }, { id: 'shh', label: 'Shh' },
]
export const packSrc = (id: string) => `/stickers/${id}.webp`
export const MAX_OWN = 40

/** A student's own stickers, newest first. */
export async function loadOwnStickers(uid: string) {
  const { data, error } = await supabase.storage.from('stickers').list(uid, { limit: MAX_OWN, sortBy: { column: 'created_at', order: 'desc' } })
  if (error) throw error
  return (data ?? []).filter((f) => f.id).map((f) => supabase.storage.from('stickers').getPublicUrl(`${uid}/${f.name}`).data.publicUrl)
}

/** Square-ish sticker from a photo: at most 512px, transparent edges kept (WebP). */
async function toSticker(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86))
  const webp = await encode('image/webp')
  // Safari can't make WebP: PNG keeps any transparency
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/png')
  if (!blob) throw new Error('Couldn’t read that image')
  return blob
}

export async function addOwnSticker(uid: string, file: File) {
  const blob = await toSticker(file)
  const path = `${uid}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`
  const { error } = await supabase.storage.from('stickers').upload(path, blob, { contentType: blob.type, upsert: false })
  if (error) throw new Error(error.message.includes('size') ? 'That image is too big for a sticker' : 'Couldn’t add the sticker. Try again.')
  return supabase.storage.from('stickers').getPublicUrl(path).data.publicUrl
}

export async function removeOwnSticker(url: string) {
  const marker = '/object/public/stickers/'
  const i = url.indexOf(marker)
  if (i !== -1) await supabase.storage.from('stickers').remove([url.slice(i + marker.length)])
}
