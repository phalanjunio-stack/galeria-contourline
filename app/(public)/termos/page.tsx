import type { Metadata } from "next";
import Link from "next/link";
import { DocumentoLegal, Secao, CONTROLADOR, contatoTexto } from "@/app/components/DocumentoLegal";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: "Regras de uso da Galeria Contourline: fotos dos eventos, reconhecimento facial e downloads.",
};

// RASCUNHO — revisar com o jurídico antes de publicar.
export default function TermosPage() {
  return (
    <DocumentoLegal
      titulo="Termos de Uso"
      intro={<>
        Estes termos valem para o uso da Galeria Contourline (<strong>galeria.iacontourline.com</strong>), mantida
        pela {CONTROLADOR.nome}. Ao usar o site, você concorda com eles. O tratamento dos seus dados pessoais está
        descrito na <Link href="/privacidade" className="font-semibold text-[#2E7DD1] underline">Política de Privacidade</Link>.
      </>}
    >
      <Secao n={1} titulo="O que é o serviço">
        <p>
          Um site gratuito para ver e baixar as fotos dos eventos da {CONTROLADOR.nome} e, se você quiser, encontrar
          automaticamente as fotos em que aparece por meio de reconhecimento facial.
        </p>
      </Secao>

      <Secao n={2} titulo="Cadastro e acesso">
        <ul>
          <li>Você pode entrar com sua conta Google ou informando e-mail ou celular.</li>
          <li>Informe apenas dados seus e verdadeiros. É proibido se passar por outra pessoa ou tentar acessar o
            cadastro, a selfie ou as fotos de terceiros.</li>
          <li>Cadastros feitos com e-mail ou celular ficam ligados ao aparelho em que foram criados. Para acessar de
            outro aparelho, entre com Google.</li>
          <li>Algumas áreas (como as fotos dos funcionários) são restritas a pessoas autorizadas pela {CONTROLADOR.nome}.</li>
        </ul>
      </Secao>

      <Secao n={3} titulo="Reconhecimento facial">
        <ul>
          <li>Cadastrar o rosto é opcional e depende do seu consentimento.</li>
          <li>Envie apenas selfies <strong>suas</strong>. Não envie foto de outra pessoa sem autorização dela.</li>
          <li>O reconhecimento é automático e pode errar: pode deixar de encontrar fotos suas ou sugerir fotos de
            outra pessoa. Você pode marcar sugestões erradas como “Não sou eu”.</li>
          <li>Você pode remover seu rosto a qualquer momento em Perfil.</li>
        </ul>
      </Secao>

      <Secao n={4} titulo="Uso das fotos">
        <ul>
          <li>As fotos pertencem à {CONTROLADOR.nome} (ou aos fotógrafos contratados) e são disponibilizadas para uso
            pessoal e não comercial dos participantes, como guardar e compartilhar nas suas redes.</li>
          <li>Não é permitido usar as fotos para fins comerciais, alterá-las de forma ofensiva ou usá-las de modo que
            prejudique a imagem de quem aparece nelas.</li>
          <li>Se você aparece em uma foto e quer que ela seja retirada, peça a remoção por {contatoTexto()}.</li>
        </ul>
      </Secao>

      <Secao n={5} titulo="Conduta">
        <p>Não é permitido:</p>
        <ul>
          <li>tentar burlar controles de acesso, coletar dados em massa ou automatizar downloads;</li>
          <li>publicar comentários ofensivos, discriminatórios ou ilegais;</li>
          <li>usar o site para qualquer finalidade contrária à lei.</li>
        </ul>
        <p>Podemos remover conteúdos e bloquear acessos que descumpram estes termos.</p>
      </Secao>

      <Secao n={6} titulo="Disponibilidade e responsabilidade">
        <p>
          O site é oferecido como está. Fazemos o possível para mantê-lo no ar e seguro, mas ele pode ficar
          indisponível para manutenção ou por falhas de terceiros. As fotos podem ser retiradas do ar ao fim do
          período de divulgação de cada evento.
        </p>
      </Secao>

      <Secao n={7} titulo="Mudanças e contato">
        <p>
          Podemos atualizar estes termos; a data da última versão fica no topo. Dúvidas: {contatoTexto()}.
        </p>
        <p>Estes termos seguem as leis brasileiras.</p>
      </Secao>
    </DocumentoLegal>
  );
}
