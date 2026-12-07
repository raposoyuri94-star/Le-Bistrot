import { useEffect, useState } from 'react';
import './analytics.css';
import { analyticsConfigured, getAnalyticsConsent, installScrollTracking, setAnalyticsConsent } from './analytics';

export default function AnalyticsConsent() {
  const [open, setOpen] = useState(() => getAnalyticsConsent() === null);
  useEffect(() => {
    const consent = getAnalyticsConsent();
    if (consent) setAnalyticsConsent(consent);
    return installScrollTracking();
  }, []);
  if (!analyticsConfigured) return null;
  const choose = (value: 'granted' | 'denied') => { setAnalyticsConsent(value); setOpen(false); };
  return <>
    <button className="analytics-settings" onClick={() => setOpen(true)}>Preferências de análise</button>
    {open && <section className="analytics-consent" aria-label="Preferências de análise"><p>Podemos usar o Google Analytics para compreender as visitas e melhorar as reservas? A análise é opcional. Não enviamos os dados do formulário.</p><a href={`${import.meta.env.BASE_URL}privacidade.html`}>Privacidade</a><div><button onClick={() => choose('denied')}>Recusar</button><button onClick={() => choose('granted')}>Aceitar análise</button></div></section>}
  </>;
}
