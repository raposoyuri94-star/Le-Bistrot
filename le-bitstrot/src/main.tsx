import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu, X, Plus, Minus } from 'lucide-react';
import './style.css';

const dishes = {
  Entradas: [['Sopa de cebola', 'Cebola cozinhada lentamente, caldo e tosta de Gruyère', '14'], ['Burrata e citrinos', 'Laranja sanguínea, funcho e azeite de manjericão', '17'], ['Tártaro de novilho', 'Novilho cortado à mão, alcaparras, cornichons e pão de fermentação natural', '19']],
  'Pratos principais': [['Bife com batatas fritas', 'Bife de fraldinha, molho de pimenta e batatas fritas', '32'], ['Frango assado', 'Manteiga de ervas, legumes da estação e molho do assado', '28'], ['Risoto de cogumelos', 'Arroz arbório, parmesão curado e tomilho fresco', '26']],
  Sobremesas: [['Crème brûlée', 'Creme de baunilha com açúcar caramelizado', '11'], ['Fondant de chocolate', 'Chocolate negro quente e gelado de baunilha', '13'], ['Tarte fina de pera', 'Massa folhada, pera escalfada e crème fraîche', '12']]
};
const photos = [
  ['terrace', 'Bancos às riscas amarelas e mesas na esplanada'],
  ['steak-frites', 'Bife com batatas fritas, salada e vinho tinto'],
  ['cocktails', 'Três bebidas coloridas com hortelã fresca'],
  ['brunch', 'Ovos escalfados sobre tostas de abacate e bebidas frescas'],
  ['wine-and-lunch', 'Prato da estação e vinho branco ao sol'],
  ['prints', 'Ilustrações de inspiração francesa na parede do restaurante'],
  ['salmon-croissant', 'Croissant de salmão com rúcula e limão'],
  ['olive-oil', 'Azeite e limões junto ao banco às riscas'],
  ['sliced-steak', 'Bife fatiado com batatas fritas'],
  ['wall-art', 'Cartaz de arte francesa emoldurado à luz do sol'],
  ['table-setting', 'Mesa a ser posta com guardanapos às riscas amarelas'],
  ['steak-and-wine', 'Bife com molho de ervas, batatas fritas e vinho tinto'],
];
type Course = keyof typeof dishes;
const formatPrice = (price: string) => new Intl.NumberFormat('pt-MZ', {
  style: 'currency', currency: 'MZN', currencyDisplay: 'code',
  minimumFractionDigits: 0, maximumFractionDigits: 0,
}).format(Number(price));
function App() {
  const isGallery = /^\/gallery(?:\.html)?\/?$/.test(window.location.pathname);
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [course, setCourse] = useState<Course>('Pratos principais');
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
  const header = <header><a href="/" className="wordmark"><img className="brand-logo" src="/le-bistrot-logo.png" alt="Le Bistrot — página inicial" width="970" height="943"/></a><nav className={navOpen ? 'open' : ''} aria-label="Navegação principal">{[['Sobre nós', '/#story'], ['Menu', '/#menu'], ['Galeria', '/gallery.html'], ['À mesa', '/#table']].map(([text, link]) => <a key={link} href={link} aria-current={isGallery && link === '/gallery.html' ? 'page' : undefined} onClick={() => setNavOpen(false)}>{text}</a>)}</nav><button className="book-top" onClick={() => setBooking(true)}>Reservar mesa</button><button className="mobile-toggle" aria-label={navOpen ? 'Fechar navegação' : 'Abrir navegação'} aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>{navOpen ? <X/> : <Menu/>}</button></header>;
  return <>
    {isGallery && <div className="gallery-header">{header}</div>}
    {!isGallery && <>
    <section className="hero" id="home">
      <img className="hero-photo" src="/photos/terrace-hero-enhanced.png" fetchPriority="high" decoding="async" width="1672" height="941" alt="Esplanada do Le Bistrot com bancos às riscas amarelas, plantas e mesas postas" />
      <div className="shade" />
      {header}
      <main className="hero-content"><h1>Le Bistrot</h1><p>Cozinha francesa, brunch e bebidas<br/>na nossa esplanada ao sol.</p><div className="hero-actions"><button className="button ivory" onClick={() => setBooking(true)}>Reservar mesa</button><a className="menu-link" href="#menu">Ver menu</a></div></main>
    </section>
    <section className="welcome"><p className="small-label">A nossa casa</p><h2>Bem-vindo ao<br/>Le Bistrot.</h2><p className="intro">Bife com batatas fritas, brunch e um copo de vinho. Sente-se na nossa esplanada às riscas amarelas para uma refeição entre amigos.</p></section>
    <section className="story-section" id="story" aria-labelledby="story-title">
      <div className="story-image"><img src="/photos/prints.png" alt="Ilustrações francesas nas paredes do Le Bistrot" loading="lazy" width="1100" height="1450"/></div>
      <div className="story-copy"><h2 id="story-title">A nossa história</h2><p>O nome Le Bistrot traz consigo uma referência à mesa francesa: pratos conhecidos, um copo de vinho e espaço para conversar.</p><p>Aqui, essa inspiração encontra-se nos detalhes. Nas ilustrações das paredes, nas riscas amarelas dos bancos e na mesa posta para receber quem chega.</p><p>É este o ambiente da nossa casa. Entre um brunch, um almoço e uma sobremesa para partilhar, convidamo-lo a conhecer o Le Bistrot à sua maneira.</p><a className="text-link" href="/gallery.html">Conhecer o espaço</a></div>
    </section>
    <section className="menu-section" id="menu"><div className="menu-image"><img src="/photos/steak-and-wine.png" alt="Bife fatiado com molho de ervas, batatas fritas e um copo de vinho tinto no Le Bistrot" loading="lazy"/></div><div className="menu-content"><p className="small-label">Da nossa cozinha</p><h2>O nosso menu</h2><p>Clássicos franceses, pratos da estação e sobremesas.</p><div className="tabs" role="tablist" aria-label="Categorias do menu">{(Object.keys(dishes) as Course[]).map(c => <button key={c} role="tab" aria-selected={course === c} onClick={() => setCourse(c)}>{c}</button>)}</div><div role="tabpanel" aria-label={course}>{dishes[course].map(([name, desc, price]) => <div className="dish" key={name}><div><h3>{name}</h3><p>{desc}</p></div><span className="dish-price">{formatPrice(price)}</span></div>)}</div><p className="menu-note">Valores ilustrativos em meticais (MZN), sujeitos a confirmação. Informe-nos sobre eventuais alergias alimentares.</p></div></section>
    <section className="moments-section" aria-labelledby="moments-title">
      <div className="moments-heading"><h2 id="moments-title">À sua maneira</h2><p>Uma mesa na esplanada, algo para comer e tempo para ficar.</p></div>
      <div className="moments-layout"><article><img src="/photos/brunch.png" alt="Tostas de abacate com ovos e bebidas frescas" loading="lazy" width="1164" height="1351"/><h3>Brunch à mesa</h3><p>Ovos, tostas e croissants. Para quem prefere começar a refeição sem pressa.</p></article><article><img src="/photos/cocktails.png" alt="Bebidas de fruta com hortelã junto aos bancos às riscas amarelas" loading="lazy" width="804" height="906"/><h3>Um copo na esplanada</h3><p>Entre as riscas amarelas e o verde das plantas, escolha uma bebida e ponha a conversa em dia.</p></article></div>
    </section>
    </>}
    {isGallery && <main className="gallery-section gallery-page" id="gallery"><div className="gallery-heading"><div><h1>Galeria</h1></div><p>Os pratos, as bebidas e a esplanada.</p></div><div className="photo-grid">{photos.map(([file, alt], index) => <button className="gallery-photo" key={file} aria-label={'Ampliar: ' + alt} onClick={() => setSelectedPhoto(index)}><img src={'/photos/' + file + '.png'} alt={alt} loading="lazy" width="780" height="950"/></button>)}</div></main>}
    {selectedPhoto !== null && <div className="modal-backdrop" onClick={() => setSelectedPhoto(null)}><section className="modal photo-modal" role="dialog" aria-modal="true" aria-label="Galeria de fotografias" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Fechar fotografia" onClick={() => setSelectedPhoto(null)}><X/></button><img src={'/photos/' + photos[selectedPhoto][0] + '.png'} alt={photos[selectedPhoto][1]}/><div className="photo-controls"><button onClick={() => setSelectedPhoto((selectedPhoto + photos.length - 1) % photos.length)}>Anterior</button><p>{photos[selectedPhoto][1]}<span>{selectedPhoto + 1} / {photos.length}</span></p><button onClick={() => setSelectedPhoto((selectedPhoto + 1) % photos.length)}>Seguinte</button></div></section></div>}
    {!isGallery && <section className="table-section" id="table"><h2>Junte-se à nossa mesa.</h2><p>Planeie o seu próximo almoço ou jantar no Le Bistrot.</p><button className="button olive" onClick={() => setBooking(true)}>Reservar mesa</button></section>}
    <footer><a className="wordmark" href="/"><img className="brand-logo" src="/le-bistrot-logo.png" alt="Le Bistrot — página inicial" width="970" height="943"/></a><p>Le Bistrot</p><span>Site de demonstração. Menu e reservas ilustrativos.</span></footer>
    {booking && <div className="modal-backdrop" onClick={close}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="booking-title" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Fechar formulário de reserva" onClick={close}><X/></button>{sent ? <><h2 id="booking-title">Até breve.</h2><p>O seu pedido de exemplo está pronto. Esta demonstração não envia reservas nem garante uma mesa.</p><button className="button olive" onClick={close}>Fechar</button></> : <><h2 id="booking-title">Uma mesa para si.</h2><p>Formulário de demonstração. Nenhuma reserva será enviada.</p><form onSubmit={e => {e.preventDefault(); setSent(true);}}><label>Nome<input required name="name" autoComplete="name" placeholder="Nome completo"/></label><label>Email<input required type="email" name="email" autoComplete="email" placeholder="nome@exemplo.pt"/></label><div className="form-row"><label>Data<input required type="date" min={new Date().toLocaleDateString('en-CA')}/></label><label>Hora<select defaultValue="19:00">{['12:00','12:30','13:00','18:00','18:30','19:00','19:30','20:00','20:30'].map(t => <option key={t}>{t}</option>)}</select></label></div><div className="guest-picker"><span>Pessoas</span><div><button type="button" disabled={guests <= 1} aria-label="Menos pessoas" onClick={() => setGuests(guests-1)}><Minus size={16}/></button><output>{guests}</output><button type="button" disabled={guests >= 8} aria-label="Mais pessoas" onClick={() => setGuests(guests+1)}><Plus size={16}/></button></div></div><button className="button olive" type="submit">Pré-visualizar pedido de reserva</button></form></>}</section></div>}
  </>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
