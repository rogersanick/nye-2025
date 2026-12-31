import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { isGreg, json } from './_lib/server.js'

/**
 * Gives Greg's browser a short-lived token, so the video goes straight to storage. Sending it
 * through this function would fail: functions accept only 4.5 MB.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        if (!isGreg(clientPayload)) throw new Error('That password is not right.')
        // A long video on slow wifi can take hours.
        return {
          allowedContentTypes: ['video/*'],
          addRandomSuffix: true,
          validUntil: Date.now() + 6 * 60 * 60 * 1000,
        }
      },
    })
    return json(result)
  } catch (error) {
    return json({ error: (error as Error).message }, 400)
  }
}
