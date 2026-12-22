import { useState } from 'react'
import {
  ANTHROPIC_MODELS,
  clearAllData,
  EFFORT_LEVELS,
  getAnthropicEffort,
  getAnthropicApiKey,
  getAnthropicModel,
  getHandwritingNotes,
  setAnthropicApiKey,
  setAnthropicEffort,
  type Effort,
  setAnthropicModel,
  setHandwritingNotes,
} from '../lib/storage'

interface Props {
  onClose: () => void
}

export function Settings({ onClose }: Props) {
  const [apiKey, setApiKeyState] = useState(getAnthropicApiKey())
  const [model, setModelState] = useState(getAnthropicModel())
  const [effort, setEffortState] = useState(getAnthropicEffort())
  const [handwritingNotes, setHandwritingNotesState] = useState(getHandwritingNotes())

  function save() {
    setAnthropicApiKey(apiKey.trim())
    setAnthropicModel(model)
    setAnthropicEffort(effort)
    setHandwritingNotes(handwritingNotes.trim())
    onClose()
  }

  function handleClearAll() {
    if (confirm('This clears your API key, handwriting notes, lichess login, and any in-progress scan from this browser. Continue?')) {
      clearAllData()
      window.location.reload()
    }
  }

  return (
    <div className="settings-overlay">
      <div className="settings-panel">
        <h2>Settings</h2>
        <p className="hint">
          Your API key is stored only in this browser's local storage and is sent directly to
          Anthropic's API — never to any server run by this app's author. Anyone visiting this
          public site must supply their own key; your key and your usage are never shared.
        </p>

        <label>
          Anthropic API key
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKeyState(e.target.value)}
            placeholder="sk-ant-..."
            autoComplete="off"
          />
        </label>

        <label>
          Model
          <select value={model} onChange={(e) => setModelState(e.target.value)}>
            {ANTHROPIC_MODELS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>

        <label>
          Effort
          <select value={effort} onChange={(e) => setEffortState(e.target.value as Effort)}>
            {EFFORT_LEVELS.map((level) => (
              <option key={level} value={level}>{level}</option>
            ))}
          </select>
        </label>
        <p className="hint">
          Lower is faster and cheaper; higher may read messy handwriting better. Not used by Haiku.
        </p>

        <label>
          Handwriting notes
          <textarea
            value={handwritingNotes}
            onChange={(e) => setHandwritingNotesState(e.target.value)}
            placeholder="e.g. My 7 always has a crossbar; my 1 doesn't. My E and F can look alike when the bottom stroke lines up with the ruled line."
            rows={5}
          />
        </label>
        <p className="hint">
          Describe quirks of your own handwriting here — it's included as guidance on every scan
          to help catch mistakes specific to how you write.
        </p>

        <div className="button-row">
          <button type="button" onClick={save}>Save</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>

        <hr />
        <button type="button" className="danger" onClick={handleClearAll}>
          Clear all local data
        </button>
      </div>
    </div>
  )
}
