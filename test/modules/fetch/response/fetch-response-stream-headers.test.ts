// @vitest-environment node
import { FetchInterceptor } from '#/src/interceptors/fetch/node'

const interceptor = new FetchInterceptor()

const encoder = new TextEncoder()

beforeAll(() => {
  interceptor.apply()
})

afterEach(() => {
  interceptor.removeAllListeners()
})

afterAll(() => {
  interceptor.dispose()
})

it('sends the response headers before the first body chunk', async () => {
  let pushChunk!: () => void

  interceptor.on('request', ({ controller }) => {
    controller.respondWith(
      new Response(
        new ReadableStream({
          start(streamController) {
            pushChunk = () => {
              streamController.enqueue(encoder.encode('data: hello\n\n'))
              streamController.close()
            }
          },
        }),
        {
          headers: {
            'Content-Type': 'text/event-stream',
          },
        }
      )
    )
  })

  const response = await Promise.race([
    fetch('http://localhost/irrelevant'),
    new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(
          new Error(
            'Expected the response headers to arrive before the first body chunk'
          )
        )
      }, 500)
    }),
  ])

  // The response headers must be observable while the body stream
  // hasn't emitted a single chunk yet.
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toBe('text/event-stream')

  pushChunk()

  await expect(response.text()).resolves.toBe('data: hello\n\n')
})
