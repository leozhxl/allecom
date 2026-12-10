import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ajuda · ALL.ECOMM Time", description: "Como usar o sistema de ponto ALL.ECOMM" };

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <li className="grid grid-cols-[44px_1fr] gap-4 border-t border-white/10 py-6">
    <span className="font-display text-3xl font-light text-teal">{n}</span>
    <div><h3 className="text-base font-medium text-cream">{title}</h3><div className="mt-1.5 space-y-2 text-sm leading-relaxed text-white/60">{children}</div></div>
  </li>
);
const Q = ({ q, children }: { q: string; children: React.ReactNode }) => (
  <details className="group border-t border-white/10 py-5">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base text-cream">{q}<span className="text-xl text-white/40 transition group-open:rotate-45">+</span></summary>
    <div className="mt-3 space-y-2 text-sm leading-relaxed text-white/60">{children}</div>
  </details>
);
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} className="text-teal underline underline-offset-4">{children}</a>;

export default function Ajuda() {
  return (
    <main className="grain relative min-h-dvh overflow-hidden bg-ink text-cream">
      <div className="mx-auto max-w-3xl px-6 py-10 sm:px-10">
        <header className="flex items-center justify-between">
          <a href="/"><img src="/brand/allecomm.png" alt="ALL.ECOMM" width={480} height={283} className="h-10 w-auto" /></a>
          <nav className="flex gap-5 text-xs uppercase tracking-[0.2em] text-white/50"><a href="#funcionario" className="hover:text-cream">Funcionário</a><a href="#rh" className="hover:text-cream">RH</a><a href="#duvidas" className="hover:text-cream">Dúvidas</a></nav>
        </header>

        <section className="mt-16">
          <p className="text-[11px] uppercase tracking-[0.32em] text-white/45">Central de ajuda</p>
          <h1 className="mt-4 font-display text-[clamp(2.6rem,7vw,4.5rem)] font-light leading-[1.02] tracking-[-0.02em]">Tudo o que você<br />precisa saber.</h1>
          <p className="mt-5 max-w-xl text-white/55">O ALL.ECOMM Time registra o ponto pelo celular, em um toque. O horário sempre vem do servidor, e cada marcação gera um comprovante.</p>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            <a href="/app" className="flex h-16 items-center justify-between bg-cream px-6 text-ink"><span><span className="block text-[10px] uppercase tracking-[0.24em] text-ink/50">Sou funcionário</span><span className="font-medium">Registrar meu ponto</span></span>→</a>
            <a href="/login" className="flex h-16 items-center justify-between border border-white/15 px-6"><span><span className="block text-[10px] uppercase tracking-[0.24em] text-white/45">Sou do RH / gestor</span><span className="font-medium">Entrar no painel</span></span>→</a>
          </div>
        </section>

        <section id="funcionario" className="mt-24 scroll-mt-8">
          <p className="text-[11px] uppercase tracking-[0.32em] text-lime">Para o funcionário</p>
          <h2 className="mt-3 font-display text-4xl font-light">Como bater o ponto</h2>
          <ol className="mt-8">
            <Step n={1} title="Ative seu celular (só na primeira vez)">
              <p><strong className="text-cream">Se o RH te mostrar um QR Code:</strong> aponte a câmera do celular para ele, toque no link que aparecer e digite seu CPF.</p>
              <p><strong className="text-cream">Se preferir pedir sozinho:</strong> abra <A href="/ativar">allecom-psi.vercel.app/ativar</A>, preencha nome e CPF e aguarde o RH aprovar. A tela avisa quando estiver liberado.</p>
            </Step>
            <Step n={2} title="Crie sua passkey (recomendado)">
              <p>Logo depois de ativar, toque em <em>Criar passkey</em>. Ela usa a digital, o rosto ou o PIN do próprio celular. Se um dia o celular “esquecer” o acesso, você entra de novo com ela, sem precisar do RH.</p>
            </Step>
            <Step n={3} title="Instale o app na tela inicial">
              <p><strong className="text-cream">Android:</strong> toque em <em>Instalar ALL.ECOMM Time</em> no fim da tela. <strong className="text-cream">iPhone:</strong> no Safari, toque em Compartilhar e depois em <em>Adicionar à Tela de Início</em>.</p>
            </Step>
            <Step n={4} title="Todo dia: um toque em “Registrar ponto”">
              <p>O sistema já sabe qual é a próxima marcação (entrada, saída para o almoço, volta, saída). Se precisar de outra, toque em <em>Registrar outro tipo de marcação</em>.</p>
              <p>Espere aparecer o círculo verde com <em>Ponto registrado</em>. Só ele confirma o registro.</p>
            </Step>
            <Step n={5} title="Na empresa, você também pode usar o QR da tela">
              <p>Se houver uma TV ou tablet com QR Code na entrada, aponte a câmera do celular para ele. O app abre já com a sua presença no local confirmada. Aí é só tocar em <em>Registrar ponto</em>.</p>
            </Step>
          </ol>
          <div className="mt-6 border-l-2 border-teal bg-teal/10 px-4 py-3 text-sm text-white/70">Horário de trabalho: <strong className="text-cream">07:00 às 11:30</strong> e <strong className="text-cream">13:00 às 17:18</strong>. Descarga de carreta (R$ 100 por carreta) e hora extra: no app, toque em <em>Lançar carreta ou hora extra</em>, logo abaixo do botão de ponto. O gestor confere e aprova, e o valor aparece em <em>A receber</em>.</div>
        </section>

        <section id="rh" className="mt-24 scroll-mt-8">
          <p className="text-[11px] uppercase tracking-[0.32em] text-teal">Para o RH e gestores</p>
          <h2 className="mt-3 font-display text-4xl font-light">Como colocar a equipe para usar</h2>
          <ol className="mt-8">
            <Step n={1} title="Confira a jornada">
              <p>Em <em>Escalas e jornadas</em> já existe a jornada de 44h (07:00–11:30 / 13:00–17:18). Ela é aplicada automaticamente a quem você cadastrar.</p>
            </Step>
            <Step n={2} title="Cadastre os funcionários">
              <p>Em <em>Funcionários → Novo</em>, preencha só nome, CPF, e-mail (opcional) e cargo. Para cadastrar muitos de uma vez, use a importação por planilha CSV.</p>
            </Step>
            <Step n={3} title="Ative o celular de cada um">
              <p>Em <em>Dispositivos autorizados</em>, escolha o funcionário e mostre o QR Code para ele ler (vale 5 minutos, uma vez). Pedidos feitos pelo próprio funcionário aparecem no topo da mesma tela para você aprovar.</p>
            </Step>
            <Step n={4} title="(Opcional) Instale o terminal na entrada">
              <p>Em <em>Terminais</em>, cadastre a tela e copie o código. No tablet ou TV, abra <strong className="text-cream">allecom-psi.vercel.app/terminal</strong> e cole o código. O QR se renova sozinho a cada 30 segundos.</p>
              <p>Quem não tem celular usa o botão <em>matrícula e PIN</em> do terminal. O PIN é definido no cadastro do funcionário, em <em>Mais opções</em>.</p>
            </Step>
            <Step n={5} title="Acompanhe e feche o mês">
              <p><em>Dashboard</em> mostra quem está trabalhando agora. <em>Solicitações</em> e <em>Extras e descargas</em> esperam sua aprovação. No fim do mês, confira o <em>Espelho de ponto</em>, exporte em <em>Relatórios</em> e faça o <em>Fechamento mensal</em>.</p>
            </Step>
          </ol>
        </section>

        <section id="duvidas" className="mt-24 scroll-mt-8">
          <p className="text-[11px] uppercase tracking-[0.32em] text-white/45">Dúvidas frequentes</p>
          <h2 className="mt-3 font-display text-4xl font-light">Perguntas e respostas</h2>
          <div className="mt-8 border-b border-white/10">
            <Q q="Esqueci de bater o ponto. E agora?"><p>No celular, abra o app e fale com o RH, ou entre com e-mail e senha e use <em>Solicitar ajuste</em>. O RH analisa e corrige; o registro original nunca é apagado.</p></Q>
            <Q q="Bati o ponto errado."><p>Não se preocupe: peça um ajuste ao RH. Toques repetidos em menos de 1 minuto não geram marcação duplicada.</p></Q>
            <Q q="Estou sem internet."><p>O ponto só vale com a confirmação do servidor, por isso nada é gravado offline. Use o terminal da empresa com matrícula e PIN ou tente de novo quando a conexão voltar.</p></Q>
            <Q q="Troquei de celular ou perdi o meu."><p>Avise o RH. Ele desconecta o aparelho antigo e gera um QR de troca para o novo, em <em>Dispositivos autorizados</em>.</p></Q>
            <Q q="Apareceu “fora da área” ou “sinalizado para o RH”."><p>Seu ponto foi registrado normalmente. O aviso só indica algo para o RH conferir, como localização fora da empresa ou uma marcação fora da sequência.</p></Q>
            <Q q="Como funciona o reconhecimento facial?"><p>Ao tocar em <em>Registrar</em>, a câmera abre: olhe de frente e <b>pisque devagar</b>. O sistema confere se é você e registra. Se não reconhecer, tente de novo com mais luz; depois de 2 tentativas aparece <em>Registrar mesmo assim</em>, e o ponto entra e vai para conferência do RH, com a foto. O rosto é cadastrado uma vez pelo RH, com a sua autorização.</p></Q>
            <Q q="Preciso bater o ponto nas pausas de 15 minutos?"><p>Não. As pausas de 15 minutos da manhã e da tarde não são registradas e contam como hora trabalhada. O único intervalo que se bate é o do almoço: saída às 11:30 e volta às 13:00.</p></Q>
            <Q q="Onde lanço as carretas e as horas extras?"><p>No app, toque em <em>Lançar carreta ou hora extra</em>. Escolha o tipo, informe a data, os horários e uma descrição curta (ex.: placa ou fornecedor) e envie. Você acompanha ali mesmo se foi aprovado e quanto tem a receber no mês.</p></Q>
            <Q q="O que é o banco de horas?"><p>É o saldo entre o que você trabalhou e o previsto pela jornada. Positivo = horas a mais; negativo = horas a menos. Aparece no app, logo abaixo do botão.</p></Q>
            <Q q="Meus dados estão seguros?"><p>Seu CPF nunca aparece em QR Codes. A passkey usa a biometria do próprio celular e nenhum dado biométrico é enviado ao sistema. Cada acesso e vínculo de aparelho fica registrado para auditoria.</p></Q>
          </div>
        </section>

        <footer className="mt-24 flex flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-[11px] uppercase tracking-[0.2em] text-white/35"><span>© {new Date().getFullYear()} ALL.ECOMM</span><span>Dúvidas? Procure o RH.</span></footer>
      </div>
    </main>
  );
}
