import { useEffect, useState } from 'react'
import { Capture, type CapturedImage } from './components/Capture'
import { ReviewBoard } from './components/ReviewBoard'
import { ExportPanel } from './components/ExportPanel'
import { Settings } from './components/Settings'
import { transcribeScoresheet, type ScanProgress } from './lib/ocr'
import { applyCorrection, validateMoves } from './lib/validate'
import type { GameMetadata } from './lib/pgn'
import { getAnthropicApiKey, getAnthropicEffort, getAnthropicModel, getHandwritingNotes } from './lib/storage'
import { completeLoginIfRedirected } from './lib/lichess'
import './App.css'

type Step = 'capture' | 'review'

// Logging in to lichess is a full-page redirect (and back), which would otherwise wipe all
// React state. We stash the in-progress scan here (sessionStorage: cleared when the tab closes,
// never sent anywhere) and restore it on load so the review/export step survives the round trip.
const SESSION_KEY = 'chess-scanner:session-state'

interface SessionState {
  step: Step
  sanMoves: string[]
  metadata: GameMetadata
}

function loadSessionState(): SessionState | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const EMPTY_METADATA: GameMetadata = {
  event: '', site: '', date: '', round: '', white: '', black: '', whiteElo: '', blackElo: '', result: '*',
}

export default function App() {
  const [images, setImages] = useState<CapturedImage[]>([])
  const [scanning, setScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState<ScanProgress>({ stage: 'uploading', moveCount: 0 })
  const [scanError, setScanError] = useState<string | null>(null)
  const [sanMoves, setSanMoves] = useState<string[]>(() => loadSessionState()?.sanMoves ?? [])
  // Merge over the empty defaults so a session saved before a field existed (e.g. the Elo fields)
  // doesn't restore with that field undefined.
  const [metadata, setMetadata] = useState<GameMetadata>(() => ({ ...EMPTY_METADATA, ...loadSessionState()?.metadata }))
  const [step, setStep] = useState<Step>(() => loadSessionState()?.step ?? 'capture')
  const [showSettings, setShowSettings] = useState(false)
  const [lichessError, setLichessError] = useState<string | null>(null)

  useEffect(() => {
    completeLoginIfRedirected().catch((e) => setLichessError(e.message))
  }, [])

  useEffect(() => {
    if (step === 'review') {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ step, sanMoves, metadata }))
    } else {
      sessionStorage.removeItem(SESSION_KEY)
    }
  }, [step, sanMoves, metadata])

  const validation = validateMoves(sanMoves)
  const allMovesValid = sanMoves.length > 0 && validation.firstErrorIndex === null

  async function handleScan() {
    setScanning(true)
    setScanProgress({ stage: 'uploading', moveCount: 0 })
    setScanError(null)
    try {
      const apiKey = getAnthropicApiKey()
      const model = getAnthropicModel()
      const handwritingNotes = getHandwritingNotes()
      const result = await transcribeScoresheet(
        images.map((i) => ({ base64: i.base64, mediaType: i.mediaType })),
        apiKey,
        model,
        setScanProgress,
        handwritingNotes,
        getAnthropicEffort(),
      )
      setSanMoves(result.moves)
      setMetadata({
        event: result.event, site: result.site, date: result.date, round: result.round,
        white: result.white, black: result.black,
        whiteElo: result.whiteElo, blackElo: result.blackElo, result: result.result,
      })
      setStep('review')
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      const friendly = message.includes('529') || message.includes('overloaded')
        ? "Anthropic's API is temporarily overloaded (this happens occasionally). Please wait a moment and try scanning again."
        : message
      setScanError(friendly)
    } finally {
      setScanning(false)
    }
  }

  function handleCorrect(index: number, newSan: string) {
    setSanMoves((prev) => applyCorrection(prev, index, newSan))
  }

  function handleDeleteLastMove() {
    setSanMoves((prev) => prev.slice(0, -1))
  }

  function resetToCapture() {
    sessionStorage.removeItem(SESSION_KEY)
    setImages([])
    setSanMoves([])
    setMetadata(EMPTY_METADATA)
    setScanError(null)
    setStep('capture')
  }

  return (
    <div className="app">
      <header>
        <a
          href="."
          className="home-link"
          onClick={(e) => {
            e.preventDefault()
            resetToCapture()
          }}
        >
          <h1>Chess Scanner</h1>
        </a>
        <button type="button" onClick={() => setShowSettings(true)}>Settings</button>
      </header>

      {lichessError && <p className="error">{lichessError}</p>}

      {step === 'capture' && (
        <Capture
          images={images}
          onImagesChange={setImages}
          onScan={handleScan}
          scanning={scanning}
          scanProgress={scanProgress}
          error={scanError}
        />
      )}

      {step === 'review' && (
        <>
          <div className="step">
            <h2>2. Review & correct</h2>
            <p className="hint">Click a move to view the board at that point, double-click to edit it.</p>
            <ReviewBoard
              moves={validation.moves}
              finalFen={validation.finalFen}
              firstErrorIndex={validation.firstErrorIndex}
              onCorrect={handleCorrect}
              onDeleteLastMove={handleDeleteLastMove}
            />
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(SESSION_KEY)
                setStep('capture')
                setSanMoves([])
              }}
            >
              Back to photos
            </button>
          </div>

          <ExportPanel
            legalMoves={sanMoves}
            metadata={metadata}
            onMetadataChange={setMetadata}
            allMovesValid={allMovesValid}
          />

          <div className="step">
            <button type="button" onClick={resetToCapture}>Scan a new game</button>
          </div>
        </>
      )}

      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
    </div>
  )
}
