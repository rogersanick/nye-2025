import { upload } from '@vercel/blob/client'
import { YEAR } from './party'

/** The free storage holds 1 GB and stops working when it is full. */
const BIGGEST = 900_000_000

/** Sends a video straight from this device to storage. Returns its address. */
export async function uploadVideo(
  password: string,
  file: Blob,
  name: string,
  onProgress: (percent: number) => void,
) {
  if (file.size > BIGGEST) {
    throw new Error(
      `This video is ${(file.size / 1e9).toFixed(1)} GB, and only 0.9 GB fits here. Put it on YouTube as “unlisted” and paste the link.`,
    )
  }
  const blob = await upload(`greg-${YEAR}/${name.replace(/[^\w.-]+/g, '-')}`, file, {
    access: 'public',
    handleUploadUrl: '/api/upload',
    clientPayload: password,
    contentType: file.type.split(';')[0] || 'video/mp4',
    multipart: file.size > 20_000_000,
    onUploadProgress: (p) => onProgress(p.percentage),
  })
  return blob.url
}
