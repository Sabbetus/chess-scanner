import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { buildPgn, chapterName } from './pgn'

describe('buildPgn', () => {
  it('includes provided headers and moves', () => {
    const pgn = buildPgn(['e4', 'e5', 'Nf3', 'Nc6'], {
      event: 'Club Championship',
      white: 'Sabbe',
      black: 'Opponent',
      result: '*',
    })
    expect(pgn).toContain('[Event "Club Championship"]')
    expect(pgn).toContain('[White "Sabbe"]')
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6')
  })

  it('round-trips through chess.js (produced PGN is itself valid)', () => {
    const moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']
    const pgn = buildPgn(moves, { white: 'A', black: 'B', result: '*' })
    const replay = new Chess()
    replay.loadPgn(pgn)
    expect(replay.history()).toEqual(moves)
  })

  it('fills in defaults for missing metadata', () => {
    const pgn = buildPgn(['e4'], {})
    expect(pgn).toContain('[Result "*"]')
  })

  it('writes WhiteElo/BlackElo tags when ratings are known', () => {
    const pgn = buildPgn(['e4'], { white: 'A', black: 'B', whiteElo: '1947', blackElo: '1722' })
    expect(pgn).toContain('[WhiteElo "1947"]')
    expect(pgn).toContain('[BlackElo "1722"]')
  })

  it('omits the rating tags entirely when ratings are unknown', () => {
    const pgn = buildPgn(['e4'], { white: 'A', black: 'B', whiteElo: '', blackElo: '' })
    expect(pgn).not.toContain('Elo')
  })
})

describe('chapterName', () => {
  it('formats "White (elo) - Black (elo) | result"', () => {
    expect(
      chapterName({ white: 'Jose Miguel Perez Garcia', black: 'Henry Brade', whiteElo: '1947', blackElo: '1722', result: '1-0' }),
    ).toBe('Jose Miguel Perez Garcia (1947) - Henry Brade (1722) | 1-0')
  })

  it('writes draws with a comma decimal', () => {
    expect(chapterName({ white: 'Joe Montana', black: 'Helen Biscuit', result: '1/2-1/2' })).toBe(
      'Joe Montana - Helen Biscuit | 0,5-0,5',
    )
  })

  it('omits the parentheses for a player with no rating, keeping the other', () => {
    expect(chapterName({ white: 'A', black: 'B', whiteElo: '', blackElo: '1722', result: '0-1' })).toBe(
      'A - B (1722) | 0-1',
    )
  })

  it('falls back to "?" for missing names', () => {
    expect(chapterName({ result: '*' })).toBe('? - ? | *')
  })
})
