import type { Metadata } from "next";
import { DocumentoLegal, Secao, CONTROLADOR, contatoTexto } from "@/app/components/DocumentoLegal";

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description: "Como a Galeria Contourline coleta, usa, guarda e protege seus dados, incluindo selfies e reconhecimento facial.",
};

// RASCUNHO — revisar com o jurídico antes de publicar.
export default function PrivacidadePage() {
  return (
    <DocumentoLegal
      titulo="Política de Privacidade"
      intro={<>
        A Galeria Contourline (<strong>galeria.iacontourline.com</strong>) é o site da {CONTROLADOR.nome} para
        guardar e entregar as fotos dos nossos eventos. Esta política explica, de forma direta, quais dados
        pessoais tratamos, para quê, com quem compartilhamos e como você pode exercer seus direitos, conforme a
        Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
      </>}
    >
      <Secao n={1} titulo="Quem é o responsável">
        <p>
          A {CONTROLADOR.nome} é a controladora dos dados tratados neste site. Para qualquer dúvida ou pedido
          sobre seus dados, fale conosco por {contatoTexto()}.
        </p>
      </Secao>

      <Secao n={2} titulo="Quais dados coletamos">
        <ul>
          <li><strong>Identificação:</strong> nome e e-mail ou número de celular que você informa para entrar.</li>
          <li><strong>Conta Google (se você escolher entrar com Google):</strong> nome, e-mail e foto do perfil.
            Não acessamos seus arquivos, contatos nem qualquer outro dado da sua conta Google.</li>
          <li><strong>Selfie e dados faciais:</strong> a foto do rosto que você envia e um código numérico gerado
            a partir dela (um vetor que representa traços do rosto). Esse código serve só para comparar com os
            rostos das fotos dos eventos. Por lei, é um <strong>dado biométrico</strong> (dado pessoal sensível).</li>
          <li><strong>Fotos dos eventos:</strong> imagens feitas nos eventos da {CONTROLADOR.nome}, nas quais você
            pode aparecer.</li>
          <li><strong>Uso do site:</strong> fotos favoritas, comentários, fotos confirmadas como suas,
            preferências de aviso e registros de atividade (por exemplo, quando um rosto foi cadastrado).</li>
          <li><strong>Dados técnicos:</strong> cookies de sessão e de segurança, e informações guardadas no seu
            navegador para o site funcionar (ver item 8).</li>
        </ul>
      </Secao>

      <Secao n={3} titulo="Para que usamos">
        <ul>
          <li>Mostrar as fotos dos eventos e permitir o download.</li>
          <li><strong>Encontrar automaticamente as fotos em que você aparece</strong>, comparando sua selfie com os
            rostos das fotos dos eventos.</li>
          <li>Avisar você (no site, por e-mail ou WhatsApp, conforme sua escolha) quando surgirem fotos suas.</li>
          <li>Proteger seu cadastro, impedindo que outra pessoa veja ou altere seus dados.</li>
          <li>Administrar o site, corrigir erros e melhorar a precisão do reconhecimento.</li>
        </ul>
        <p>Não vendemos seus dados e não os usamos para publicidade.</p>
      </Secao>

      <Secao n={4} titulo="Base legal">
        <ul>
          <li><strong>Selfie e dados faciais:</strong> seu <strong>consentimento específico e destacado</strong>
            (art. 11, I, da LGPD), dado quando você cadastra o rosto. O cadastro é opcional: sem ele você ainda
            pode ver os eventos.</li>
          <li><strong>Fotos dos eventos e funcionamento do site:</strong> legítimo interesse da {CONTROLADOR.nome}
            em registrar e divulgar seus eventos aos participantes, e execução do serviço que você pediu.</li>
          <li><strong>Fotos de funcionários (área restrita):</strong> uso interno, acessível só a pessoas
            autorizadas pela {CONTROLADOR.nome}.</li>
        </ul>
      </Secao>

      <Secao n={5} titulo="Dados recebidos do Google">
        <p>
          Quando você entra com Google, recebemos apenas nome, e-mail e foto do perfil, usados só para
          identificar você neste site. O uso e a transferência de informações recebidas das APIs do Google
          seguem a{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer"
            className="font-semibold text-[#2E7DD1] underline">Política de Dados do Usuário dos Serviços de API do Google</a>,
          incluindo os requisitos de Uso Limitado. Não transferimos esses dados a terceiros, não os usamos para
          publicidade e não os usamos para treinar modelos de IA.
        </p>
        <p>
          O acesso ao Google Drive é feito <strong>somente pela conta da própria {CONTROLADOR.nome}</strong>, onde
          ficam guardadas as fotos dos eventos. Visitantes nunca concedem acesso ao próprio Drive.
        </p>
      </Secao>

      <Secao n={6} titulo="Com quem compartilhamos">
        <p>Só com fornecedores necessários para o site funcionar, que tratam os dados em nosso nome:</p>
        <ul>
          <li><strong>Google</strong> (Google Drive, para armazenar as fotos; login com Google; envio de e-mails).</li>
          <li><strong>Provedores de hospedagem em nuvem</strong>, onde rodam o site e o servidor de
            reconhecimento facial.</li>
          <li><strong>Serviços de mensagem</strong> (como a API do WhatsApp), apenas se você optar por avisos por
            esse canal.</li>
        </ul>
        <p>
          Alguns desses fornecedores podem guardar dados fora do Brasil. Nesses casos, adotamos as garantias
          previstas na LGPD para transferência internacional.
        </p>
        <p>Também podemos compartilhar dados se formos obrigados por lei ou ordem judicial.</p>
      </Secao>

      <Secao n={7} titulo="Por quanto tempo guardamos">
        <ul>
          <li><strong>Selfie e dados faciais:</strong> enquanto seu cadastro estiver ativo. Você pode apagá-los a
            qualquer momento em <strong>Perfil → Remover meu rosto cadastrado</strong>; eles são apagados na hora
            e deixamos de procurar você nas fotos.</li>
          <li><strong>Demais dados do cadastro:</strong> enquanto você usar o site ou até você pedir a exclusão.</li>
          <li><strong>Fotos dos eventos:</strong> enquanto o evento estiver publicado. Você pode pedir a remoção de
            uma foto em que aparece.</li>
        </ul>
      </Secao>

      <Secao n={8} titulo="Cookies e armazenamento no navegador">
        <ul>
          <li><strong>Sessão de login</strong> (quando você entra com Google ou como administrador).</li>
          <li><strong>Chave de segurança do aparelho</strong> (<code>galeria_posse</code>): liga seu cadastro feito com
            e-mail ou celular a este aparelho, para que outra pessoa não acesse seus dados. Dura até 1 ano.</li>
          <li><strong>Armazenamento local</strong>: preferências de exibição, favoritos e cópias temporárias para
            o site carregar mais rápido.</li>
        </ul>
        <p>Não usamos cookies de publicidade nem de rastreamento de terceiros.</p>
      </Secao>

      <Secao n={9} titulo="Segurança">
        <p>
          Usamos conexão criptografada (HTTPS), controle de acesso por conta Google para áreas restritas, chaves de
          segurança assinadas para cadastros feitos com e-mail ou celular, e acesso administrativo restrito a
          pessoas autorizadas. Nenhum sistema é totalmente imune a falhas; se ocorrer um incidente relevante,
          avisaremos os afetados e a ANPD, conforme a lei.
        </p>
      </Secao>

      <Secao n={10} titulo="Seus direitos">
        <p>Pela LGPD, você pode, a qualquer momento:</p>
        <ul>
          <li>confirmar se tratamos seus dados e ter acesso a eles;</li>
          <li>corrigir dados incompletos ou desatualizados;</li>
          <li>pedir a exclusão dos seus dados, inclusive selfie e dados faciais;</li>
          <li>revogar o consentimento para o reconhecimento facial;</li>
          <li>saber com quem compartilhamos seus dados;</li>
          <li>pedir a portabilidade e reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</li>
        </ul>
        <p>Para exercer esses direitos, fale conosco por {contatoTexto()}.</p>
      </Secao>

      <Secao n={11} titulo="Crianças e adolescentes">
        <p>
          O cadastro de rosto é destinado a maiores de 18 anos. Se um menor aparecer nas fotos e o responsável
          quiser a remoção, basta entrar em contato.
        </p>
      </Secao>

      <Secao n={12} titulo="Mudanças nesta política">
        <p>
          Podemos atualizar esta política. A data da última atualização fica no topo da página; mudanças
          importantes serão avisadas no site.
        </p>
      </Secao>
    </DocumentoLegal>
  );
}
