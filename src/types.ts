export interface Product {
  id: string;
  nome: string;
  tipo: 'branco' | 'vermelho' | 'caipira' | 'codorna' | 'outro';
  preco: number;
  custo: number;
  estoque: number;
  minimo: number;
  exemplo?: boolean;
}

export interface SaleItem {
  id: string;
  nome: string;
  qtd: number;
  preco: number;
  custo: number;
}

export interface Sale {
  id: string;
  num: number;
  ts: number;
  itens: SaleItem[];
  subtotal: number;
  desconto: number;
  total: number;
  pag: string;
  cliente: string;
  clienteId: string;
  recebido: number;
  troco: number;
  status: 'ok' | 'cancelada';
  canceladaEm?: number;
  fiadoPago?: boolean;
  pagoEm?: number;
  pagoCom?: string;
  operador?: string;
  operadorUid?: string;
}

export interface Movement {
  id: string;
  ts: number;
  prod: string;
  nome: string;
  tipo: 'entrada' | 'perda' | 'contagem';
  qtd: number;
  custo: number;
  obs: string;
  operador?: string;
  operadorUid?: string;
}

export interface Customer {
  id: string;
  criado: number;
  nome: string;
  tel: string;
  end: string;
  limite: number;
  obs: string;
}

export interface AppUser {
  id: string;
  nome: string;
  usuario: string;
  email: string;
  cargo: 'admin' | 'caixa';
  ativo: boolean;
}

export interface Sangria {
  ts: number;
  valor: number;
  motivo: string;
  operador: string;
}

export interface CashRegister {
  id: string; // YYYY-MM-DD (local date)
  data: string;
  aberturaTs: number;
  fechamentoTs?: number;
  fundoTroco: number;
  sangrias: Sangria[];
  status: 'aberto' | 'fechado';
  operadorAbertura: string;
  operadorFechamento?: string;
  dinheiroContado?: number;
  dinheiroEsperado?: number;
  diferenca?: number;
}

export type ActiveModal =
  | { type: 'cupom'; sale: Sale }
  | { type: 'produto'; id?: string }
  | { type: 'mov'; id: string; tipo: 'entrada' | 'perda' | 'contagem' }
  | { type: 'cliente'; id?: string; preName?: string }
  | { type: 'receber'; clienteKey: string }
  | { type: 'ask'; msg: string; label: string; danger?: boolean; onConfirm: () => void }
  | { type: 'usuarios' }
  | { type: 'usuario_form'; id?: string }
  | { type: 'alterar_senha' }
  | { type: 'abrir_caixa'; reopen?: boolean }
  | { type: 'fechar_caixa' }
  | { type: 'sangria' }
  | null;

export const PAGS = ['Dinheiro', 'PIX', 'Débito', 'Crédito', 'Fiado'] as const;

export const TIPOS: Record<Product['tipo'], [string, string, string]> = {
  branco: ['Branco', '#fbfaf5', '#bfb39c'],
  vermelho: ['Vermelho', '#c7804f', '#8f5430'],
  caipira: ['Caipira', '#a8673a', '#6e3f1f'],
  codorna: ['Codorna', '#e8dcc0', '#8a7a5a'],
  outro: ['Outro', '#f5b700', '#a77b00']
};

export const SAMPLE_PRODUCTS: Product[] = [
  { id: 'p1', nome: 'Bandeja 30 ovos brancos (Grande)', tipo: 'branco', preco: 18.5, custo: 14.0, estoque: 45, minimo: 10, exemplo: true },
  { id: 'p2', nome: 'Bandeja 30 ovos vermelhos (Extra)', tipo: 'vermelho', preco: 21.0, custo: 16.0, estoque: 30, minimo: 8, exemplo: true },
  { id: 'p3', nome: 'Bandeja 30 ovos caipiras', tipo: 'caipira', preco: 27.0, custo: 20.0, estoque: 12, minimo: 5, exemplo: true },
  { id: 'p4', nome: 'Cartela 30 ovos de codorna', tipo: 'codorna', preco: 12.0, custo: 8.5, estoque: 8, minimo: 4, exemplo: true },
  { id: 'p5', nome: 'Ovo branco avulso (Unidade)', tipo: 'branco', preco: 0.8, custo: 0.5, estoque: 150, minimo: 20, exemplo: true }
];

export function brl(v: number): string {
  return (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function qn(v: number): string {
  return (v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export function dd(ts: number): string {
  return new Date(ts).toLocaleDateString('pt-BR');
}

export function dt(ts: number): string {
  return new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWhatsAppNumber(tel: string): string {
  let d = (tel || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d.length >= 12 ? d : '';
}
