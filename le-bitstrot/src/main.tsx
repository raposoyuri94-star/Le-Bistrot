import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu, X, Plus, Minus } from 'lucide-react';
import './style.css';

const dishes = {
  Starters: [['French onion soup', 'Slow-cooked onions, rich broth, Gruyère toast', '14'], ['Burrata & winter citrus', 'Blood orange, fennel, basil oil', '17'], ['Steak tartare', 'Hand-cut beef, capers, cornichons, toasted sourdough', '19']],
  Mains: [['Steak frites', 'Bavette steak, peppercorn sauce, golden fries', '32'], ['Roast chicken', 'Herb butter, seasonal vegetables, pan jus', '28'], ['Wild mushroom risotto', 'Arborio rice, aged Parmesan, fresh thyme', '26']],
  Desserts: [['Crème brûlée', 'Vanilla bean custard, caramelised sugar', '11'], ['Chocolate fondant', 'Warm dark chocolate, vanilla ice cream', '13'], ['Pear tarte fine', 'Buttery puff pastry, poached pear, crème fraîche', '12']]
};
const photos = [
  ['terrace', 'Yellow-striped banquettes and tables on the terrace'],
  ['steak-frites', 'Steak frites with salad and red wine'],
  ['cocktails', 'Three colourful drinks with fresh mint'],
  ['brunch', 'Poached eggs on avocado toast with fresh drinks'],
  ['wine-and-lunch', 'A seasonal dish and white wine in the sunshine'],
  ['prints', 'French-inspired prints on the restaurant wall'],
  ['salmon-croissant', 'Salmon croissant with rocket and lemon'],
  ['olive-oil', 'Olive oil and lemons beside the striped banquette'],
  ['sliced-steak', 'Sliced steak with fries'],
  ['wall-art', 'A framed French art poster in warm sunlight'],
  ['table-setting', 'A table being set with yellow-striped napkins'],
  ['steak-and-wine', 'Steak with herb sauce, fries and red wine'],
];
type Course = keyof typeof dishes;
function App() {
  const isGallery = /^\/gallery(?:\.html)?\/?$/.test(window.location.pathname);
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [course, setCourse] = useState<Course>('Mains');
  const [booking, setBooking] = useState(false);
  const [guests, setGuests] = useState(2);
  const [sent, setSent] = useState(false);
  const close = () => { setBooking(false); setSent(false); };
  useEffect(() => {
    if (!booking && selectedPhoto === null) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setBooking(false); setSent(false); setSelectedPhoto(null); }
      if (selectedPhoto !== null && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); setSelectedPhoto(current => current === null ? null : (current + (e.key === 'ArrowRight' ? 1 : -1) + photos.length) % photos.length); }
      if (e.key === 'Tab') {
        const controls = [...document.querySelectorAll<HTMLElement>('.modal button:not(:disabled), .modal input, .modal select')];
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [booking, selectedPhoto !== null]);
  const header = <header><a href="/" className="wordmark"><img className="brand-logo" src="/le-bistrot-logo.png" alt="Le Bistrot - home" width="970" height="943"/></a><nav className={navOpen ? 'open' : ''} aria-label="Main navigation">{[['Our story', '/#story'], ['The menu', '/#menu'], ['Gallery', '/gallery.html'], ['At the table', '/#table']].map(([text, link]) => <a key={link} href={link} aria-current={isGallery && link === '/gallery.html' ? 'page' : undefined} onClick={() => setNavOpen(false)}>{text}</a>)}</nav><button className="book-top" onClick={() => setBooking(true)}>Reserve a table</button><button className="mobile-toggle" aria-label={navOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>{navOpen ? <X/> : <Menu/>}</button></header>;
  return <>
    {isGallery && <div className="gallery-header">{header}</div>}
    {!isGallery && <>
    <section className="hero" id="home">
      <img className="hero-photo" src="/photos/terrace-hero-enhanced.png" fetchPriority="high" decoding="async" width="1672" height="941" alt="Le Bistrot terrace with golden striped seating, greenery and tables ready for guests" />
      <div className="shade" />
      {header}
      <main className="hero-content"><h1>Le Bistrot</h1><p>French cooking, brunch and drinks<br/>on our sunlit terrace.</p><div className="hero-actions"><button className="button ivory" onClick={() => setBooking(true)}>Reserve a table</button><a className="menu-link" href="#menu">View menu</a></div></main>
    </section>
    <section className="welcome" id="story"><p className="small-label">Bienvenue chez nous</p><h2>Welcome to<br/>Le Bistrot.</h2><p className="intro">Steak frites, brunch and a glass of wine. Settle into our yellow-striped terrace for a meal with friends.</p></section>
    <section className="menu-section" id="menu"><div className="menu-image"><img src="/photos/steak-and-wine.png" alt="Sliced steak with herb sauce, fries and a glass of red wine at Le Bistrot"/></div><div className="menu-content"><p className="small-label">From our kitchen</p><h2>Our menu</h2><p>French classics, seasonal plates and desserts.</p><div className="tabs" role="tablist" aria-label="Menu courses">{(Object.keys(dishes) as Course[]).map(c => <button key={c} role="tab" aria-selected={course === c} onClick={() => setCourse(c)}>{c}</button>)}</div><div role="tabpanel" aria-label={course}>{dishes[course].map(([name, desc, price]) => <div className="dish" key={name}><div><h3>{name}</h3><p>{desc}</p></div><span>€{price}</span></div>)}</div><p className="menu-note">An illustrative seasonal menu. Please tell us about any allergies.</p></div></section>
    </>}
    {isGallery && <main className="gallery-section gallery-page" id="gallery"><div className="gallery-heading"><div><h1>Gallery</h1></div><p>The food, the drinks and the terrace.</p></div><div className="photo-grid">{photos.map(([file, alt], index) => <button className="gallery-photo" key={file} aria-label={'Enlarge: ' + alt} onClick={() => setSelectedPhoto(index)}><img src={'/photos/' + file + '.png'} alt={alt} loading="lazy" width="780" height="950"/></button>)}</div><a className="gallery-home-link" href="/">Back to Le Bistrot</a></main>}
    {selectedPhoto !== null && <div className="modal-backdrop" onClick={() => setSelectedPhoto(null)}><section className="modal photo-modal" role="dialog" aria-modal="true" aria-label="Photo gallery" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Close photo" onClick={() => setSelectedPhoto(null)}><X/></button><img src={'/photos/' + photos[selectedPhoto][0] + '.png'} alt={photos[selectedPhoto][1]}/><div className="photo-controls"><button onClick={() => setSelectedPhoto((selectedPhoto + photos.length - 1) % photos.length)}>Previous</button><p>{photos[selectedPhoto][1]}<span>{selectedPhoto + 1} / {photos.length}</span></p><button onClick={() => setSelectedPhoto((selectedPhoto + 1) % photos.length)}>Next</button></div></section></div>}
    {!isGallery && <section className="table-section" id="table"><h2>Join us at the table.</h2><p>Plan your next lunch or dinner at Le Bistrot.</p><button className="button olive" onClick={() => setBooking(true)}>Reserve a table</button></section>}
    <footer><a className="wordmark" href="/"><img className="brand-logo" src="/le-bistrot-logo.png" alt="Le Bistrot - home" width="970" height="943"/></a><p>Le Bistrot</p><span>Restaurant concept · Menu and reservations are a demo.</span></footer>
    {booking && <div className="modal-backdrop" onClick={close}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="booking-title" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Close reservation form" onClick={close}><X/></button>{sent ? <><h2 id="booking-title">À bientôt.</h2><p>Your sample enquiry is ready. This demo doesn’t send a reservation or hold a table.</p><button className="button olive" onClick={close}>Back to the bistro</button></> : <><h2 id="booking-title">A table for you.</h2><p>Explore our reservation form. No booking will be sent.</p><form onSubmit={e => {e.preventDefault(); setSent(true);}}><label>Your name<input required name="name" autoComplete="name" placeholder="Full name"/></label><label>Email address<input required type="email" name="email" autoComplete="email" placeholder="you@example.com"/></label><div className="form-row"><label>Date<input required type="date" min={new Date().toLocaleDateString('en-CA')}/></label><label>Time<select defaultValue="19:00">{['12:00','12:30','13:00','18:00','18:30','19:00','19:30','20:00','20:30'].map(t => <option key={t}>{t}</option>)}</select></label></div><div className="guest-picker"><span>Guests</span><div><button type="button" disabled={guests <= 1} aria-label="Fewer guests" onClick={() => setGuests(guests-1)}><Minus size={16}/></button><output>{guests}</output><button type="button" disabled={guests >= 8} aria-label="More guests" onClick={() => setGuests(guests+1)}><Plus size={16}/></button></div></div><button className="button olive" type="submit">Preview reservation enquiry</button></form></>}</section></div>}
  </>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
