// Server event stream parsing and abort-aware lifecycle helpers.
function parseEventStream(chunkPayload, onIdle) {
  for (const line of chunkPayload.split("\n")) {
    if (!line.startsWith("data:")) continue
    const data = line.slice(5).trim()
    if (!data) continue
    try {
      const event = JSON.parse(data)
      if (event && event.type === "session.idle") onIdle()
    } catch {
      // Keepalive or a partial line; the next chunk carries the rest.
    }
  }
}

async function readEventStream(body, signal, onIdle) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read()
      if (done) return
      buffer += decoder.decode(value, { stream: true })
      let index
      while ((index = buffer.indexOf("\n\n")) >= 0) {
        parseEventStream(buffer.slice(0, index), onIdle)
        buffer = buffer.slice(index + 2)
      }
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      // The stream already ended.
    }
  }
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal.addEventListener("abort", done, { once: true })
  })
}


module.exports = { parseEventStream, readEventStream, sleep }
