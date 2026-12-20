import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import useScrollSequence from './useScrollSequence.js'
import { cut } from './scrollStore.js'
import './App.css'

const WatchScene = lazy(() => import('./components/WatchScene.jsx'))

// The header links lead to chapters of the scroll sequence. Each has a mark at
// the scroll position (0..1) where its chapter is fully shown, so they are
// ordinary in-page links and the camera eases there by itself. Boutique has no
// destination yet, so it is plain text.
const NAV_LINKS = [
  { label: 'Collections', id: 'collections', at: 1 }, // IV — The Complete Watch
  { label: 'Craft', id: 'craft', at: 0.36 }, // II — Precision
  { label: 'Maison', id: 'maison', at: 0 }, // the opening
]

const CHAPTERS = [
  {
    id: 'precision',
    eyebrow: 'II — Precision',
    title: 'Measured to the line',
    text: 'Roman numerals, tapered hands and a polished case, each drawn with restraint.',
  },
  {
    id: 'movement',
    eyebrow: 'III — Mechanical Soul',
    title: 'A heart in plain sight',
    text: 'The open-worked dial leaves the movement on view: bridges, wheels and jewels.',
  },
  {
    id: 'complete',
    eyebrow: 'IV — The Complete Watch',
    title: 'Made to be kept',
    text: 'Steel, leather and an automatic movement, composed as one.',
  },
]

export default function App() {
  const [ready, setReady] = useState(false)
  const handleReady = useCallback(() => setReady(true), [])
  const story = useRef(null)
  useScrollSequence(story)

  // A link opened from elsewhere (/#craft): the mark only exists once React has
  // rendered, after the browser already looked for it. Reloads and history keep
  // the browser's own scroll position.
  useEffect(() => {
    const [entry] = performance.getEntriesByType('navigation')
    if (entry?.type !== 'navigate') return
    const link = NAV_LINKS.find(({ id }) => location.hash === `#${id}`)
    if (!link) return
    cut()
    document.getElementById(link.id).scrollIntoView()
  }, [])

  return (
    <div className={`page${ready ? ' is-ready' : ''}`}>
      <header className="nav">
        <nav className="nav__links" aria-label="Primary">
          {NAV_LINKS.map(({ label, id }) => (
            <a key={id} href={`#${id}`} onClick={cut}>
              {label}
            </a>
          ))}
        </nav>
        <a className="nav__brand" href="/" aria-label="CHRONO home">
          CHRONO
        </a>
        <span className="nav__cta">Boutique</span>
      </header>

      <main className="story" ref={story}>
        {NAV_LINKS.map(({ id, at }) => (
          <span
            key={id}
            id={id}
            className="story__mark"
            style={{ top: `calc(${at} * (100% - 100vh))` }}
          />
        ))}
        <div className="hero">
          <div className="intro-layer">
            <h1 className="hero__title" aria-label="Timeless by Design">
              <span className="hero__line">Timeless</span>
              <span className="hero__line hero__line--accent">by Design</span>
            </h1>

            <div className="hero__meta">
              <p className="hero__eyebrow">Ref. 01 — Calibre Héritage</p>
              <p className="hero__text">
                Precision forged in steel and sapphire. A quiet statement of
                craft, measured not in seconds, but in generations.
              </p>
            </div>

            <div className="scroll" aria-hidden="true">
              <span className="scroll__label">Scroll</span>
              <span className="scroll__line" />
            </div>
          </div>

          <div className="hero__stage">
            <Suspense fallback={null}>
              <WatchScene onReady={handleReady} />
            </Suspense>
            <div className="loader" aria-hidden={ready}>
              <span className="loader__ring" />
              <span className="loader__label">Calibrating</span>
            </div>
          </div>

          <div className="veil veil--top" aria-hidden="true" />
          <div className="veil veil--text" aria-hidden="true" />

          {CHAPTERS.map(({ id, eyebrow, title, text }) => (
            <section key={id} className={`chapter chapter--${id}`}>
              <p className="hero__eyebrow">{eyebrow}</p>
              <h2 className="chapter__title">{title}</h2>
              <p className="hero__text">{text}</p>
            </section>
          ))}
        </div>
        <a className="credits-link" href="/credits.html">
          Credits
        </a>
      </main>
    </div>
  )
}
