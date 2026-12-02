import type { PollOptions, PollResult } from "./types.js"

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new Error("Polling aborted"))
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason ?? new Error("Polling aborted"))
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)

    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

export async function poll<T>(options: PollOptions<T>): Promise<T> {
  const { interval, maxAttempts, pollFn, signal } = options

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw signal.reason ?? new Error("Polling aborted")
    }

    const result: PollResult<T> = await pollFn()

    if (!result.continue) {
      if (result.error) {
        throw result.error
      }
      return result.data as T
    }

    if (attempt + 1 < maxAttempts) {
      await sleep(interval, signal)
    }
  }

  throw new Error("Polling timed out")
}

export function formatTimeRemaining(startTime: number, expiresInSeconds: number): string {
  const elapsed = (Date.now() - startTime) / 1000
  const remaining = Math.max(0, expiresInSeconds - elapsed)
  const minutes = Math.floor(remaining / 60)
  const seconds = Math.floor(remaining % 60)
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}
