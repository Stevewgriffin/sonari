import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/SiteFrame'
import { OFFER, PRICE } from '../data/offer'
import { usePageMeta } from '../utils/pageMeta'
import StepRecipient from '../components/IntakeForm/StepRecipient'
import StepCharacter from '../components/IntakeForm/StepCharacter'
import StepMoments from '../components/IntakeForm/StepMoments'
import StepSound from '../components/IntakeForm/StepSound'
import StepGift from '../components/IntakeForm/StepGift'

const STEP_TITLES = [
  'The Recipient',
  'Who They Are',
  'The Moments That Matter',
  'The Sound',
  'The Gift',
]

const INITIAL = {
  // Step 1 — The Recipient
  recipientName: '',
  pronunciation: '',
  relationship: '',
  gender: '',
  birthDecade: '',
  birthDate: '',
  occasion: '',
  // Step 2 — Who They Are
  atBest: '',
  driver: '',
  secondaryDriver: '',
  pressureResponse: '',
  recognition: '',
  hardTimes: '',
  signature: '',
  // Step 3 — The Moments
  memory: '',
  hardSeason: '',
  gratitude: '',
  // Step 4 — The Sound
  vocalStyle: '',
  vocalGender: '', // 'f' or 'm' — which column the buyer picked the voice from
  genre: '',
  tempo: '',
  // Step 5 — The Gift
  feeling: '',
  personalMessage: '',
  extras: '',
  senderName: '',
  email: '',
}

function getMissing(step, data) {
  const m = []
  switch (step) {
    case 0:
      if (!data.recipientName.trim()) m.push("recipient's name")
      if (!data.relationship) m.push('relationship')
      if (!data.gender) m.push("recipient's gender")
      if (!data.birthDecade) m.push('birth decade')
      if (!data.occasion) m.push('occasion')
      break
    case 1:
      if (!data.atBest.trim()) m.push('what they do at their best')
      if (!data.driver) m.push('what drives them')
      if (!data.signature.trim()) m.push("something that's unmistakably them")
      break
    case 2:
      if (!data.memory.trim()) m.push('a shared moment')
      if (!data.gratitude.trim()) m.push('something you want them to know you noticed')
      break
    case 3:
      if (!data.vocalStyle) m.push('vocal style')
      if (!data.genre.trim()) m.push('genre or style')
      if (!data.tempo) m.push('tempo')
      break
    case 4:
      if (!data.feeling) m.push('what you want them to feel')
      if (!data.senderName.trim()) m.push('your name')
      if (!data.email || !data.email.includes('@')) m.push('a valid email')
      break
  }
  return m
}

// Identifies one submission, so sending it again can't create a second order.
// Cleared whenever the answers change. Built from getRandomValues because
// crypto.randomUUID is missing on pages served without HTTPS.
const SUBMISSION_KEY = 'sonari-submission'
function getSubmissionId() {
  let id = localStorage.getItem(SUBMISSION_KEY)
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
    localStorage.setItem(SUBMISSION_KEY, id)
  }
  return id
}

export default function Commission() {
  const navigate = useNavigate()
  usePageMeta('Create a Sonari: A Song Written for One Person', `Tell us their story. ${OFFER} ${PRICE}.`)
  const [step, setStep] = useState(() => {
    const saved = localStorage.getItem('sonari-step')
    return saved ? parseInt(saved, 10) : 0
  })
  const [data, setData] = useState(() => {
    const saved = localStorage.getItem('sonari-data')
    try { return saved ? { ...INITIAL, ...JSON.parse(saved) } : INITIAL } catch { return INITIAL }
  })
  const [showMissing, setShowMissing] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  // How this site takes orders. The server decides again when the form is sent.
  const [mode, setMode] = useState(null)
  useEffect(() => {
    fetch('/api/checkout').then((res) => res.json()).then((data) => setMode(data.mode)).catch(() => {})
  }, [])
  const paying = mode === 'test' || mode === 'live'

  useEffect(() => {
    localStorage.setItem('sonari-step', step)
  }, [step])

  useEffect(() => {
    localStorage.setItem('sonari-data', JSON.stringify(data))
  }, [data])

  const update = (fields) => { setData(prev => ({ ...prev, ...fields })); setShowMissing(false); setSubmitError(null); localStorage.removeItem(SUBMISSION_KEY) }

  const missing = getMissing(step, data)
  const canAdvance = missing.length === 0

  const next = () => {
    if (step >= 4) return
    if (!canAdvance) { setShowMissing(true); return }
    setShowMissing(false)
    setStep(s => s + 1)
    window.scrollTo(0, 0)
  }
  const prev = () => { if (step > 0) { setStep(s => s - 1); setShowMissing(false); window.scrollTo(0, 0) } }
  const resetForm = () => { if (confirm('Clear all your answers and start over?')) { setStep(0); setData(INITIAL); setShowMissing(false); setSubmitError(null); localStorage.removeItem(SUBMISSION_KEY); localStorage.removeItem('sonari-step'); localStorage.removeItem('sonari-data'); window.scrollTo(0, 0) } }

  const handleSubmit = async () => {
    if (!canAdvance) { setShowMissing(true); return }
    if (submitting || submitted) return
    setSubmitting(true)
    setSubmitError(null)
    const order = { ...data, submissionId: getSubmissionId(), submittedAt: new Date().toISOString() }
    // The server answers as soon as the order is stored; lyrics and emails
    // continue in the background. Answers are kept until that is confirmed.
    try {
      const res = await fetch('/api/submit-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(order),
        keepalive: true,
      })
      const result = await res.json()
      if (result.code === 'closed') {
        setSubmitError(result.error)
        setSubmitting(false)
        return
      }
      if (!res.ok || !result.ok) throw new Error(`HTTP ${res.status}`)
      // Saved, not paid. The answers stay here until the order is, in case they change.
      if (result.next) return navigate(result.next)
    } catch (err) {
      console.error('Submit error:', err)
      setSubmitError("We couldn't confirm your request was saved. Your answers are still here, so please try again.")
      setSubmitting(false)
      return
    }
    setSubmitted(true)
    setSubmitting(false)
    localStorage.removeItem('sonari-step')
    localStorage.removeItem('sonari-data')
    localStorage.removeItem(SUBMISSION_KEY)
    window.scrollTo(0, 0)
  }

  if (submitted) {
    return (
      <div style={{ minHeight: '100vh', paddingTop: 20 }}>
        <div className="container">
          <div className="form-header">
            <Logo />
          </div>
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: 16 }}>♪</div>
            <h1 style={{ fontFamily: 'var(--serif)', fontSize: '2rem', marginBottom: 12 }}>You're in the beta.</h1>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 8 }}>
              We received your song brief for <strong>{data.recipientName}</strong>.
            </p>
            <p style={{ color: 'var(--cream-muted)', marginBottom: 32 }}>
              We'll be in touch at <strong>{data.email}</strong> when your Sonari is ready.
            </p>
            <div style={{ background: 'var(--gold-faint)', borderRadius: 12, padding: '20px 24px', maxWidth: 400, margin: '0 auto 32px', textAlign: 'left' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--cream-dim)', margin: 0, lineHeight: 1.7 }}>
                <strong>What happens next:</strong><br />
                Our team will use your brief to create a one-of-a-kind song for {data.recipientName}.
                Once it's ready, you'll receive a link to your personalized song and digital card.
              </p>
            </div>
            <button className="btn btn-outline" onClick={() => navigate('/')}>Back to Home</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', paddingTop: 20 }}>
      <div className="container">
        {/* Header */}
        <div className="form-header">
          <Logo />
          <h1>{STEP_TITLES[step]}</h1>
          <div className="subtitle">Step {step + 1} of 5</div>
        </div>

        <div className="offer">
          <strong>{PRICE}</strong>
          <p>{OFFER} You are not charged when you send this form.{paying && ' You review your order and pay on the next page.'}</p>
        </div>

        {mode === 'closed' && <p className="missing-hint" role="status">We are not taking orders just yet. You can fill in the form, and your answers are saved in this browser.</p>}

        {/* Progress dots */}
        <div className="step-progress">
          {[0, 1, 2, 3, 4].map(i => (
            <div
              key={i}
              className={`step-dot${i === step ? ' active' : ''}${i < step ? ' done' : ''}`}
            />
          ))}
        </div>

        {/* Step content */}
        {step === 0 && <StepRecipient data={data} onChange={update} />}
        {step === 1 && <StepCharacter data={data} onChange={update} />}
        {step === 2 && <StepMoments data={data} onChange={update} />}
        {step === 3 && <StepSound data={data} onChange={update} />}
        {step === 4 && <StepGift data={data} onChange={update} beta={mode === 'beta'} />}

        {/* Missing fields hint */}
        {showMissing && missing.length > 0 && (
          <div className="missing-hint">
            Please complete: {missing.join(', ')}
          </div>
        )}

        {submitError && (
          <div className="missing-hint" role="alert">
            {submitError}
          </div>
        )}

        {/* Navigation */}
        <div className="btn-row">
          {step === 0 ? (
            <button className="btn btn-outline" onClick={() => navigate('/')}>Back to Home</button>
          ) : (
            <button className="btn btn-outline" onClick={prev}>Back One Step</button>
          )}

          {step < 4 ? (
            <button className="btn btn-gold" onClick={next}>
              Continue
            </button>
          ) : (
            <button className="btn btn-gold" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Sending…' : paying ? 'Review My Order' : mode === 'closed' ? 'Send My Order' : 'Request My Sonari (Beta)'}
            </button>
          )}
        </div>

        {step > 0 && (
          <div style={{ textAlign: 'center', marginTop: 12 }}>
            <button
              className="btn-text"
              onClick={resetForm}
              style={{ fontSize: '0.85rem', color: 'var(--cream-muted)', cursor: 'pointer', border: 'none', background: 'none', textDecoration: 'underline' }}
            >
              Start over
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
