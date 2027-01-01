import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Create, Logo, Price, SiteFooter } from '../components/SiteFrame'
import SampleCover from '../components/SampleCover'
import { SAMPLES } from '../data/samples'
import { usePageMeta } from '../utils/pageMeta'
import '../home.css'

const OCCASIONS = ['Birthday', 'Graduation', 'Retirement', 'Professional recognition', 'Wedding', 'Anniversary', 'Valentine’s Day', 'Mother’s Day', 'Father’s Day', 'A tribute or memorial', 'Just because']

export default function Home() {
  const { hash } = useLocation()
  usePageMeta('Sonari: A Song Written for One Person', 'A Sonari is an original song written for one person, given with a digital Song Card. Celebrate a life, honor an achievement, remember someone or mark a moment.')

  // A link such as /#what-is-a-sonari opens before this page exists, so the
  // browser can't find its place by itself. Fonts move the page once more.
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1))
    if (!target) return
    let moved = false
    const stop = () => { moved = true }
    const go = () => { if (!moved) target.scrollIntoView({ behavior: 'instant' }) }
    for (const event of ['wheel', 'touchstart', 'keydown']) window.addEventListener(event, stop, { once: true, passive: true })
    go()
    document.fonts?.ready.then(go)
    return () => { stop(); for (const event of ['wheel', 'touchstart', 'keydown']) window.removeEventListener(event, stop) }
  }, [hash])

  return (
    <div className="home">
      <nav className="nav" aria-label="Main">
        <Link to="/" className="nav-brand"><Logo /></Link>
        <ul className="nav-links">
          <li><a href="#what-is-a-sonari">What is a Sonari?</a></li>
          <li><a href="#samples">Samples</a></li>
          <li><a href="#name">The name</a></li>
          <li><a href="#how">How it works</a></li>
          <li><a href="#occasions">Occasions</a></li>
        </ul>
        <Create />
      </nav>

      <main>
        <section className="opening">
          <div className="container-wide">
            <div>
              <h1>A song written for one person.</h1>
              <p className="knows">The sound that knows you.</p>
              <p className="lead">Celebrate a life. Honor an achievement. Remember someone. Mark a moment. Tell us their story, and we turn it into a song of their own.</p>
              <Price />
              <div className="actions">
                <Create />
                <a href="#samples">See sample cards</a>
              </div>
            </div>
            <div className="stack" aria-hidden="true">
              <SampleCover sample={SAMPLES[2]} />
              <SampleCover sample={SAMPLES[1]} />
              <SampleCover sample={SAMPLES[0]} large />
            </div>
          </div>
        </section>

        <section id="what-is-a-sonari">
          <div className="container-wide meaning">
            <h2>What is a Sonari?</h2>
            <div>
              <p className="large">A Sonari is a song written for one person. It is not simply a song about them. It is rooted in who they are.</p>
              <p>Most songs are written for everyone, so that anyone can find themselves in the words. A Sonari begins with one life: the memories only a few people share, the way they show up for people, the thing they should hear said out loud.</p>
              <p>Then it is written, sung and given to the one person it belongs to.</p>
            </div>
          </div>
        </section>

        <section id="samples" className="tinted">
          <div className="container-wide">
            <h2>Experience a Sonari</h2>
            <p style={{ marginTop: 20 }}>Four sample cards, for four very different moments. Open one to see how it reads. Photos and recordings are still being added.</p>
            <ul className="gallery">
              {SAMPLES.map((sample) => (
                <li key={sample.slug}>
                  <Link to={`/samples/${sample.slug}`}>
                    <SampleCover sample={sample} />
                    <h3>{sample.title}</h3>
                    <p>{sample.occasion}</p>
                    <span className="small">{sample.audio ? 'Open and listen' : 'Open sample. Audio not added yet'}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Price />
            <Create />
          </div>
        </section>

        <section id="name" className="word">
          <div className="container-wide">
            <h2>Why we call it Sonari</h2>
            <p className="said" role="img" aria-label="Sonari, said so-NAR-ee"><span>so·</span><b>NAR</b><span>·ee</span></p>
            <dl>
              <div>
                <dt>Son</dt>
                <dd>Inspired by the Latin <i lang="la">sonare</i>: to sound, to resonate, to ring true.</dd>
              </div>
              <div>
                <dt>Ari</dt>
                <dd>Inspired by the Italian <i lang="it">aria</i>, a song for a single voice, and by ideas of excellence, of things fitting together, of art and harmony.</dd>
              </div>
            </dl>
            <p className="sum">Put together: a sound that rings true, and fits the one person it was made for.</p>
            <p className="note">Steve, who created Sonari, coined the word. These roots are what inspired it, not a dictionary history.</p>
          </div>
        </section>

        <section id="drivers">
          <div className="container-wide">
            <h2>It starts with who they are</h2>
            <p style={{ marginTop: 20 }}>We ask for their story, their personality, and what moves them through life. Most people have some of all three of these. One often leads.</p>
            <ul className="drives">
              <li className="ambition"><h3>Ambition</h3><p className="to">Purpose and momentum</p><p>They are always building toward something, and they rarely coast.</p></li>
              <li className="approval"><h3>Approval</h3><p className="to">Relationships and belonging</p><p>They hold people together, and they notice who is missing.</p></li>
              <li className="appetite"><h3>Appetite</h3><p className="to">Experiences and memories</p><p>They say yes to the trip, the table and the long way home.</p></li>
            </ul>
            <p>What you tell us shapes what the song says. It is a way of listening to you, not a test or a diagnosis.</p>
          </div>
        </section>

        <section id="music" className="tinted">
          <div className="container-wide meaning">
            <h2>In the music they grew up with</h2>
            <div>
              <p>The songs from someone’s younger years can bring a whole time back. When they were born helps us choose a musical era to draw from, and you can tell us the style, the voice and the pace you have in mind.</p>
              <p>It is a guide, not a science. You know what they love.</p>
            </div>
          </div>
        </section>

        <section id="how">
          <div className="container-wide">
            <h2>How it works</h2>
            <ol className="steps">
              <li><div><h3>Tell us their story</h3><p>Answer a few warm questions about who they are, what you have shared, and what you want them to feel.</p></div></li>
              <li><div><h3>We write and produce the song</h3><p>Your answers become personal lyrics, then a finished recording in a style that suits them.</p></div></li>
              <li><div><h3>It is reviewed</h3><p>We check the words, the names and the recording before anything is delivered.</p></div></li>
              <li><div><h3>You give it with a digital card</h3><p>The Sonari Song Card holds a cover picture, your greeting, the song and its words, all behind one private link.</p></div></li>
            </ol>
          </div>
        </section>

        <section id="card" className="tinted">
          <div className="container-wide meaning">
            <h2>The Sonari Song Card</h2>
            <div>
              <p>The card opens like any web page, on a phone or a computer. Send its link by text or email, or show it to them in person.</p>
              <p>It can come from one person or from several. Three sisters, a whole team, or everyone at the table can sign the same card.</p>
              <p>Playing the song needs an internet connection. When a card offers an MP3 download, the downloaded song can be played offline.</p>
            </div>
          </div>
        </section>

        <section id="occasions">
          <div className="container-wide">
            <h2>For the days that matter</h2>
            <ul className="times">{OCCASIONS.map((name) => <li key={name}>{name}</li>)}</ul>
            <p>There does not have to be a date on the calendar. Wanting them to know is reason enough.</p>
            <p style={{ marginTop: 14 }}>For an anniversary or Valentine’s Day, it can say “I love you” in words only you could have given it.</p>
          </div>
        </section>

        <section className="tinted closing">
          <div className="container-wide">
            <h2>Who would you have a song written for?</h2>
            <p>Start with their name. The questions take it from there.</p>
            <Create />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
