import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Logo } from '../components/SiteFrame'
import { OFFER, PRICE } from '../data/offer'
import { usePageMeta } from '../utils/pageMeta'
import '../home.css'

const LABELS = {
  recipientName: 'This song is for', pronunciation: 'Name pronunciation', relationship: 'Your relationship', gender: 'Gender', occasion: 'Occasion', birthDecade: 'Born in the', birthDate: 'Birth date',
  atBest: 'At their best', driver: 'What gives them energy', secondaryDriver: 'What else matters', pressureResponse: 'When plans change', recognition: 'Words that mean most', hardTimes: 'In hard times', signature: 'Unmistakably them',
  memory: 'A shared moment', hardSeason: 'A hard season', gratitude: 'What you want them to know',
  vocalStyle: 'Voice', vocalGender: 'Singer', genre: 'Style of music', tempo: 'Pace', feeling: 'How it should feel', personalMessage: 'What you most want to say', extras: 'Anything else', senderName: 'From', email: 'Your email',
}
const GENDER_WORDS = { f: 'Female', m: 'Male' }
const DRIVER_WORDS = { ambition: 'Purpose and progress', approval: 'Relationships and belonging', appetite: 'Experiences and memories' }
const WORDS = { driver: DRIVER_WORDS, secondaryDriver: DRIVER_WORDS, gender: GENDER_WORDS, vocalGender: GENDER_WORDS }

// /order/example shows this page to anyone, with made-up answers and no server.
const EXAMPLE = {
  state: 'pending', paid: false, mode: 'example', recipientName: 'Robin', occasion: 'Retirement',
  answers: { recipientName: 'Robin', relationship: 'Colleague', gender: 'f', occasion: 'Retirement', birthDecade: '1960s', atBest: 'Explaining hard things simply', driver: 'approval', secondaryDriver: 'ambition', recognition: 'You matter to us more than you know.', personalMessage: 'You never gave up on us, and we will never forget that.', signature: 'A pencil behind one ear', memory: 'The night we finished the model by torchlight', gratitude: 'You made all of us better at this', vocalStyle: 'Folk & Acoustic Storyteller', genre: 'Acoustic folk', tempo: 'Warm and tender', feeling: 'Celebrated and honored', senderName: 'The whole team', email: 'you@example.com' },
}
const EXAMPLE_PAID = { ...EXAMPLE, state: 'paid', paid: true, stage: 'creating', reference: 'SC-20270101-0001', paidAt: '2027-01-01T18:00:00.000Z' }

const STAGES = [['creating', 'We write the words and produce the song'], ['reviewing', 'We review the song and make your card'], ['finishing', 'Your card is approved, and we send it to you']]

const ask = async (body) => {
  const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status })
  return data
}

function Review({ order, token, trouble, onPay, busy }) {
  const { answers } = order
  return (
    <>
      <h1>Review your order</h1>
      <p>Please check the names and details. They go into the song just as you wrote them.</p>
      <div className="order-grid">
        <section style={{ padding: 0 }} aria-label="Your answers">
          <h2>Your answers</h2>
          <dl className="answers">
            {Object.entries(LABELS).filter(([name]) => answers[name]).map(([name, label]) => (
              <div key={name}><dt>{label}</dt><dd>{WORDS[name]?.[answers[name]] ?? String(answers[name])}</dd></div>
            ))}
          </dl>
          <Link to="/commission">Change my answers</Link>
        </section>
        <section className="pay" aria-label="Payment">
          <h2>Sonari Song Card</h2>
          <p>{OFFER}</p>
          <p className="total"><strong>Total</strong> <strong>{PRICE}</strong></p>
          {trouble && <p className="trouble" role="alert">{trouble}</p>}
          <button className="btn btn-gold" onClick={onPay} disabled={busy || !token}>{busy ? 'Opening secure payment…' : order.state === 'failed' ? 'Try the payment again' : 'Continue to payment'}</button>
          <p className="small">You pay on Stripe’s secure page. Sonari never sees or stores your card number. Work on the song starts once Stripe confirms the payment. Taxes may apply where required.</p>
        </section>
      </div>
    </>
  )
}

function Confirmed({ order }) {
  const at = STAGES.findIndex(([name]) => name === order.stage)
  return (
    <>
      <h1>Your payment is confirmed</h1>
      <p>Thank you. We are making a Sonari for {order.recipientName}.</p>
      {order.stage ? (
        <ol className="progress">
          <li className="done">Payment confirmed</li>
          {STAGES.map(([name, text], i) => <li key={name} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{text}</li>)}
        </ol>
      ) : <p className="notice">Work on this order is paused because its payment is being reviewed.</p>}
      <dl className="answers" style={{ maxWidth: 560 }}>
        {order.reference && <div><dt>Order</dt><dd>{order.reference}</dd></div>}
        <div><dt>Paid</dt><dd>{PRICE} on {new Date(order.paidAt).toLocaleDateString('en-US', { dateStyle: 'long' })}</dd></div>
        <div><dt>Occasion</dt><dd>{order.occasion}</dd></div>
      </dl>
      <p>Keep this page’s address to check on your order. It is private to you.</p>
    </>
  )
}

export default function Order() {
  const { token } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const outcome = params.get('payment')
  const example = token === 'example'
  const [order, setOrder] = useState(example ? (outcome === 'returned' ? EXAMPLE_PAID : EXAMPLE) : null)
  const [error, setError] = useState(null)
  const [trouble, setTrouble] = useState(outcome === 'canceled' ? 'You left the payment page, so nothing was charged. Your order is saved.' : null)
  const [busy, setBusy] = useState(false)
  // Back from Stripe, or already paid there: wait for proof instead of assuming it
  const [waiting, setWaiting] = useState(outcome === 'returned' && !example)
  const [slow, setSlow] = useState(false)
  usePageMeta('Your order | Sonari', 'Your Sonari order.', false)

  const load = useCallback((returned) => ask({ token, action: 'view', returned }).then((data) => { setOrder(data.order); setError(null); return data.order }), [token])

  useEffect(() => {
    if (example) return
    let tries = 0
    let timer
    let gone = false
    const look = () => load(waiting).then((now) => {
      if (gone || !waiting) return
      if (now.state !== 'pending') return setWaiting(false)
      if (++tries >= 10) return setSlow(true)
      timer = setTimeout(look, 3000)
    }).catch((err) => { if (!gone) setError(err.message) })
    look()
    return () => { gone = true; clearTimeout(timer) }
  }, [example, load, waiting])

  // The form can be emptied once this order is really paid
  useEffect(() => {
    if (example || !order?.paid) return
    for (const name of ['sonari-step', 'sonari-data', 'sonari-submission']) localStorage.removeItem(name)
  }, [example, order])

  // Coming back with the browser's Back button can show this page as it was left
  useEffect(() => {
    const shown = (event) => { if (event.persisted) { setBusy(false); if (!example) load(true).catch(() => {}) } }
    window.addEventListener('pageshow', shown)
    return () => window.removeEventListener('pageshow', shown)
  }, [example, load])

  const pay = async () => {
    if (busy) return
    setBusy(true)
    setTrouble(null)
    try {
      const data = await ask({ token, action: 'pay' })
      if (data.url) return window.location.assign(data.url)
      setOrder(data.order)
      if (!data.order.paid) { setSlow(false); setWaiting(true) }
    } catch (err) {
      setTrouble(err.message)
      load(false).catch(() => {})
    }
    setBusy(false)
  }

  let content
  if (error && !order) content = <><h1>We couldn’t open this order</h1><p>{error}</p><p style={{ marginTop: 28 }}><button className="btn btn-gold" onClick={() => navigate('/')}>Go to the home page</button></p></>
  else if (!order) content = <p role="status">Opening your order…</p>
  else if (order.paid) content = <Confirmed order={order} />
  else if (order.state === 'refunded' || order.state === 'disputed') content = <><h1>This order is closed</h1><p>Its payment was {order.state}, so no song is being made.</p></>
  else if (waiting) content = <><h1>Checking your payment</h1><p role="status">{slow ? 'Stripe has not confirmed this payment yet. Some payments take longer. You do not need to pay again: keep this page’s address and look again later.' : 'This usually takes a few seconds. Please don’t pay again.'}</p>{slow && <p style={{ marginTop: 28 }}><button className="btn btn-gold" onClick={() => { setSlow(false); setWaiting(false); setTimeout(() => setWaiting(true)) }}>Check again</button></p>}</>
  else content = <Review order={order} token={example ? null : token} busy={busy} onPay={pay} trouble={trouble ?? (order.state === 'failed' ? 'Your last payment did not go through, so nothing was paid. You can try again with the same order.' : null)} />

  return (
    <div className="home">
      <main className="order-page">
        <div className="container-wide">
          <Logo />
          {example && <p className="notice">This is an example with made-up details. Nothing can be paid here.</p>}
          {order?.mode === 'test' && <p className="notice">Test mode. No real money is taken, and only Stripe’s test cards work.</p>}
          {content}
        </div>
      </main>
    </div>
  )
}
