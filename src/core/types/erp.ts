/**
 * ForgeOS — Optional ERP & Workshop Operations Types
 * Decoupled from the CAD Engine so operations modules can evolve or be toggled independently.
 */

import type { DimensoesPeca, GenesPeca, TipoPeca } from './cad';

export type StatusOS = 'aguardando' | 'cortando' | 'soldando' | 'pintando' | 'pronto' | 'instalado';

export interface ItemEtapaChecklist {
  id: string;
  descricao: string;
  concluido: boolean;
  responsavel?: string;
}

export interface OrdemServico {
  id: string;
  numeroOS: string;
  clienteNome: string;
  clienteTelefone: string;
  clienteEndereco: string;
  tipo: TipoPeca;
  titulo: string;
  dimensoes: DimensoesPeca;
  genes: GenesPeca;
  corHex: string;
  corNome: string;
  perfilMaterial: string;
  status: StatusOS;
  dataCriacao: string;
  dataPrometida: string;
  prazoApertado: boolean;
  valorTotal: number;
  valorEntrada: number;
  valorRestante: number;
  custoReal: number;
  checklist: ItemEtapaChecklist[];
  observacoes: string;
  responsavelCorte: string;
  responsavelSolda: string;
  responsavelPintura: string;
  assinaturaClienteUrl?: string;
  fotosAntesDepois?: {
    antes?: string;
    depois?: string;
  };
  retrabalhoHoras?: number;
  retrabalhoMotivo?: string;
}

export interface OrcamentoItem {
  id: string;
  clienteNome: string;
  clienteTelefone: string;
  clienteEmail: string;
  endereco: string;
  tipo: TipoPeca;
  descricao: string;
  dimensoes: DimensoesPeca;
  genes: GenesPeca;
  corHex: string;
  corNome: string;
  valor: number;
  custoPrevisto: number;
  dataCriacao: string;
  validadeDias: number;
  status: 'pendente' | 'aprovado' | 'rejeitado' | 'convertido_os';
  diasSemResposta: number;
  assinaturaDigital?: string;
  dataAprovacao?: string;
}

export interface ItemEstoque {
  id: string;
  codigo: string;
  nome: string;
  categoria: 'metalon' | 'chapa' | 'cantoneira' | 'barra' | 'consumivel';
  unidade: 'barra_6m' | 'chapa' | 'kg' | 'unidade' | 'litro';
  quantidadeAtual: number;
  estoqueMinimo: number;
  custoUnitario: number;
  fornecedorPrincipal: string;
  prazoEntregaDias: number;
}

export interface AgendamentoInstalacao {
  id: string;
  osId: string;
  clienteNome: string;
  endereco: string;
  bairro: string;
  data: string;
  horario: string;
  equipe: string[];
  status: 'agendado' | 'a_caminho' | 'no_local' | 'concluido';
  checklist: {
    medicaoConferida: boolean;
    nivelamentoPrumo: boolean;
    fixacaoChumbadores: boolean;
    lubrificacaoRoldanas: boolean;
    retoquePintura: boolean;
    limpezaGeral: boolean;
  };
  assinaturaEntrega?: string;
}

export interface TransacaoFinanceira {
  id: string;
  data: string;
  descricao: string;
  tipo: 'entrada' | 'saida';
  categoria: 'venda_os' | 'compra_aco' | 'consumiveis' | 'mao_de_obra' | 'despesa_fixa';
  valor: number;
  status: 'pago' | 'pendente';
  vencimento: string;
  osIdRelacionada?: string;
}
