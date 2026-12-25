import React from 'react';
import { ArrowLeft, Mail, Shield, FileText } from 'lucide-react';

export default function LegalPages({ page, onBack, onOpenSuggest }) {
  return (
    <div className="stack-lg">
      <div className="row-between">
        <button className="btn btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          Voltar à Voltinha
        </button>
      </div>

      {page === 'privacy' && (
        <article className="card stack-md">
          <div className="row">
            <Shield size={22} color="var(--azulejo)" />
            <h1 style={{ fontSize: '1.75rem' }}>Política de Privacidade & Cookies</h1>
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
            Última atualização: 24 de dezembro de 2026 · voltinha.pt
          </p>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>1. O que recolhemos</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              A <strong>Voltinha</strong> pode ser jogada gratuitamente todos os dias sem criar conta. Se optares por iniciar sessão com a tua conta Google, guardamos apenas os dados mínimos necessários para sincronizar o teu progresso entre dispositivos: identificador único de conta, endereço de e-mail, alcunha escolhida, distrito (opcional), histórico de jornadas concluídas, série diária, dias de descanso e participação em ligas.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>2. Estatísticas agregadas e anónimas</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Contabilizamos de forma agregada e anónima quantos jogadores deram cada resposta em cada pergunta para apresentar estatísticas comunitárias (<em>"O que Portugal disse"</em> e percentagens de raridade). Nunca vendemos dados pessoais a terceiros.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>3. Publicidade e Cookies (Google AdSense)</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Para manter a Voltinha gratuita, poderemos apresentar anúncios discretos através do <strong>Google AdSense</strong> exclusivamente fora do tempo de jogo (página de resultados finais e arquivo). A Google e parceiros terceiros podem utilizar cookies ou identificadores para apresentar anúncios com base nas tuas visitas a este ou outros websites. Podes desativar a publicidade personalizada a qualquer momento nas{' '}
              <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">
                Definições de Anúncios da Google
              </a>{' '}
              ou em{' '}
              <a href="https://www.youronlinechoices.eu/" target="_blank" rel="noopener noreferrer">
                Your Online Choices (UE)
              </a>
              .
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>4. Os teus direitos (RGPD)</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Ao abrigo do Regulamento Geral sobre a Proteção de Dados (RGPD), podes solicitar a consulta, retificação ou eliminação completa da tua conta e histórico enviando um e-mail para{' '}
              <a href="mailto:gamify.portugal@gmail.com">gamify.portugal@gmail.com</a>.
            </p>
          </section>
        </article>
      )}

      {page === 'terms' && (
        <article className="card stack-md">
          <div className="row">
            <FileText size={22} color="var(--azulejo)" />
            <h1 style={{ fontSize: '1.75rem' }}>Termos de Utilização</h1>
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
            Última atualização: 24 de dezembro de 2026 · voltinha.pt
          </p>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>1. Natureza do jogo</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              A Voltinha é um jogo diário gratuito de cultura geral e trivia portuguesa disponibilizado para entretenimento pessoal e social. As listas de respostas aceites e respetivas raridades são curadas editorialmente e podem ser expandidas após revisões comunitárias (<em>"Isso devia contar"</em>).
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>2. Jogo justo & Conduta</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Os utilizadores comprometem-se a escolher alcunhas e nomes de ligas respeitosos e a não utilizar automatismos, scripts ou exploração de APIs para manipular classificações públicas ou privadas. Reservamo-nos o direito de remover alcunhas ofensivas ou pontuações obtidas de forma abusiva.
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>3. Sugestões da comunidade</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              Ao submeter ideias de perguntas ou pedidos de revisão de respostas, concedes à Voltinha permissão não exclusiva para editar, publicar e utilizar essas perguntas no jogo (com crédito opcional do primeiro nome e distrito que forneceres).
            </p>
          </section>

          <section className="stack-sm">
            <h2 style={{ fontSize: '1.15rem' }}>4. Disponibilidade</h2>
            <p style={{ color: 'var(--ink-muted)' }}>
              O serviço é fornecido "tal como está", sem garantias de disponibilidade ininterrupta. Podemos atualizar funcionalidades, rotas, regras ou listas de respostas a qualquer momento.
            </p>
          </section>
        </article>
      )}

      {page === 'contact' && (
        <article className="card stack-md">
          <div className="row">
            <Mail size={22} color="var(--azulejo)" />
            <h1 style={{ fontSize: '1.75rem' }}>Contacto & Parcerias</h1>
          </div>
          <p style={{ color: 'var(--ink-muted)' }}>
            Tens uma dúvida, encontraste um erro, queres sugerir uma pergunta ou falar sobre um patrocínio português para a Voltinha? Adoramos ouvir a comunidade!
          </p>

          <div className="grid-2">
            <div className="card-subtle stack-sm">
              <strong>E-mail geral & Parcerias</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
                Escreve-nos diretamente para dúvidas, imprensa, pedidos RGPD ou patrocínios locais:
              </p>
              <a href="mailto:gamify.portugal@gmail.com" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>
                <Mail size={15} />
                gamify.portugal@gmail.com
              </a>
            </div>

            <div className="card-subtle stack-sm">
              <strong>Ideias de perguntas & Respostas em falta</strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
                Se uma resposta certa não contou durante o jogo, carrega em <em>"Isso devia contar"</em> nesse momento. Para novas ideias de perguntas:
              </p>
              <button className="btn btn-terracotta btn-sm" style={{ alignSelf: 'flex-start' }} onClick={onOpenSuggest}>
                Sugerir uma pergunta
              </button>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
