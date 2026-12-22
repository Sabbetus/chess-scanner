import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANTHROPIC_MODELS, DEFAULT_ANTHROPIC_MODEL, getAnthropicEffort, getAnthropicModel, setAnthropicEffort, setAnthropicModel } from './storage'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('getAnthropicModel', () => {
  it('defaults to Sonnet 5.6 when nothing is saved', () => {
    expect(DEFAULT_ANTHROPIC_MODEL).toBe('claude-sonnet-5-6')
    expect(getAnthropicModel()).toBe('claude-sonnet-5-6')
  })

  it('keeps a saved model that is still in the list', () => {
    setAnthropicModel('claude-opus-4-8')
    expect(getAnthropicModel()).toBe('claude-opus-4-8')
  })

  it('upgrades a browser that saved the previous Sonnet to the current default', () => {
    setAnthropicModel('claude-sonnet-5-5')
    expect(ANTHROPIC_MODELS).not.toContain('claude-sonnet-5-5')
    expect(getAnthropicModel()).toBe('claude-sonnet-5-6')
  })
})

describe('getAnthropicEffort', () => {
  it('defaults to low and remembers a saved level', () => {
    expect(getAnthropicEffort()).toBe('low')
    setAnthropicEffort('medium')
    expect(getAnthropicEffort()).toBe('medium')
  })
})
