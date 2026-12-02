import { reservationPhone } from './reservation';

export default function LegalPage({ privacy }: { privacy: boolean }) {
  return <main className="legal-page">
    <p className="small-label">Le Bistrot</p>
    <h1>{privacy ? 'Privacidade' : 'Termos e condições'}</h1>
    <p className="legal-date">Atualizado em 30 de novembro de 2026</p>
    {privacy ? <>
      <section><h2>Dados dos pedidos de reserva</h2><p>O formulário utiliza o nome, telefone, data, hora, número de pessoas e observações que indicar para preparar um pedido de reserva. Estes dados ficam temporariamente na memória da página; o site não os guarda numa base de dados, em cookies ou no armazenamento local do navegador.</p><p>Ao abrir a conversa no WhatsApp, os dados são incluídos no endereço enviado a esse serviço. A mensagem só é enviada ao destinatário quando a enviar no WhatsApp. Se copiar o pedido, o texto fica na área de transferência do seu dispositivo. Evite incluir informações sensíveis nas observações.</p></section>
      <section><h2>Serviços externos</h2><p>O site é alojado no GitHub Pages, que regista endereços IP para segurança. As fontes são carregadas através do Google Fonts, que recebe dados técnicos necessários para responder ao pedido, incluindo o endereço IP. As fotografias e o vídeo são servidos pelo alojamento do site.</p><p>Consulte a <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">privacidade do GitHub</a>, a <a href="https://developers.google.com/fonts/faq/privacy">informação de privacidade do Google Fonts</a> e a <a href="https://www.whatsapp.com/legal/privacy-policy">política de privacidade do WhatsApp</a>. As conversas e os registos mantidos por estes serviços seguem as respetivas políticas.</p></section>
      <section><h2>Cookies e medição de visitas</h2><p>O código deste site não instala cookies de publicidade ou ferramentas de análise de visitas. Para mostrar a apresentação de boas-vindas apenas uma vez por visita, guarda um indicador no armazenamento de sessão do navegador. Este indicador não contém dados pessoais e desaparece quando a sessão do separador termina. Os serviços externos que abrir podem ter práticas próprias.</p></section>
      <section><h2>Questões sobre os seus dados</h2><p>Para questões sobre um pedido enviado ou para solicitar a correção ou eliminação de informações numa conversa, contacte o destinatário pelo mesmo canal de WhatsApp. A conservação das mensagens após o envio depende do destinatário e do serviço; o site não controla essas cópias.</p></section>
    </> : <>
      <section><h2>Informações do site</h2><p>Este é um site de demonstração do Le Bistrot. O menu, os preços em meticais, as fotografias e as sugestões de visita têm caráter ilustrativo. Confirme diretamente com o restaurante os preços, os pratos disponíveis, o horário e as condições da sua visita.</p></section>
      <section><h2>Pedidos de reserva</h2><p>Preencher o formulário ou abrir o WhatsApp não confirma uma mesa. É necessário enviar a mensagem e aguardar uma confirmação expressa do restaurante. As datas e horas são apresentadas no horário de Moçambique e estão sujeitas a disponibilidade.</p><p>Para alterar ou cancelar um pedido, utilize a mesma conversa. O site não processa pagamentos, depósitos ou reembolsos e não apresenta disponibilidade de mesas em tempo real.</p></section>
      <section><h2>Alergias e necessidades especiais</h2><p>Confirme diretamente com o restaurante os ingredientes, os alergénios e a possibilidade de atender necessidades específicas antes de consumir qualquer prato. As descrições do menu não constituem uma lista completa de ingredientes.</p></section>
      <section><h2>Utilização e serviços externos</h2><p>Utilize os contactos e o formulário para pedidos legítimos e forneça informações corretas. O WhatsApp e outros serviços externos têm termos próprios. A disponibilidade do site e desses serviços pode variar.</p></section>
      <section><h2>Atualizações e contacto</h2><p>Estas informações podem ser atualizadas quando o funcionamento do site mudar. Para esclarecer condições de uma visita ou de um pedido, utilize o contacto de WhatsApp disponibilizado no site.</p></section>
    </>}
    <a className="text-link" href={`https://wa.me/${reservationPhone}`} target="_blank" rel="noopener noreferrer">Contactar pelo WhatsApp</a>
  </main>;
}
