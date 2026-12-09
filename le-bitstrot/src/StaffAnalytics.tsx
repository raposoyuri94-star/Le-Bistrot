import { useCallback, useEffect, useRef, useState } from 'react';
import './analytics.css';
import type { SupabaseClient } from '@supabase/supabase-js';

type Report = { users: number; sessions: number; views: number; engagementRate: number; reviewSessionRate: number; submissionSessionRate: number; events: { name: string; count: number }[]; pages: { path: string; views: number }[]; generatedAt: string; realtimeUsers:number|null; today:{users:number;sessions:number;views:number}; devices:{name:string;count:number}[];sources:{name:string;count:number}[] };
const names: Record<string, string> = { reservation_open: 'Formulários abertos', reservation_start: 'Formulários iniciados', reservation_review: 'Pedidos revistos', reservation_submitted: 'Pedidos enviados no site', reservation_whatsapp_handoff: 'Aberturas do WhatsApp', reservation_copy: 'Pedidos copiados', menu_category: 'Categorias consultadas', gallery_open: 'Fotografias ampliadas', instagram_click: 'Visitas ao Instagram', scroll_depth: 'Marcos de leitura' };
export default function StaffAnalytics({ client, demo }: { client: SupabaseClient | null; demo: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sequence=useRef(0),pending=useRef<AbortController|null>(null);
  const load = useCallback(async () => {
    if (!client || demo) return;
    const id=++sequence.current;
    pending.current?.abort();const controller=new AbortController();pending.current=controller;
    setLoading(true); setError('');
    try {
      const { data, error } = await client.functions.invoke('staff-analytics',{signal:controller.signal});
      if(id!==sequence.current||controller.signal.aborted)return;
      if (error || !data || data.error) throw new Error();
      setReport(data as Report);
    } catch { if(id===sequence.current&&!controller.signal.aborted){setError('Relatório indisponível. Verifique a ligação do Google Analytics. Se ainda não estiver configurado, contacte o administrador.');} }
    finally { if(id===sequence.current&&!controller.signal.aborted)setLoading(false); }
  },[client,demo]);
  useEffect(() => {
    void load();
    const timer=client&&!demo?window.setInterval(()=>void load(),180000):null;
    return()=>{if(timer!==null)clearInterval(timer);sequence.current++;pending.current?.abort();};
  }, [client,demo,load]);
  return (<section className="staff-analytics" aria-labelledby="analytics-title">
    <div className="staff-title"><div><p>Website público</p><h2 id="analytics-title">Visitas e reservas</h2></div><button disabled={!client || demo || loading} aria-busy={loading} onClick={() => void load()}>Atualizar relatório</button></div>
    <p className="staff-analytics-status" role={error?'alert':'status'}>{loading?(report?'A atualizar os dados…':'A consultar visitas ao website…'):error?(report?'Não foi possível atualizar. A mostrar os últimos dados.':error):report?'Atualização automática a cada 3 minutos.':'\u00a0'}</p>
    <p>Atividade agregada dos visitantes que aceitaram a análise. A área da equipa está excluída. Os relatórios podem ter atraso de processamento.</p>
    {demo && <p className="staff-notice">Ligue o Google Analytics e o Supabase para consultar os resultados reais. Não são apresentados números de demonstração.</p>}
    {report && <>
      <div className="staff-traffic-now"><div><strong>{report.realtimeUsers==null?'—':report.realtimeUsers}</strong><h3>Visitantes nos últimos 30 minutos</h3><p>{report.realtimeUsers==null?'Contagem recente indisponível. O relatório abaixo continua disponível.':'Pessoas ativas recentemente; não é uma contagem exata de pessoas online neste instante.'}</p></div><div><h3>Hoje</h3><dl><div><dt>Visitantes</dt><dd>{report.today?.users??'—'}</dd></div><div><dt>Sessões</dt><dd>{report.today?.sessions??'—'}</dd></div><div><dt>Páginas vistas</dt><dd>{report.today?.views??'—'}</dd></div></dl><p>Os dados de hoje podem chegar com atraso.</p></div></div>
      <h3>Últimos 7 dias completos</h3>
      <div className="staff-summary"><div><strong>{report.users}</strong><span>Utilizadores ativos</span></div><div><strong>{report.sessions}</strong><span>Sessões</span></div><div><strong>{report.views}</strong><span>Páginas vistas</span></div><div><strong>{(report.engagementRate * 100).toFixed(1)}%</strong><span>Taxa de envolvimento</span></div></div>
      <p><strong>{(report.reviewSessionRate * 100).toFixed(1)}%</strong> das sessões chegaram à revisão do pedido.</p>
      <p><strong>{((report.submissionSessionRate ?? 0) * 100).toFixed(1)}%</strong> das sessões enviaram um pedido pendente no site. Pedidos enviados ainda precisam de aprovação. As decisões reais estão na lista de reservas; não medimos ações da equipa no GA4.</p>
      <div className="staff-report-tables"><table><caption>Comportamento e etapas da reserva</caption><thead><tr><th>Atividade</th><th>Ocorrências</th></tr></thead><tbody>{report.events.map(event => <tr key={event.name}><td>{names[event.name] || event.name}</td><td>{event.count}</td></tr>)}</tbody></table><table><caption>Páginas mais vistas</caption><thead><tr><th>Página</th><th>Visitas</th></tr></thead><tbody>{report.pages.map(page => <tr key={page.path}><td>{page.path}</td><td>{page.views}</td></tr>)}</tbody></table></div>
      <div className="staff-report-tables">{([['Dispositivos',report.devices||[]],['Origem das visitas',report.sources||[]]] as const).map(([caption,rows])=><table key={caption}><caption>{caption}</caption><thead><tr><th>Tipo</th><th>Sessões</th></tr></thead><tbody>{rows.length?rows.map(row=><tr key={row.name}><td>{({mobile:'Telemóvel',desktop:'Computador',tablet:'Tablet'} as Record<string,string>)[row.name]||row.name}</td><td>{row.count}</td></tr>):<tr><td colSpan={2}>Ainda sem dados para este período.</td></tr>}</tbody></table>)}</div>
      <p className="staff-help">Atualizado: {new Date(report.generatedAt).toLocaleString('pt-MZ', { timeZone: 'Africa/Maputo' })} · Moçambique</p>
    </>}
  </section>);
}
