import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Instagram, Menu, X } from 'lucide-react';
import './style.css';
import './burger-menu.css';
import ReservationForm from './ReservationForm';
import LegalPage from './LegalPage';
import AnalyticsConsent from './AnalyticsConsent';
import { trackEvent } from './analytics';
import { useMenu } from './websiteContent';

const baseUrl = import.meta.env.BASE_URL;
const siteUrl = (path: string) => baseUrl + path.replace(/^\//, '');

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
  minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format(Number(price));
function App() {
  const menu = useMenu();
  const [showIntro, setShowIntro] = useState(() => {
    try { return sessionStorage.getItem('le-bistrot-intro-seen') !== 'yes'; }
    catch { return true; }
  });
  useEffect(() => {
    if (!showIntro) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem('le-bistrot-intro-seen', 'yes'); } catch { /* Storage may be disabled. */ }
      setShowIntro(false);
    }, 2000);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [showIntro]);
  const isGallery = /^\/gallery(?:\.html)?\/?$/.test(window.location.pathname.slice(baseUrl.length - 1));
  const isStory = /^\/historia(?:\.html)?\/?$/.test(window.location.pathname.slice(baseUrl.length - 1));
  const path = window.location.pathname.slice(baseUrl.length - 1);
  const isPrivacy = /^\/privacidade(?:\.html)?\/?$/.test(path);
  const isTerms = /^\/condicoes(?:\.html)?\/?$/.test(path);
  const isHome = !isGallery && !isStory && !isPrivacy && !isTerms;
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [course, setCourse] = useState<Course>('Pratos principais');
  const visibleDishes = menu.items ? menu.items.filter(item => item.course === course).map(item => [item.name,item.description,String(item.price),item.id]) : menu.configured ? [] : dishes[course].map(([name,description,price]) => [name,description,price,name]);
  const [booking, setBooking] = useState(false);
  const openBooking = () => { trackEvent('reservation_open'); setBooking(true); };
  useEffect(() => {
    const element = document.querySelector<HTMLElement>('.site-header');
    if (!element) return;
    const updateHeight = () => document.documentElement.style.setProperty('--header-height', element.offsetHeight + 'px');
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const close = () => { setBooking(false); };
  useEffect(() => {
    if (!booking && selectedPhoto === null) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setBooking(false); setSelectedPhoto(null); }
      if (selectedPhoto !== null && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); setSelectedPhoto(current => current === null ? null : (current + (e.key === 'ArrowRight' ? 1 : -1) + photos.length) % photos.length); }
      if (e.key === 'Tab') {
        const controls = [...document.querySelectorAll<HTMLElement>('.modal button:not(:disabled), .modal input, .modal select, .modal textarea, .modal a[href], .modal summary')];
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [booking, selectedPhoto !== null]);
  const header = <header><a href={siteUrl("/")} className="wordmark header-brand"><span className="header-brand-name">Le Bistrot</span></a><nav className={navOpen ? 'open' : ''} aria-label="Navegação principal">{[['Sobre nós', '/historia.html'], ['Menu', '/#menu'], ['Galeria', '/gallery.html'], ['À mesa', '/#table']].map(([text, link]) => <a key={link} href={siteUrl(link)} aria-current={(isGallery && link === '/gallery.html') || (isStory && link === '/historia.html') ? 'page' : undefined} onClick={() => setNavOpen(false)}>{text}</a>)}</nav><button className="book-top" onClick={openBooking}>Reservar mesa</button><button className="mobile-toggle" aria-label={navOpen ? 'Fechar navegação' : 'Abrir navegação'} aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>{navOpen ? <X/> : <Menu/>}</button></header>;
  return <>
    <AnalyticsConsent/>
    {showIntro && <div className="welcome-screen" role="status" aria-label="Bem-vindo ao Le Bistrot">
      <img className="welcome-logo" src={siteUrl('/le-bistrot-logo.png')} alt="" width="970" height="943" fetchPriority="high"/>
      <p className="welcome-name">Le Bistrot</p>
      <span className="welcome-line" aria-hidden="true"/>
    </div>}
    <div inert={showIntro}>
    <div className="site-header gallery-header">{header}</div>
    {!isHome && <div className="header-spacer" aria-hidden="true"/>}
    {isHome && <>
    <section className="hero" id="home">
      <img className="hero-photo" src={siteUrl("/photos/terrace-hero-enhanced.png")} fetchPriority="high" decoding="async" width="1672" height="941" alt="Esplanada do Le Bistrot com bancos às riscas amarelas, plantas e mesas postas" />
      <div className="shade" />
      <main className="hero-content"><h1>Le Bistrot</h1><p>Cozinha francesa, brunch e bebidas<br/>na nossa esplanada ao sol.</p><div className="hero-actions"><button className="button ivory" onClick={openBooking}>Reservar mesa</button><a className="menu-link" href="#menu">Ver menu</a></div></main>
    </section>
    <section className="welcome"><p className="small-label">A nossa casa</p><h2>Bem-vindo ao<br/>Le Bistrot.</h2><p className="intro">Bife com batatas fritas, brunch e um copo de vinho. Sente-se na nossa esplanada às riscas amarelas para uma refeição entre amigos.</p></section>
    <section className="menu-section" id="menu"><div className="menu-image"><img src={siteUrl("/photos/steak-and-wine.png")} alt="Bife fatiado com molho de ervas, batatas fritas e um copo de vinho tinto no Le Bistrot" loading="lazy"/></div><div className="menu-content"><p className="small-label">Da nossa cozinha</p><h2>O nosso menu</h2><p>Clássicos franceses, pratos da estação e sobremesas.</p><div className="tabs" role="tablist" aria-label="Categorias do menu">{(Object.keys(dishes) as Course[]).map(c => <button key={c} role="tab" aria-selected={course === c} onClick={() => { setCourse(c); trackEvent('menu_category', c); }}>{c}</button>)}</div><div role="tabpanel" aria-label={course}>{menu.configured && !menu.items && <p className="menu-note" role="status">{menu.error ? 'O menu atualizado está temporariamente indisponível. Contacte o restaurante.' : 'A carregar o menu…'}</p>}{menu.items && visibleDishes.length === 0 && <p className="menu-note">Nenhum prato nesta categoria neste momento.</p>}{visibleDishes.map(([name, desc, price, id]) => <div className="dish" key={id}><div><h3>{name}</h3><p>{desc}</p></div><span className="dish-price">{formatPrice(price)}</span></div>)}</div><p className="menu-note">Valores ilustrativos em meticais (MZN), sujeitos a confirmação. Informe-nos sobre eventuais alergias alimentares.</p></div></section>
    <section className="moments-section" aria-labelledby="moments-title">
      <div className="moments-heading"><h2 id="moments-title">À sua maneira</h2><p>Uma mesa na esplanada, algo para comer e tempo para ficar.</p></div>
      <div className="moments-layout"><article><img src={siteUrl("/photos/brunch.png")} alt="Tostas de abacate com ovos e bebidas frescas" loading="lazy" width="1164" height="1351"/><h3>Brunch à mesa</h3><p>Ovos, tostas e croissants. Para quem prefere começar a refeição sem pressa.</p></article><article><img src={siteUrl("/photos/cocktails.png")} alt="Bebidas de fruta com hortelã junto aos bancos às riscas amarelas" loading="lazy" width="804" height="906"/><h3>Um copo na esplanada</h3><p>Entre as riscas amarelas e o verde das plantas, escolha uma bebida e ponha a conversa em dia.</p></article></div>
    </section>
    </>}
    {(isPrivacy || isTerms) && <LegalPage privacy={isPrivacy}/>}
    {isStory && <>
    <main className="story-section story-page" id="story" aria-labelledby="story-title">
      <div className="story-image"><video autoPlay muted loop playsInline disablePictureInPicture disableRemotePlayback preload="auto" aria-label="A nossa história"><source src={siteUrl("/videos/nossa-historia.mp4")} type="video/mp4"/>O seu navegador não suporta vídeo. <a href={siteUrl("/videos/nossa-historia.mp4")}>Ver o vídeo</a>.</video></div>
      <div className="story-copy"><h1 id="story-title">A nossa história</h1><p>O nome Le Bistrot traz consigo uma referência à mesa francesa: pratos conhecidos, um copo de vinho e espaço para conversar.</p><p>Aqui, essa inspiração encontra-se nos detalhes. Nas ilustrações das paredes, nas riscas amarelas dos bancos e na mesa posta para receber quem chega.</p><p>É este o ambiente da nossa casa. Entre um brunch, um almoço e uma sobremesa para partilhar, convidamo-lo a conhecer o Le Bistrot à sua maneira.</p><a className="text-link" href={siteUrl("/gallery.html")}>Conhecer o espaço</a></div>
    </main>
    </>}
    {isGallery && <main className="gallery-section gallery-page" id="gallery"><div className="gallery-heading"><div><h1>Galeria</h1></div><p>Os pratos, as bebidas e a esplanada.</p></div><div className="photo-grid">{photos.map(([file, alt], index) => <button className="gallery-photo" key={file} aria-label={'Ampliar: ' + alt} onClick={() => { setSelectedPhoto(index); trackEvent('gallery_open'); }}><img src={siteUrl('/photos/') + file + '.png'} alt={alt} loading="lazy" width="780" height="950"/></button>)}</div></main>}
    {selectedPhoto !== null && <div className="modal-backdrop" onClick={() => setSelectedPhoto(null)}><section className="modal photo-modal" role="dialog" aria-modal="true" aria-label="Galeria de fotografias" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Fechar fotografia" onClick={() => setSelectedPhoto(null)}><X/></button><img src={siteUrl('/photos/') + photos[selectedPhoto][0] + '.png'} alt={photos[selectedPhoto][1]}/><div className="photo-controls"><button onClick={() => setSelectedPhoto((selectedPhoto + photos.length - 1) % photos.length)}>Anterior</button><p>{photos[selectedPhoto][1]}<span>{selectedPhoto + 1} / {photos.length}</span></p><button onClick={() => setSelectedPhoto((selectedPhoto + 1) % photos.length)}>Seguinte</button></div></section></div>}
    {isHome && <section className="table-section" id="table"><h2>Junte-se à nossa mesa.</h2><p>Planeie o seu próximo almoço ou jantar no Le Bistrot.</p><button className="button olive" onClick={openBooking}>Reservar mesa</button></section>}
    <footer className="site-footer">
      <div className="footer-main">
        <a className="wordmark footer-brand" href={siteUrl("/")}><img className="brand-logo" src={siteUrl("/le-bistrot-logo.png")} alt="Le Bistrot" width="970" height="943"/><span>Le Bistrot</span></a>
        <p className="footer-description">Cozinha francesa, brunch e bebidas.<br/>Uma mesa na nossa esplanada.</p>
        <a className="footer-instagram" onClick={() => trackEvent('instagram_click')} href="https://www.instagram.com/lebistrot_byck/" target="_blank" rel="noopener noreferrer"><Instagram size={22} aria-hidden="true"/><span><span className="footer-social-label">Siga-nos no Instagram</span><strong>@lebistrot_byck</strong></span></a>
      </div>
      <div className="footer-bottom">
        <p className="footer-copyright">© 2026 Le Bistrot. Todos os direitos reservados.</p>
        <nav className="footer-legal" aria-label="Legal"><a href={siteUrl("/privacidade.html")}>Privacidade</a><a href={siteUrl("/condicoes.html")}>Termos e condições</a></nav>
        <p className="agency-credit">Made by <a href="https://raposoyuri94-star.github.io/nexzo-agency-website/"><strong>NexzoAgency</strong></a></p>
      </div>
      <p className="footer-demo">Site de demonstração. Menu e reservas ilustrativos.</p>
    </footer>
    {booking && <div className="modal-backdrop booking-backdrop" onClick={close}><section className="modal booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title" onClick={e => e.stopPropagation()}><button autoFocus className="close" aria-label="Fechar formulário de reserva" onClick={close}><X/></button><ReservationForm/></section></div>}
    </div>
  </>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
