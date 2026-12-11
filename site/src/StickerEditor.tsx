import { useState, type CSSProperties, type FormEvent } from 'react'
import { faceDetails, faces, type Face } from './cube.ts'

export function StickerEditor({ cube, disabled, onChange }: {
  cube: string
  disabled: boolean
  onChange: (cube: string) => void
}) {
  const [color, setColor] = useState<Face>('U')
  const [visibleFace, setVisibleFace] = useState<Face | 'all'>('all')
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')

  function applyText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const facelets = (draft ?? cube).replace(/\s/g, '').toUpperCase()
    if (!/^[URFDLB]{54}$/.test(facelets)) {
      setError('Enter 54 facelets using only U, R, F, D, L, and B.')
      return
    }
    if (faces.some((face, index) => facelets[9 * index + 4] !== face)) {
      setError('Keep the centers in URFDLB order.')
      return
    }
    setError('')
    setDraft(null)
    onChange(facelets)
  }

  return (
    <section className="editor" aria-labelledby="editor-title">
      <div className="section-label"><h3 id="editor-title">Sticker editor</h3><p>Pick a color, then select a sticker. Centers are fixed.</p></div>
      <div className="face-select">
        <label htmlFor="visible-face">Face to edit</label>
        <select id="visible-face" value={visibleFace} onChange={(event) => setVisibleFace(event.target.value as Face | 'all')}>
          <option value="all">All faces</option>
          {faces.map((face) => <option key={face} value={face}>{faceDetails[face].name} ({face})</option>)}
        </select>
      </div>
      <div className="palette" aria-label="Sticker colors">
        {faces.map((face) => (
          <button
            key={face}
            className="swatch"
            aria-label={faceDetails[face].colorName}
            aria-pressed={color === face}
            style={{ '--swatch': faceDetails[face].color } as CSSProperties}
            onClick={() => setColor(face)}
          >{face}</button>
        ))}
      </div>
      <div className={visibleFace === 'all' ? 'cube-net' : 'cube-net single-face'}>
        {faces.map((face, faceIndex) => (visibleFace === 'all' || visibleFace === face) && (
          <div className="net-face" key={face} style={visibleFace === 'all' ? { gridArea: face } : undefined} role="group" aria-label={faceDetails[face].name}>
            {Array.from({ length: 9 }, (_, sticker) => {
              const index = faceIndex * 9 + sticker
              const stickerFace = cube[index] as Face
              return (
                <button
                  className="net-sticker"
                  key={sticker}
                  disabled={disabled || sticker === 4}
                  aria-label={`${faceDetails[face].name} ${sticker + 1}, ${faceDetails[stickerFace].colorName}`}
                  style={{ '--swatch': faceDetails[stickerFace].color } as CSSProperties}
                  onClick={() => {
                    const next = cube.slice(0, index) + color + cube.slice(index + 1)
                    onChange(next)
                    setDraft(null)
                    setError('')
                  }}
                >{sticker === 4 ? face : ''}</button>
              )
            })}
          </div>
        ))}
      </div>
      <details className="facelet-details">
        <summary>Enter a facelet string</summary>
        <form onSubmit={applyText}>
          <label htmlFor="facelets">Facelets in URFDLB order</label>
          <textarea id="facelets" spellCheck={false} rows={2} value={draft ?? cube} onChange={(event) => { setDraft(event.target.value); setError('') }} />
          {error && <p className="error-banner" role="alert">{error}</p>}
          <button className="button" disabled={disabled} type="submit">Apply facelets</button>
        </form>
      </details>
    </section>
  )
}
