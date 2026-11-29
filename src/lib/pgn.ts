import { Chess } from 'chess.js'

export interface GameMetadata {
  event: string
  site: string
  date: string
  round: string
  white: string
  black: string
  /** Digits only; empty when unknown */
  whiteElo: string
  blackElo: string
  result: string
}

const DEFAULT_METADATA: GameMetadata = {
  event: '?',
  site: '?',
  date: '????.??.??',
  round: '?',
  white: '?',
  black: '?',
  whiteElo: '',
  blackElo: '',
  result: '*',
}

/** Builds a PGN from a list of fully-legal SAN moves (only ok:true moves should be passed in). */
export function buildPgn(sanMoves: string[], metadata: Partial<GameMetadata>): string {
  const meta = { ...DEFAULT_METADATA, ...metadata }
  const chess = new Chess()

  chess.header(
    'Event', meta.event,
    'Site', meta.site,
    'Date', meta.date,
    'Round', meta.round,
    'White', meta.white,
    'Black', meta.black,
    'Result', meta.result,
  )
  // Standard PGN rating tags; omitted entirely when unknown rather than written as "".
  if (meta.whiteElo) chess.header('WhiteElo', meta.whiteElo)
  if (meta.blackElo) chess.header('BlackElo', meta.blackElo)

  for (const san of sanMoves) {
    chess.move(san)
  }

  return chess.pgn()
}

/** Chapter-name result format: comma as decimal separator, e.g. "1/2-1/2" -> "0,5-0,5". */
function formatResult(result: string): string {
  if (result === '1/2-1/2') return '0,5-0,5'
  return result
}

function playerLabel(name: string, elo: string): string {
  return `${name || '?'}${elo ? ` (${elo})` : ''}`
}

/** Lichess chapter name, e.g. "Joe Montana (1947) - Helen Biscuit (1722) | 1-0". Ratings are omitted when unknown. */
export function chapterName(metadata: Partial<GameMetadata>): string {
  const meta = { ...DEFAULT_METADATA, ...metadata }
  return `${playerLabel(metadata.white ?? '', meta.whiteElo)} - ${playerLabel(metadata.black ?? '', meta.blackElo)} | ${formatResult(meta.result)}`
}
