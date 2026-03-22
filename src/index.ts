import type { Plugin } from "@opencode-ai/plugin"

function isVertexEvent(event: string): boolean {
  return /^event:\s*vertex_event\b/m.test(event)
}

function filterVertexEvents(response: Response): Response {
  if (!response.body) return response

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ""

  const stream = new ReadableStream({
    async pull(controller) {
      for (;;) {
        const boundary = buffer.indexOf("\n\n")
        if (boundary !== -1) {
          const event = buffer.slice(0, boundary + 2)
          buffer = buffer.slice(boundary + 2)
          if (!isVertexEvent(event)) {
            controller.enqueue(encoder.encode(event))
            return
          }
          continue
        }

        const { done, value } = await reader.read()
        if (done) {
          if (buffer && !isVertexEvent(buffer)) {
            controller.enqueue(encoder.encode(buffer))
          }
          controller.close()
          return
        }
        buffer += decoder.decode(value, { stream: true })
      }
    },
  })

  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
}

const plugin: Plugin = async () => ({
  auth: {
    provider: "anthropic",
    async loader(getAuth) {
      const auth = await getAuth()
      return {
        apiKey: (auth as { apiKey?: string }).apiKey ?? "",
        async fetch(input: RequestInfo | URL, init?: RequestInit) {
          const response = await fetch(input, init)
          return filterVertexEvents(response)
        },
      }
    },
    methods: [],
  },
})

export const VertexFilterPlugin = plugin
export default plugin
