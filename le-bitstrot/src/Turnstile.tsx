import { useEffect, useRef, useState } from 'react';
declare global { interface Window { turnstile?: { render: (element: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void } } }
let scriptPromise: Promise<void> | null = null;
function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; script.async = true;
    script.onload = () => resolve(); script.onerror = () => { scriptPromise = null; script.remove(); reject(new Error()); }; document.head.appendChild(script);
  });
  return scriptPromise;
}
export default function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const element = useRef<HTMLDivElement>(null), callback = useRef(onToken);
  callback.current = onToken;
  const [error, setError] = useState('');
  const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
  useEffect(() => {
    if (!sitekey) return;
    let active = true, widget: string | undefined;
    void loadScript().then(() => {
      if (active && element.current) widget = window.turnstile!.render(element.current, { sitekey, action: 'booking', size: element.current.clientWidth < 300 ? 'compact' : 'flexible', callback: (token: string) => { setError(''); callback.current(token); }, 'expired-callback': () => callback.current(''), 'error-callback': () => { callback.current(''); setError('A verificação falhou. Atualize a página para tentar novamente.'); } });
    }).catch(() => { if (active) setError('Não foi possível carregar a verificação de segurança.'); });
    return () => { active = false; if (widget) window.turnstile?.remove(widget); };
  }, [sitekey]);
  return <div className="booking-verification"><div ref={element}/>{(!sitekey || error) && <p role="status" className="booking-notice">{error || 'O envio online aguarda a configuração da verificação de segurança.'}</p>}</div>;
}
