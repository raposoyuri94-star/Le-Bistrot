import { useEffect, useRef, useState } from 'react';
import './analytics.css';
import { analyticsConfigured, getAnalyticsConsent, installScrollTracking, setAnalyticsConsent } from './analytics';

export default function AnalyticsConsent() {
  const [open, setOpen] = useState(() => getAnalyticsConsent() === null);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!analyticsConfigured||!dialog.current)return;
    if(open&&!dialog.current.open)dialog.current.showModal();
    else if(!open&&dialog.current.open)dialog.current.close();
  },[open]);
  useEffect(() => {
    const consent = getAnalyticsConsent();
    if (consent) setAnalyticsConsent(consent);
    return installScrollTracking();
  }, []);
  if (!analyticsConfigured) return null;
  const choose = (value: 'granted' | 'denied') => { setAnalyticsConsent(value); setOpen(false); };
  return <>
    <button className="analytics-settings" onClick={() => setOpen(true)}>Preferências de análise</button>
    <dialog ref={dialog} className="analytics-consent" aria-labelledby="analytics-consent-title" aria-describedby="analytics-consent-description" onCancel={event=>{event.preventDefault();choose('denied');}}>
      <h2 id="analytics-consent-title">Podemos recolher dados de análise?</h2>
      <p id="analytics-consent-description">Com a sua autorização, usamos o Google Analytics para medir visitas, páginas consultadas e interações no site. Estes dados ajudam-nos a melhorar o website e as reservas.</p>
      <p>A escolha é sua. Pode continuar a usar o site sem aceitar. Não enviamos nomes, contactos ou outros dados dos formulários para o Google Analytics.</p>
      <p>Consulte a <a href={`${import.meta.env.BASE_URL}privacidade.html`} target="_blank" rel="noopener noreferrer">Política de privacidade</a> e os <a href={`${import.meta.env.BASE_URL}condicoes.html`} target="_blank" rel="noopener noreferrer">Termos e condições</a>. Pode alterar a sua escolha em “Preferências de análise”.</p>
      <div><button autoFocus onClick={() => choose('denied')}>Continuar sem aceitar</button><button onClick={() => choose('granted')}>Aceitar recolha de dados</button></div>
    </dialog>
  </>;
}
