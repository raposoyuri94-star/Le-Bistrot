import { useEffect, useState } from 'react';
import './analytics.css';
import type { SupabaseClient } from '@supabase/supabase-js';

type Report = { users: number; sessions: number; views: number; engagementRate: number; reviewSessionRate: number; submissionSessionRate: number; events: { name: string; count: number }[]; pages: { path: string; views: number }[]; generatedAt: string };
const names: Record<string, string> = { reservation_open: 'Formulários abertos', reservation_start: 'Formulários iniciados', reservation_review: 'Pedidos revistos', reservation_submitted: 'Pedidos enviados no site', reservation_whatsapp_handoff: 'Aberturas do WhatsApp', reservation_copy: 'Pedidos copiados', menu_category: 'Categorias consultadas', gallery_open: 'Fotografias ampliadas', instagram_click: 'Visitas ao Instagram', scroll_depth: 'Marcos de leitura' };
export default function StaffAnalytics({ client, demo }: { client: SupabaseClient | null; demo: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    if (!client || demo) return;
    setLoading(true); setError('');
    try {
      const { data, error } = await client.functions.invoke('staff-analytics');
      if (error || !data || data.error) throw new Error();
      setReport(data as Report);
    } catch { setReport(null); setError('Relatório indisponível. Verifique a configuração do Google Analytics e da função privada no Supabase.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [client, demo]);
  return <section className="staff-analytics" aria-labelledby="analytics-title">
    <div className="staff-title"><div><p>Website público · últimos 7 dias completos</p><h2 id="analytics-title">Visitas e reservas</h2></div><button disabled={demo || loading} onClick={() => void load()}>{loading ? 'A carregar…' : 'Atualizar relatório'}</button></div>
    <p>Atividade agregada dos visitantes que aceitaram a análise. A área da equipa está excluída. Os relatórios podem ter atraso de processamento.</p>
    {demo && <p className="staff-notice">Ligue o Google Analytics e o Supabase para consultar os resultados reais. Não são apresentados números de demonstração.</p>}
    {error && <p role="alert" className="staff-error">{error}</p>}
    {report && <>
      <div className="staff-summary"><div><strong>{report.users}</strong><span>Utilizadores ativos</span></div><div><strong>{report.sessions}</strong><span>Sessões</span></div><div><strong>{report.views}</strong><span>Páginas vistas</span></div><div><strong>{(report.engagementRate * 100).toFixed(1)}%</strong><span>Taxa de envolvimento</span></div></div>
      <p><strong>{(report.reviewSessionRate * 100).toFixed(1)}%</strong> das sessões chegaram à revisão do pedido.</p>
      <p><strong>{((report.submissionSessionRate ?? 0) * 100).toFixed(1)}%</strong> das sessões enviaram um pedido pendente no site. Pedidos enviados ainda precisam de aprovação. As decisões reais estão na lista de reservas; não medimos ações da equipa no GA4.</p>
      <div className="staff-report-tables"><table><caption>Comportamento e etapas da reserva</caption><thead><tr><th>Atividade</th><th>Ocorrências</th></tr></thead><tbody>{report.events.map(event => <tr key={event.name}><td>{names[event.name] || event.name}</td><td>{event.count}</td></tr>)}</tbody></table><table><caption>Páginas mais vistas</caption><thead><tr><th>Página</th><th>Visitas</th></tr></thead><tbody>{report.pages.map(page => <tr key={page.path}><td>{page.path}</td><td>{page.views}</td></tr>)}</tbody></table></div>
      <p className="staff-help">Atualizado: {new Date(report.generatedAt).toLocaleString('pt-MZ', { timeZone: 'Africa/Maputo' })} · Moçambique</p>
    </>}
  </section>;
}
