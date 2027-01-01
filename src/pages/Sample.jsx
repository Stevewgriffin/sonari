import { Link, useParams } from 'react-router-dom'
import { Create, Logo, Price, SiteFooter } from '../components/SiteFrame'
import SampleCover from '../components/SampleCover'
import { SAMPLES, stillToCome } from '../data/samples'
import { usePageMeta } from '../utils/pageMeta'
import '../home.css'

const list = new Intl.ListFormat('en', { type: 'conjunction' })
const paragraphs = (text) => text.split('\n\n').map((part) => <p key={part}>{part}</p>)

export default function Sample() {
  const { slug } = useParams()
  const sample = SAMPLES.find((item) => item.slug === slug)
  usePageMeta(sample ? `${sample.title}: a sample Sonari Song Card` : 'Sample not found | Sonari', 'A sample Sonari Song Card. A Sonari is a song written for one person.', false)

  if (!sample) {
    return (
      <div className="home">
        <main className="container-wide lost"><h1>We don’t have that sample</h1><p>The address may have changed.</p><Link to="/#samples" className="btn btn-gold">See the sample cards</Link></main>
      </div>
    )
  }
  const { title, recipient, occasion, greeting, lyrics, audio, provisional } = sample
  const missing = stillToCome(sample)
  const others = SAMPLES.filter((item) => item !== sample)

  return (
    <div className="home">
      <p className="sample-bar"><Link to="/#samples">Back to all samples</Link><span>Sample card{missing.length > 0 && `. Still to come: ${list.format(missing)}`}</span></p>
      <main>
        <div className="page-brand"><Link to="/"><Logo /></Link></div>
        <article className="sample">
          <div className="sample-cover"><SampleCover sample={sample} large /></div>
          <div className="sample-inside">
            <h1>{title}</h1>
            <p className="for">{occasion}. A song for {recipient}.</p>
            <section className="sample-greeting" aria-label="Greeting">
              <h2>{greeting.heading}</h2>
              {paragraphs(greeting.message)}
              <p className="sign">{greeting.from}</p>
            </section>
            <section>
              <h2>Listen</h2>
              {audio ? <audio controls preload="none" src={audio.src} aria-label={`Listen to ${title}`} /> : <p>The recording for this sample has not been added yet. On a finished card, the song plays here.</p>}
            </section>
            <section>
              <h2>The words</h2>
              {lyrics ? <div className="verses">{paragraphs(lyrics)}</div> : <p>The lyrics are not shown in this sample. On a finished card, they are printed here in full.</p>}
            </section>
            {provisional && <p className="small">The title and greeting on this sample are placeholders, written to show how a card looks.</p>}
          </div>
        </article>

        <section className="tinted">
          <div className="container-wide">
            <h2>Create one for someone</h2>
            <Price />
            <Create />
            <ul className="other-samples">{others.map((item) => <li key={item.slug}><Link to={`/samples/${item.slug}`}>{item.title}</Link> {item.occasion}</li>)}</ul>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
