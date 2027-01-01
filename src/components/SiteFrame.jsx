import { Link } from 'react-router-dom'
import { OFFER, PRICE } from '../data/offer'

export const Logo = ({ className = '' }) => <img className={`logo ${className}`} src="/brand/sonari-wordmark.webp" alt="Sonari" width="700" height="231" />

export const Price = () => <p className="price"><strong>{PRICE}</strong> <span>{OFFER}</span></p>

export const Create = ({ className = '' }) => <Link to="/commission" className={`btn btn-gold ${className}`}>Create a Sonari</Link>

export const SiteFooter = () => (
  <footer>
    <div className="container-wide">
      <Logo />
      <p>A Sonari is a song written for one person.</p>
      <p className="links"><Link to="/#what-is-a-sonari">What is a Sonari?</Link><Link to="/#samples">Sample cards</Link><Link to="/commission">Create a Sonari</Link></p>
      <p className="footer-copy">© 2026 Sonari Music Group. A Compass Institute Company. All rights reserved.</p>
    </div>
  </footer>
)
