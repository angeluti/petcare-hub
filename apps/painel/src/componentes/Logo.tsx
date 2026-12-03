// Logo do PetCare Hub, importada direto do pacote de marca (packages/brand/logo).
// O Vite copia os arquivos no build: não há cópia manual em public/ para divergir.
//
// As duas versões entram na página e o CSS mostra uma só (.logo-claro / .logo-escuro em
// estilo.css), conforme o tema escolhido (data-theme) ou o do sistema. Nunca use a versão
// -cor sobre fundo escuro: o contorno da orelha e os olhos usam a cor do fundo previsto.
import horizontalCor from '../../../../packages/brand/logo/logo-horizontal-cor.svg';
import horizontalEscuro from '../../../../packages/brand/logo/logo-horizontal-escuro.svg';
import simboloCor from '../../../../packages/brand/logo/simbolo-cor.svg';
import simboloEscuro from '../../../../packages/brand/logo/simbolo-escuro.svg';

const ARQUIVOS = {
  horizontal: { cor: horizontalCor, escuro: horizontalEscuro, proporcao: 4.03 }, // viewBox 403×100
  simbolo: { cor: simboloCor, escuro: simboloEscuro, proporcao: 1 },             // viewBox 100×100
};

export function Logo(props: { tipo?: 'horizontal' | 'simbolo'; altura: number; className?: string }) {
  const a = ARQUIVOS[props.tipo ?? 'horizontal'];
  const largura = Math.round(props.altura * a.proporcao);
  return (
    <span className={`logo ${props.className ?? ''}`.trim()}>
      <img className="logo-claro" src={a.cor} alt="PetCare Hub" width={largura} height={props.altura} />
      <img className="logo-escuro" src={a.escuro} alt="PetCare Hub" width={largura} height={props.altura} />
    </span>
  );
}
