import { afterEach, describe, expect, it, vi } from 'vitest'
import { countMovesInPartialJson, transcribeScoresheet, type ScanProgress } from './ocr'

function sseResponse(events: object[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`event: x\ndata: ${JSON.stringify(event)}\n\n`))
      }
      controller.close()
    },
  })
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

afterEach(() => vi.unstubAllGlobals())

describe('transcribeScoresheet (streamed)', () => {
  it('assembles deltas, reports progress, and parses the final JSON', async () => {
    const json = '{"event":"HOF","site":"","date":"2026.07.15","round":"4","white":"A","black":"B","result":"1-0","moves":["d4","d5","c4"]}'
    const chunks = [json.slice(0, 40), json.slice(40, 90), json.slice(90)]
    vi.stubGlobal('fetch', vi.fn(async () =>
      sseResponse(chunks.map((text) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } }))),
    ))

    const progress: ScanProgress[] = []
    const result = await transcribeScoresheet(
      [{ base64: 'aGk=', mediaType: 'image/jpeg' }],
      'test-key',
      'test-model',
      (p) => progress.push(p),
    )

    expect(result.moves).toEqual(['d4', 'd5', 'c4'])
    expect(result.white).toBe('A')
    expect(progress[0]).toEqual({ stage: 'uploading', moveCount: 0 })
    expect(progress.some((p) => p.stage === 'transcribing')).toBe(true)
    expect(progress[progress.length - 1]).toEqual({ stage: 'transcribing', moveCount: 3 })
  })

  it('includes handwriting notes in the system prompt when provided', async () => {
    let capturedBody = ''
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      capturedBody = init.body as string
      return sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }])
    }))

    await transcribeScoresheet(
      [{ base64: 'aGk=', mediaType: 'image/jpeg' }],
      'test-key',
      'test-model',
      undefined,
      'My 7 always has a crossbar; my 1 does not.',
    )

    const requestBody = JSON.parse(capturedBody)
    expect(requestBody.system).toContain('My 7 always has a crossbar; my 1 does not.')
  })

  it('omits the handwriting-notes section when none are set', async () => {
    let capturedBody = ''
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      capturedBody = init.body as string
      return sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }])
    }))

    await transcribeScoresheet([{ base64: 'aGk=', mediaType: 'image/jpeg' }], 'test-key', 'test-model')

    const requestBody = JSON.parse(capturedBody)
    expect(requestBody.system).not.toContain('handwriting')
  })

  it('reads ratings from the response and keeps only the digits', async () => {
    // A bare number, stray text, and an absent field: all should come out as digit strings.
    const json = '{"white":"A","black":"B","whiteElo":1947,"blackElo":"Elo 1722","moves":["e4"]}'
    vi.stubGlobal('fetch', vi.fn(async () =>
      sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: json } }]),
    ))
    const result = await transcribeScoresheet([{ base64: 'aGk=', mediaType: 'image/jpeg' }], 'test-key', 'test-model')
    expect(result.whiteElo).toBe('1947')
    expect(result.blackElo).toBe('1722')

    vi.stubGlobal('fetch', vi.fn(async () =>
      sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }]),
    ))
    const noRatings = await transcribeScoresheet([{ base64: 'aGk=', mediaType: 'image/jpeg' }], 'test-key', 'test-model')
    expect(noRatings.whiteElo).toBe('')
    expect(noRatings.blackElo).toBe('')
  })

  it('asks the model for ratings in the system prompt', async () => {
    let capturedBody = ''
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      capturedBody = init.body as string
      return sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }])
    }))
    await transcribeScoresheet([{ base64: 'aGk=', mediaType: 'image/jpeg' }], 'test-key', 'test-model')
    expect(JSON.parse(capturedBody).system).toContain('whiteElo')
  })

  it('sends effort (low by default), but not to Haiku, which rejects it', async () => {
    const bodies: any[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string))
      return sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }])
    }))
    const images = [{ base64: 'aGk=', mediaType: 'image/jpeg' }]

    await transcribeScoresheet(images, 'k', 'claude-sonnet-5-6')
    await transcribeScoresheet(images, 'k', 'claude-sonnet-5-6', undefined, undefined, 'high')
    await transcribeScoresheet(images, 'k', 'claude-haiku-4-5-20251001', undefined, undefined, 'high')

    expect(bodies[0].output_config).toEqual({ effort: 'low' })
    expect(bodies[1].output_config).toEqual({ effort: 'high' })
    expect(bodies[2]).not.toHaveProperty('output_config')
  })

  it('surfaces max_tokens truncation as a clear error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      sseResponse([
        { type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["d4"' } },
        { type: 'message_delta', delta: { stop_reason: 'max_tokens' } },
      ]),
    ))

    await expect(
      transcribeScoresheet([{ base64: 'aGk=', mediaType: 'image/jpeg' }], 'test-key', 'test-model'),
    ).rejects.toThrow(/cut off/)
  })

  it('reports retry attempts on transient errors before eventually succeeding', async () => {
    vi.useFakeTimers()
    let call = 0
    vi.stubGlobal('fetch', vi.fn(async () => {
      call++
      if (call <= 2) return new Response('overloaded', { status: 529 })
      return sseResponse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"moves":["e4"]}' } }])
    }))

    const progress: ScanProgress[] = []
    const resultPromise = transcribeScoresheet(
      [{ base64: 'aGk=', mediaType: 'image/jpeg' }],
      'test-key',
      'test-model',
      (p) => progress.push(p),
    )
    await vi.runAllTimersAsync()
    const result = await resultPromise

    expect(result.moves).toEqual(['e4'])
    expect(call).toBe(3)
    const retries = progress.filter((p) => p.stage === 'retrying')
    expect(retries).toEqual([
      { stage: 'retrying', moveCount: 0, retry: { attempt: 1, maxAttempts: 4 } },
      { stage: 'retrying', moveCount: 0, retry: { attempt: 2, maxAttempts: 4 } },
    ])
    vi.useRealTimers()
  })
})

describe('countMovesInPartialJson', () => {
  it('returns 0 before the moves array appears', () => {
    expect(countMovesInPartialJson('')).toBe(0)
    expect(countMovesInPartialJson('{"event":"HOF 2026","white":"Tero"')).toBe(0)
    expect(countMovesInPartialJson('{"event":"x","moves"')).toBe(0)
  })

  it('counts only complete quoted moves, ignoring a partial one mid-stream', () => {
    expect(countMovesInPartialJson('{"event":"x","moves":[')).toBe(0)
    expect(countMovesInPartialJson('{"event":"x","moves":["d4"')).toBe(1)
    expect(countMovesInPartialJson('{"event":"x","moves":["d4","d5","Nf3","Nf')).toBe(3)
  })

  it('counts the full list once the JSON is complete', () => {
    expect(countMovesInPartialJson('{"event":"x","moves":["d4","d5","c4","e6"]}')).toBe(4)
  })

  it('is not confused by quotes in header fields before the moves array', () => {
    const text = '{"event":"Club \\"Open\\" 2026","white":"A","black":"B","moves":["e4","e5"'
    expect(countMovesInPartialJson(text)).toBe(2)
  })
})
