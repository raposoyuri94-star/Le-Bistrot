type EventName = 'reservation_open' | 'reservation_start' | 'reservation_review' | 'reservation_submitted' | 'reservation_whatsapp_handoff' | 'reservation_copy' | 'menu_category' | 'gallery_open' | 'instagram_click' | 'scroll_depth';
type Consent = 'granted' | 'denied';
declare global { interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; } }
const id = import.meta.env.VITE_GA4_MEASUREMENT_ID || '';
const preferenceKey = 'le-bistrot-analytics';
let enabled = false;
let initialized = false;
let pageviewSent = false;
const allowed = new Set<EventName>(['reservation_open', 'reservation_start', 'reservation_review', 'reservation_submitted', 'reservation_whatsapp_handoff', 'reservation_copy', 'menu_category', 'gallery_open', 'instagram_click', 'scroll_depth']);
export const analyticsConfigured = /^G-[A-Z0-9]+$/.test(id) && import.meta.env.PROD;
export function getAnalyticsConsent(): Consent | null {
  try { const value = localStorage.getItem(preferenceKey); return value === 'granted' || value === 'denied' ? value : null; } catch { return null; }
}
function safeLocation() { return window.location.origin + window.location.pathname; }
function safeReferrer() { try { return new URL(document.referrer).origin; } catch { return ''; } }
export function setAnalyticsConsent(consent: Consent) {
  try { localStorage.setItem(preferenceKey, consent); } catch { /* Choice applies to this page if storage is unavailable. */ }
  enabled = consent === 'granted' && analyticsConfigured;
  (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = !enabled;
  if (!enabled) {
    if (initialized) window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
    // Remove this site's GA cookies on withdrawal, including parent-domain cookies.
    for (const cookie of document.cookie.split(';')) {
      const name = cookie.split('=')[0].trim();
      if (!/^_ga(?:_|$)/.test(name)) continue;
      for (const path of ['/', import.meta.env.BASE_URL]) {
        document.cookie = `${name}=; Max-Age=0; path=${path}`;
        const parts = window.location.hostname.split('.');
        for (let i = 0; i < parts.length - 1; i++) document.cookie = `${name}=; Max-Age=0; path=${path}; domain=${parts.slice(i).join('.')}`;
      }
    }
    return;
  }
  if (!initialized) {
    initialized = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer!.push(arguments); };
    window.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('js', new Date());
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    window.gtag('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: safeLocation(), page_referrer: safeReferrer() });
    const script = document.createElement('script');
    script.async = true; script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(script);
  } else window.gtag?.('consent', 'update', { analytics_storage: 'granted' });
  if (!pageviewSent) {
    pageviewSent = true;
    window.gtag?.('event', 'page_view', { page_location: safeLocation(), page_referrer: safeReferrer(), page_title: document.title });
  }
}
export function trackEvent(name: EventName, value?: string | number) {
  if (!enabled || !allowed.has(name)) return;
  const props: Record<string, string | number> = {};
  // Values are explicitly allowlisted; form fields and arbitrary link URLs never leave the browser.
  if (name === 'menu_category' && ['Entradas', 'Pratos principais', 'Sobremesas'].includes(String(value))) props.menu_category = String(value);
  if (name === 'scroll_depth' && [25, 50, 75, 100].includes(Number(value))) props.percent_scrolled = Number(value);
  window.gtag?.('event', name, { ...props, page_location: safeLocation(), page_referrer: safeReferrer() });
}

export function installScrollTracking() {
  const seen = new Set<number>();
  const onScroll = () => {
    if (!enabled) return;
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    if (distance <= 0) return;
    const percent = Math.round(window.scrollY / distance * 100);
    for (const threshold of [25, 50, 75, 100]) if (percent >= threshold && !seen.has(threshold)) { seen.add(threshold); trackEvent('scroll_depth', threshold); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => window.removeEventListener('scroll', onScroll);
}
