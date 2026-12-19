/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingCart,
  Package,
  TrendingUp,
  Users,
  Search,
  Plus,
  Minus,
  Trash2,
  Edit3,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Copy,
  Printer,
  Download,
  Upload,
  MessageCircle,
  Sun,
  Moon,
  X,
  ShieldCheck,
  Check,
  Cloud,
  Lock,
  LogOut,
  User,
  UserPlus,
  Shield,
  Wallet,
  DollarSign,
  ArrowUpRight,
  Calculator
} from 'lucide-react';
import { db, collection, doc, setDoc, deleteDoc, onSnapshot } from './firebase';

// --- Types ---
interface Product {
  id: string;
  nome: string;
  tipo: 'branco' | 'vermelho' | 'caipira' | 'codorna' | 'outro';
  preco: number;
  custo: number;
  estoque: number;
  minimo: number;
  exemplo?: boolean;
}

interface SaleItem {
  id: string;
  nome: string;
  qtd: number;
  preco: number;
  custo: number;
}

interface Sale {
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
}

interface Movement {
  id: string;
  ts: number;
  prod: string;
  nome: string;
  tipo: 'entrada' | 'perda' | 'contagem';
  qtd: number;
  custo: number;
  obs: string;
}

interface Customer {
  id: string;
  criado: number;
  nome: string;
  tel: string;
  end: string;
  limite: number;
  obs: string;
}

interface AppUser {
  id: string;
  nome: string;
  usuario: string;
  senha: string;
  cargo: 'admin' | 'caixa';
}

interface CashRegister {
  id: string; // YYYY-MM-DD
  data: string;
  aberturaTs: number;
  fechamentoTs?: number;
  fundoTroco: number;
  sangrias: { ts: number; valor: number; motivo: string; operador: string }[];
  status: 'aberto' | 'fechado';
  operadorAbertura: string;
  operadorFechamento?: string;
  dinheiroContado?: number;
}

// Initial sample products if collection is empty
const SAMPLE_PRODUCTS: Product[] = [
  { id: 'p1', nome: 'Bandeja 30 ovos brancos (Grande)', tipo: 'branco', preco: 18.50, custo: 14.00, estoque: 45, minimo: 10, exemplo: true },
  { id: 'p2', nome: 'Bandeja 30 ovos vermelhos (Extra)', tipo: 'vermelho', preco: 21.00, custo: 16.00, estoque: 30, minimo: 8, exemplo: true },
  { id: 'p3', nome: 'Bandeja 30 ovos caipiras', tipo: 'caipira', preco: 27.00, custo: 20.00, estoque: 12, minimo: 5, exemplo: true },
  { id: 'p4', nome: 'Cartela 30 ovos de codorna', tipo: 'codorna', preco: 12.00, custo: 8.50, estoque: 8, minimo: 4, exemplo: true },
  { id: 'p5', nome: 'Ovo branco avulso (Unidade)', tipo: 'branco', preco: 0.80, custo: 0.50, estoque: 150, minimo: 20, exemplo: true }
];

const DEFAULT_ADMIN: AppUser = {
  id: 'u_admin',
  nome: 'Administrador',
  usuario: 'admin',
  senha: '123',
  cargo: 'admin'
};

const PAGS = ['Dinheiro', 'PIX', 'Débito', 'Crédito', 'Fiado'];
const TIPOS: Record<string, [string, string, string]> = {
  branco: ['Branco', '#fbfaf5', '#bfb39c'],
  vermelho: ['Vermelho', '#c7804f', '#8f5430'],
  caipira: ['Caipira', '#a8673a', '#6e3f1f'],
  codorna: ['Codorna', '#e8dcc0', '#8a7a5a'],
  outro: ['Outro', '#f5b700', '#a77b00']
};

export default function App() {
  // Authentication state
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const saved = sessionStorage.getItem('odg_current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  // Navigation tab
  const [tab, setTab] = useState<'vender' | 'estoque' | 'vendas' | 'fiado' | 'caixa'>('vender');

  // Database State (Firebase Firestore)
  const [produtos, setProdutos] = useState<Record<string, Product>>({});
  const [vendas, setVendas] = useState<Record<string, Sale>>({});
  const [movs, setMovs] = useState<Record<string, Movement>>({});
  const [clientes, setClientes] = useState<Record<string, Customer>>({});
  const [usuarios, setUsuarios] = useState<Record<string, AppUser>>({});
  const [caixas, setCaixas] = useState<Record<string, CashRegister>>({});

  // Today key for cash register (YYYY-MM-DD)
  const todayKey = new Date().toISOString().slice(0, 10);
  const currentCaixa = caixas[todayKey] || null;

  // Real-time Firestore listeners
  useEffect(() => {
    if (!currentUser) return;

    const unsubProds = onSnapshot(collection(db, 'produtos'), snapshot => {
      const prods: Record<string, Product> = {};
      snapshot.forEach(docSnap => {
        prods[docSnap.id] = { ...(docSnap.data() as Product), id: docSnap.id };
      });
      if (Object.keys(prods).length === 0) {
        SAMPLE_PRODUCTS.forEach(p => {
          setDoc(doc(db, 'produtos', p.id), p);
        });
      } else {
        setProdutos(prods);
      }
    });

    const unsubVendas = onSnapshot(collection(db, 'vendas'), snapshot => {
      const vs: Record<string, Sale> = {};
      snapshot.forEach(docSnap => {
        vs[docSnap.id] = { ...(docSnap.data() as Sale), id: docSnap.id };
      });
      setVendas(vs);
    });

    const unsubMovs = onSnapshot(collection(db, 'movs'), snapshot => {
      const ms: Record<string, Movement> = {};
      snapshot.forEach(docSnap => {
        ms[docSnap.id] = { ...(docSnap.data() as Movement), id: docSnap.id };
      });
      setMovs(ms);
    });

    const unsubClis = onSnapshot(collection(db, 'clientes'), snapshot => {
      const cs: Record<string, Customer> = {};
      snapshot.forEach(docSnap => {
        cs[docSnap.id] = { ...(docSnap.data() as Customer), id: docSnap.id };
      });
      setClientes(cs);
    });

    const unsubUsers = onSnapshot(collection(db, 'usuarios'), snapshot => {
      const usrs: Record<string, AppUser> = {};
      snapshot.forEach(docSnap => {
        usrs[docSnap.id] = { ...(docSnap.data() as AppUser), id: docSnap.id };
      });
      if (Object.keys(usrs).length === 0) {
        setDoc(doc(db, 'usuarios', DEFAULT_ADMIN.id), DEFAULT_ADMIN);
      } else {
        setUsuarios(usrs);
      }
    });

    const unsubCaixas = onSnapshot(collection(db, 'caixas'), snapshot => {
      const cxs: Record<string, CashRegister> = {};
      snapshot.forEach(docSnap => {
        cxs[docSnap.id] = { ...(docSnap.data() as CashRegister), id: docSnap.id };
      });
      setCaixas(cxs);
    });

    return () => {
      unsubProds();
      unsubVendas();
      unsubMovs();
      unsubClis();
      unsubUsers();
      unsubCaixas();
    };
  }, [currentUser]);

  // UI state
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [busca, setBusca] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [pag, setPag] = useState<string>('Dinheiro');
  const [descInput, setDescInput] = useState('');
  const [recInput, setRecInput] = useState('');
  const [cliInput, setCliInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Filters & Sub-states
  const [periodo, setPeriodo] = useState<'hoje' | '7' | '30' | 'tudo'>('hoje');
  const [buscaCli, setBuscaCli] = useState('');

  // Modals
  const [activeModal, setActiveModal] = useState<
    | { type: 'cupom'; sale: Sale }
    | { type: 'produto'; id?: string }
    | { type: 'mov'; id: string; tipo: 'entrada' | 'perda' | 'contagem' }
    | { type: 'cliente'; id?: string; preName?: string }
    | { type: 'receber'; clienteKey: string }
    | { type: 'ask'; msg: string; label: string; onConfirm: () => void }
    | { type: 'usuarios' }
    | { type: 'usuario_form'; id?: string }
    | { type: 'abrir_caixa' }
    | { type: 'fechar_caixa' }
    | { type: 'sangria' }
    | null
  >(null);

  // Modal Form States (top-level to prevent Rules of Hooks errors)
  const [modalFundo, setModalFundo] = useState('100.00');
  const [modalContado, setModalContado] = useState('');
  const [modalSangriaValor, setModalSangriaValor] = useState('');
  const [modalSangriaMotivo, setModalSangriaMotivo] = useState('Pagamento de despesa / fornecedor');
  const [modalUserNome, setModalUserNome] = useState('');
  const [modalUserUsuario, setModalUserUsuario] = useState('');
  const [modalUserSenha, setModalUserSenha] = useState('');
  const [modalUserCargo, setModalUserCargo] = useState<'admin' | 'caixa'>('caixa');
  const [modalProdNome, setModalProdNome] = useState('');
  const [modalProdTipo, setModalProdTipo] = useState<any>('branco');
  const [modalProdPreco, setModalProdPreco] = useState('');
  const [modalProdCusto, setModalProdCusto] = useState('');
  const [modalProdMinimo, setModalProdMinimo] = useState('5');
  const [modalProdEstoqueIni, setModalProdEstoqueIni] = useState('');
  const [modalMovQtd, setModalMovQtd] = useState('');
  const [modalMovCustoUnit, setModalMovCustoUnit] = useState('');
  const [modalMovObs, setModalMovObs] = useState('');
  const [modalCliNome, setModalCliNome] = useState('');
  const [modalCliTel, setModalCliTel] = useState('');
  const [modalCliEnd, setModalCliEnd] = useState('');
  const [modalCliLimite, setModalCliLimite] = useState('');
  const [modalCliObs, setModalCliObs] = useState('');
  const [modalReceberFormaPag, setModalReceberFormaPag] = useState('Dinheiro');

  const openModal = (modal: typeof activeModal) => {
    setActiveModal(modal);
    if (!modal) return;
    if (modal.type === 'abrir_caixa') {
      setModalFundo('100.00');
    } else if (modal.type === 'fechar_caixa') {
      const expectedCash = (currentCaixa?.fundoTroco || 0) + Object.values(vendas).filter(v => v.status === 'ok' && v.pag === 'Dinheiro' && new Date(v.ts).toISOString().slice(0, 10) === todayKey).reduce((s, v) => s + v.total, 0) - (currentCaixa?.sangrias || []).reduce((s, sg) => s + sg.valor, 0);
      setModalContado(String(expectedCash.toFixed(2)));
    } else if (modal.type === 'sangria') {
      setModalSangriaValor('');
      setModalSangriaMotivo('Pagamento de despesa / fornecedor');
    } else if (modal.type === 'usuario_form') {
      const existing = modal.id ? usuarios[modal.id] : null;
      setModalUserNome(existing?.nome || '');
      setModalUserUsuario(existing?.usuario || '');
      setModalUserSenha(existing?.senha || '');
      setModalUserCargo(existing?.cargo || 'caixa');
    } else if (modal.type === 'produto') {
      const existing = modal.id ? produtos[modal.id] : null;
      setModalProdNome(existing?.nome || '');
      setModalProdTipo(existing?.tipo || 'branco');
      setModalProdPreco(existing ? String(existing.preco) : '');
      setModalProdCusto(existing ? String(existing.custo) : '');
      setModalProdMinimo(existing ? String(existing.minimo) : '5');
      setModalProdEstoqueIni('');
    } else if (modal.type === 'mov') {
      const p = produtos[modal.id];
      setModalMovQtd('');
      setModalMovCustoUnit(p ? String(p.custo || '') : '');
      setModalMovObs('');
    } else if (modal.type === 'cliente') {
      const existing = modal.id ? clientes[modal.id] : null;
      setModalCliNome(existing?.nome || modal.preName || '');
      setModalCliTel(existing?.tel || '');
      setModalCliEnd(existing?.end || '');
      setModalCliLimite(existing ? (existing.limite ? String(existing.limite) : '') : '');
      setModalCliObs(existing?.obs || '');
    } else if (modal.type === 'receber') {
      setModalReceberFormaPag('Dinheiro');
    }
  };

  // Toast helper
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Login handlers
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = loginUser.trim().toLowerCase();
    const p = loginPass.trim();
    if (!u || !p) {
      setLoginError('Preencha o usuário e a senha.');
      return;
    }

    const foundUser = Object.values(usuarios).find(
      x => x.usuario.toLowerCase() === u && x.senha === p
    );

    if (foundUser) {
      setCurrentUser(foundUser);
      sessionStorage.setItem('odg_current_user', JSON.stringify(foundUser));
      setLoginError('');
    } else if (u === 'admin' && p === '123') {
      setCurrentUser(DEFAULT_ADMIN);
      sessionStorage.setItem('odg_current_user', JSON.stringify(DEFAULT_ADMIN));
      setLoginError('');
    } else {
      setLoginError('Usuário ou senha incorretos.');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('odg_current_user');
    setCurrentUser(null);
  };

  // Helpers
  const brl = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const qn = (v: number) => (v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const dd = (ts: number) => new Date(ts).toLocaleDateString('pt-BR');
  const dt = (ts: number) => new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  const prodsList = useMemo(() => Object.values(produtos).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [produtos]);
  const vendasList = useMemo(() => Object.values(vendas).sort((a, b) => b.ts - a.ts), [vendas]);
  const clisList = useMemo(() => Object.values(clientes).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [clientes]);

  const lowStockCount = useMemo(() => prodsList.filter(p => (p.estoque || 0) <= (p.minimo || 0)).length, [prodsList]);

  // Today's sales (for cash register)
  const todayStartTs = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);

  const todayVendas = useMemo(() => {
    return vendasList.filter(v => v.ts >= todayStartTs && v.status !== 'cancelada');
  }, [vendasList, todayStartTs]);

  const todayDinheiroTotal = useMemo(() => {
    return todayVendas.filter(v => v.pag === 'Dinheiro').reduce((s, v) => s + v.total, 0);
  }, [todayVendas]);

  const totalSangriasHoje = useMemo(() => {
    if (!currentCaixa?.sangrias) return 0;
    return currentCaixa.sangrias.reduce((s, sg) => s + sg.valor, 0);
  }, [currentCaixa]);

  // Customer finder helper
  const findClientByName = (name: string) => {
    const k = name.trim().toLowerCase();
    if (!k) return null;
    return Object.values(clientes).find(c => c.nome.trim().toLowerCase() === k) || null;
  };

  const getClientKey = (v: Sale) => {
    if (v.clienteId && clientes[v.clienteId]) return v.clienteId;
    const found = findClientByName(v.cliente);
    if (found) return found.id;
    return 'n:' + (v.cliente || 'Sem nome').trim().toLowerCase();
  };

  const abertasVendas = useMemo(() => {
    return vendasList.filter(v => v.pag === 'Fiado' && v.status !== 'cancelada' && !v.fiadoPago);
  }, [vendasList]);

  const debtOfClient = (clientId: string) => {
    return abertasVendas
      .filter(v => getClientKey(v) === clientId)
      .reduce((sum, v) => sum + (v.total || 0), 0);
  };

  // WhatsApp link generator
  const getWhatsAppLink = (tel: string, nome: string, total: number) => {
    let d = tel.replace(/\D/g, '');
    if (d.length === 10 || d.length === 11) d = '55' + d;
    if (d.length < 12) return '';
    const msg = `Olá, ${nome}! Aqui é da OVOS DO GRANDE. Seu saldo de fiado em aberto é de ${brl(total)}. Obrigado!`;
    return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`;
  };

  // Cart logic
  const handleAddCart = (id: string, delta: number) => {
    if (!currentCaixa || currentCaixa.status !== 'aberto') {
      showToast('⚠️ O caixa do dia precisa estar aberto para realizar vendas.');
      setTab('caixa');
      return;
    }
    const p = produtos[id];
    if (!p) return;
    const current = cart[id] || 0;
    const next = current + delta;
    if (next > (p.estoque || 0)) {
      showToast(`Só há ${qn(p.estoque)} em estoque de ${p.nome}`);
      return;
    }
    const newCart = { ...cart };
    if (next <= 0) {
      delete newCart[id];
    } else {
      newCart[id] = next;
    }
    setCart(newCart);
  };

  const handleClearCart = () => {
    setCart({});
    setDescInput('');
    setRecInput('');
    setCliInput('');
    setPag('Dinheiro');
  };

  // Calculations
  const cartEntries = Object.entries(cart);
  const cartSubtotal = cartEntries.reduce((sum, [id, q]) => sum + q * (produtos[id]?.preco || 0), 0);
  const discount = Math.min(parseFloat(descInput.replace(',', '.')) || 0, cartSubtotal);
  const cartTotal = Math.max(0, cartSubtotal - discount);
  const recVal = parseFloat(recInput.replace(',', '.')) || cartTotal;
  const trocoVal = recVal >= cartTotal ? recVal - cartTotal : 0;

  const matchedCustomer = findClientByName(cliInput);
  const clientDebt = matchedCustomer ? debtOfClient(matchedCustomer.id) : 0;
  const isOverLimit = pag === 'Fiado' && matchedCustomer && matchedCustomer.limite > 0 && (clientDebt + cartTotal > matchedCustomer.limite);

  // Finalize Sale
  const handleFinalizeSale = async () => {
    if (busy) return;
    if (!currentCaixa || currentCaixa.status !== 'aberto') {
      showToast('⚠️ O caixa do dia precisa estar aberto para realizar vendas.');
      setTab('caixa');
      return;
    }
    if (cartEntries.length === 0) {
      showToast('A venda está vazia');
      return;
    }
    for (const [id, q] of cartEntries) {
      const p = produtos[id];
      if (!p || q > (p.estoque || 0)) {
        showToast(`Estoque insuficiente de ${p?.nome || 'produto'}`);
        return;
      }
    }
    const cliName = cliInput.trim();
    if (pag === 'Fiado' && !cliName) {
      showToast('Escolha o cliente para vender fiado');
      return;
    }
    const cr = findClientByName(cliName);
    if (pag === 'Fiado' && !cr) {
      openModal({ type: 'cliente', preName: cliName });
      showToast('Cadastre o cliente para vender fiado');
      return;
    }
    if (pag === 'Fiado' && cr && cr.limite > 0) {
      const dv = debtOfClient(cr.id);
      if (dv + cartTotal > cr.limite) {
        openModal({
          type: 'ask',
          msg: `${cr.nome} já deve ${brl(dv)}. Com esta venda passa do limite de ${brl(cr.limite)}. Vender mesmo assim?`,
          label: 'Vender mesmo assim',
          onConfirm: () => executeFinalize(cr, cliName)
        });
        return;
      }
    }
    await executeFinalize(cr, cliName);
  };

  const executeFinalize = async (cr: Customer | null, cliName: string) => {
    setBusy(true);
    try {
      const itens: SaleItem[] = cartEntries.map(([id, q]) => {
        const p = produtos[id];
        return {
          id,
          nome: p.nome,
          qtd: q,
          preco: p.preco,
          custo: p.custo
        };
      });

      const nextNum = Math.max(0, ...Object.values(vendas).map(v => v.num || 0)) + 1;
      const newSale: Sale = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        num: nextNum,
        ts: Date.now(),
        itens,
        subtotal: cartSubtotal,
        desconto: discount,
        total: cartTotal,
        pag,
        cliente: cr ? cr.nome : cliName,
        clienteId: cr ? cr.id : '',
        recebido: pag === 'Dinheiro' ? recVal : cartTotal,
        troco: pag === 'Dinheiro' ? trocoVal : 0,
        status: 'ok',
        fiadoPago: pag !== 'Fiado',
        operador: currentUser?.nome || currentUser?.usuario || 'Caixa'
      };

      await setDoc(doc(db, 'vendas', newSale.id), newSale);

      for (const item of itens) {
        const p = produtos[item.id];
        if (p) {
          const updated = { ...p, estoque: Math.max(0, p.estoque - item.qtd) };
          await setDoc(doc(db, 'produtos', p.id), updated);
        }
      }

      handleClearCart();
      setActiveModal({ type: 'cupom', sale: newSale });
      showToast('Venda finalizada com sucesso!');
    } catch {
      showToast('Erro ao finalizar venda na nuvem');
    } finally {
      setBusy(false);
    }
  };

  // Cupom text generator
  const generateCupomText = (v: Sale) => {
    const W = 32;
    const center = (s: string) => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s;
    const hr = '-'.repeat(W);
    const line = (a: string, b: string) => {
      a = String(a);
      b = String(b);
      const sp = W - a.length - b.length;
      return sp >= 1 ? a + ' '.repeat(sp) + b : a + '\n' + ' '.repeat(Math.max(0, W - b.length)) + b;
    };
    const t = [
      center('OVOS DO GRANDE'),
      center('Cupom de venda nº ' + v.num),
      center(dt(v.ts)),
      hr
    ];
    for (const i of v.itens) {
      t.push(i.nome, line(`  ${qn(i.qtd)} x ${brl(i.preco)}`, brl(i.qtd * i.preco)));
    }
    t.push(hr, line('Subtotal', brl(v.subtotal)));
    if (v.desconto) t.push(line('Desconto', '- ' + brl(v.desconto)));
    t.push(line('TOTAL', brl(v.total)), line('Pagamento', v.pag));
    if (v.pag === 'Dinheiro' && v.recebido > v.total) {
      t.push(line('Recebido', brl(v.recebido)), line('Troco', brl(v.troco)));
    }
    if (v.cliente) t.push(line('Cliente', v.cliente));
    if (v.operador) t.push(line('Operador', v.operador));
    if (v.status === 'cancelada') t.push(hr, center('*** VENDA CANCELADA ***'));
    t.push(hr, center('Não é documento fiscal'), center('Obrigado pela preferência!'));
    return t.join('\n');
  };

  // Cancel sale
  const handleCancelSale = (saleId: string) => {
    const v = vendas[saleId];
    if (!v || v.status === 'cancelada') return;
    setActiveModal({
      type: 'ask',
      msg: `Cancelar a venda nº ${v.num} de ${brl(v.total)}? Os produtos voltarão para o estoque.`,
      label: 'Cancelar venda',
      onConfirm: async () => {
        try {
          await setDoc(doc(db, 'vendas', saleId), { ...v, status: 'cancelada', canceladaEm: Date.now() });
          for (const i of v.itens) {
            const p = produtos[i.id];
            if (p) {
              await setDoc(doc(db, 'produtos', p.id), { ...p, estoque: p.estoque + i.qtd });
            }
          }
          showToast('Venda cancelada e estoque devolvido.');
        } catch {
          showToast('Erro ao cancelar venda.');
        }
      }
    });
  };

  const isDark = theme === 'dark';

  // If not logged in, render Login Screen
  if (!currentUser) {
    return (
      <div className={`min-h-screen ${isDark ? 'bg-[#15120c] text-[#f3eee3]' : 'bg-[#fcfbf9] text-[#1c1810]'} flex items-center justify-center p-4 transition-colors duration-200`}>
        <div className="w-full max-w-md bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-3">
            <div className="inline-block py-1">
              <img
                src="/logo.png"
                alt="Ovos do Grande"
                className="h-20 w-auto mx-auto object-contain mix-blend-multiply dark:mix-blend-screen"
              />
            </div>
            <h1 className="text-2xl font-extrabold font-['Archivo'] tracking-tight">Acesso ao Sistema</h1>
            <p className="text-sm text-neutral-500">Entre com seu usuário e senha para acessar o PDV.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {loginError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 rounded-xl text-sm font-semibold">
                {loginError}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-neutral-500 mb-1 block">Usuário</label>
              <div className="relative">
                <User className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  required
                  value={loginUser}
                  onChange={e => setLoginUser(e.target.value)}
                  placeholder="Ex: admin"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-neutral-500 mb-1 block">Senha</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-400" />
                <input
                  type="password"
                  required
                  value={loginPass}
                  onChange={e => setLoginPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-['Archivo'] font-extrabold rounded-xl text-base shadow-lg transition-all"
            >
              Entrar no Sistema
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#15120c] text-[#f3eee3]' : 'bg-[#fcfbf9] text-[#1c1810]'} transition-colors duration-200`}>
      {/* Header */}
      <header className={`border-b-4 border-[#e89b24] ${isDark ? 'bg-[#1e1910]' : 'bg-white'} shadow-sm`}>
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center py-1">
            <img
              src="/logo.png"
              alt="Ovos do Grande — Jesus é o nosso rei"
              className="h-16 sm:h-20 w-auto object-contain mix-blend-multiply dark:mix-blend-screen"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              <User className="w-4 h-4 text-[#e89b24]" />
              <span>{currentUser.nome} ({currentUser.cargo})</span>
            </div>

            {currentUser.cargo === 'admin' && (
              <button
                onClick={() => setActiveModal({ type: 'usuarios' })}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                title="Gerenciar Usuários"
              >
                <Shield className="w-4 h-4 text-[#e89b24]" />
                <span className="hidden sm:inline">Usuários</span>
              </button>
            )}

            <button
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Alternar tema"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-neutral-700" />}
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Sair do sistema"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* Navigation */}
        <div className="max-w-7xl mx-auto px-4">
          <nav className="flex gap-2 overflow-x-auto pb-3" aria-label="Seções">
            {[
              { id: 'vender', label: 'Vender', icon: ShoppingCart },
              { id: 'estoque', label: 'Estoque', icon: Package, badge: lowStockCount },
              { id: 'vendas', label: 'Vendas', icon: TrendingUp },
              { id: 'fiado', label: 'Clientes e Fiado', icon: Users },
              { id: 'caixa', label: 'Caixa do Dia', icon: Wallet, badge: currentCaixa?.status === 'aberto' ? 0 : 1 }
            ].map(item => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as any)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-sm transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#1c1810] text-[#e89b24] dark:bg-[#f3eee3] dark:text-[#1c1810] shadow-md'
                      : 'hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.id === 'caixa' && (!currentCaixa || currentCaixa.status !== 'aberto') && (
                    <span className="ml-1 px-1.5 py-0.5 text-xs bg-red-600 text-white rounded-full">
                      Fechado
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6 pb-24">
        {/* VENDER TAB */}
        {tab === 'vender' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Products catalog */}
            <div className="lg:col-span-2 space-y-4">
              {(!currentCaixa || currentCaixa.status !== 'aberto') && (
                <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-500" />
                    <div>
                      <div className="font-bold text-red-700 dark:text-red-300">Caixa Fechado</div>
                      <div className="text-xs text-red-600 dark:text-red-400">Você precisa abrir o caixa do dia com o fundo de troco para realizar vendas.</div>
                    </div>
                  </div>
                  <button
                    onClick={() => setTab('caixa')}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm shadow"
                  >
                    Abrir Caixa
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3.5 top-3.5 w-5 h-5 text-neutral-400" />
                <input
                  type="search"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Buscar produto por nome..."
                  className="w-full pl-11 pr-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                  aria-label="Buscar produto"
                />
              </div>

              {prodsList.some(p => p.exemplo) && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl text-sm text-amber-800 dark:text-amber-300 flex items-center justify-between">
                  <span>Produtos de exemplo na nuvem. Ajuste em <strong>Estoque &gt; Editar</strong> ou cadastre os seus.</span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {prodsList
                  .filter(p => !busca || p.nome.toLowerCase().includes(busca.toLowerCase()))
                  .map(p => {
                    const est = p.estoque || 0;
                    const inCart = cart[p.id] || 0;
                    const isLow = est <= (p.minimo || 0);
                    const disabled = est - inCart <= 0 || !currentCaixa || currentCaixa.status !== 'aberto';
                    const tConfig = TIPOS[p.tipo] || TIPOS.outro;

                    return (
                      <button
                        key={p.id}
                        disabled={disabled}
                        onClick={() => handleAddCart(p.id, 1)}
                        className={`relative text-left p-4 rounded-2xl border-2 transition-all flex flex-col justify-between min-h-[160px] ${
                          disabled
                            ? 'opacity-50 cursor-not-allowed bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
                            : 'bg-white dark:bg-[#221d14] border-neutral-200 dark:border-neutral-800 hover:border-[#e89b24] shadow-sm hover:shadow-md'
                        }`}
                      >
                        {inCart > 0 && (
                          <span className="absolute top-3 right-3 bg-[#e89b24] text-[#1c1810] font-extrabold w-7 h-7 rounded-full flex items-center justify-center text-xs shadow">
                            {inCart}
                          </span>
                        )}
                        <div>
                          <div
                            className="w-8 h-8 rounded-lg mb-2 flex items-center justify-center font-bold text-xs"
                            style={{ backgroundColor: tConfig[1], color: tConfig[2] }}
                          >
                            🥚
                          </div>
                          <h3 className="font-semibold text-sm line-clamp-2 leading-snug">{p.nome}</h3>
                        </div>
                        <div>
                          <div className="font-['Archivo'] font-extrabold text-xl text-[#e89b24]">{brl(p.preco)}</div>
                          <div className={`text-xs ${isLow ? 'text-red-500 font-bold' : 'text-neutral-500'}`}>
                            {est > 0 ? `Estoque: ${qn(est)}` : 'Sem estoque'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>

              {prodsList.length === 0 && (
                <div className="text-center py-12 border-2 border-dashed border-neutral-300 dark:border-neutral-800 rounded-2xl p-6">
                  <Package className="w-12 h-12 mx-auto text-neutral-400 mb-2" />
                  <p className="text-neutral-600 dark:text-neutral-400 font-medium">Nenhum produto cadastrado na nuvem.</p>
                  <button
                    onClick={() => setTab('estoque')}
                    className="mt-3 px-4 py-2 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm"
                  >
                    Cadastrar primeiro produto
                  </button>
                </div>
              )}
            </div>

            {/* Cart & Checkout */}
            <div className="bg-white dark:bg-[#221d14] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-5 shadow-lg space-y-4 lg:sticky lg:top-6">
              <h2 className="text-xl font-bold font-['Archivo']">Venda atual</h2>

              {/* Items list */}
              <div className="space-y-3 max-h-[240px] overflow-y-auto pr-1">
                {cartEntries.length > 0 ? (
                  cartEntries.map(([id, qty]) => {
                    const p = produtos[id];
                    if (!p) return null;
                    return (
                      <div key={id} className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800 gap-2">
                        <div>
                          <div className="font-semibold text-sm">{p.nome}</div>
                          <div className="text-xs text-neutral-500">
                            {brl(p.preco)} cada · <span className="font-bold text-[#e89b24]">{brl(qty * p.preco)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                          <button
                            onClick={() => handleAddCart(id, -1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-neutral-700 shadow-sm font-bold text-sm"
                            aria-label="Diminuir"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={qty}
                            onChange={e => {
                              const val = parseInt(e.target.value, 10);
                              if (isNaN(val) || val <= 0) {
                                const nc = { ...cart };
                                delete nc[id];
                                setCart(nc);
                              } else {
                                if (val > (p.estoque || 0)) {
                                  showToast(`Estoque máximo: ${qn(p.estoque)}`);
                                  return;
                                }
                                setCart({ ...cart, [id]: val });
                              }
                            }}
                            className="w-12 text-center font-bold text-sm bg-transparent border-0 focus:outline-none"
                          />
                          <button
                            onClick={() => handleAddCart(id, 1)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-white dark:bg-neutral-700 shadow-sm font-bold text-sm"
                            aria-label="Aumentar"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-neutral-400 text-sm py-6 text-center">Toque nos produtos ao lado para iniciar a venda.</p>
                )}
              </div>

              {/* Totals */}
              <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-sm">
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Subtotal</span>
                  <span className="font-semibold">{brl(cartSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-neutral-600 dark:text-neutral-400">Desconto (R$)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={descInput}
                    onChange={e => setDescInput(e.target.value)}
                    placeholder="0,00"
                    className="w-28 text-right py-1 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                  />
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <span className="font-bold text-base">Total</span>
                  <span className="font-['Archivo'] font-extrabold text-2xl text-[#e89b24]">{brl(cartTotal)}</span>
                </div>
              </div>

              {/* Payment methods */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Forma de Pagamento</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAGS.map(p => (
                    <button
                      key={p}
                      onClick={() => setPag(p)}
                      className={`py-2 px-2 text-xs font-bold rounded-xl border transition-all ${
                        pag === p
                          ? 'bg-[#e89b24] text-[#1c1810] border-[#e89b24] shadow-sm'
                          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cash received & change */}
              {pag === 'Dinheiro' && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Valor Recebido (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={recInput}
                    onChange={e => setRecInput(e.target.value)}
                    placeholder="Ex: 50.00"
                    className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                  />
                  {recVal > 0 && (
                    <div className="flex justify-between items-center pt-1 text-sm font-semibold">
                      <span>Troco:</span>
                      <span className={recVal >= cartTotal ? 'text-green-600 font-bold text-lg' : 'text-red-500'}>
                        {recVal >= cartTotal ? brl(trocoVal) : `Falta ${brl(cartTotal - recVal)}`}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Customer selection */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wide flex justify-between">
                  <span>Cliente {pag === 'Fiado' && <span className="text-red-500">* obrigatório</span>}</span>
                </label>
                <input
                  type="text"
                  value={cliInput}
                  onChange={e => setCliInput(e.target.value)}
                  placeholder={pag === 'Fiado' ? 'Nome do cliente (obrigatório)' : 'Nome do cliente (opcional)'}
                  list="clis-list"
                  className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                />
                <datalist id="clis-list">
                  {clisList.map(c => <option key={c.id} value={c.nome} />)}
                </datalist>

                {matchedCustomer && (
                  <div className="text-xs text-neutral-500 bg-neutral-50 dark:bg-neutral-900 p-2 rounded-lg space-y-0.5">
                    <div>{matchedCustomer.tel && `${matchedCustomer.tel} · `} Fiado em aberto: <b>{brl(clientDebt)}</b> {matchedCustomer.limite > 0 && `· Limite: ${brl(matchedCustomer.limite)}`}</div>
                    {isOverLimit && <div className="text-red-500 font-bold">⚠️ Esta venda passa do limite de crédito do cliente.</div>}
                  </div>
                )}
                {!matchedCustomer && cliInput.trim() && pag === 'Fiado' && (
                  <button
                    onClick={() => setActiveModal({ type: 'cliente', preName: cliInput.trim() })}
                    className="text-xs text-[#e89b24] font-bold hover:underline mt-1 block"
                  >
                    + Cadastrar "{cliInput.trim()}" agora
                  </button>
                )}
              </div>

              {/* Action buttons */}
              <div className="space-y-2 pt-2">
                <button
                  onClick={handleFinalizeSale}
                  disabled={cartEntries.length === 0 || busy || !currentCaixa || currentCaixa.status !== 'aberto'}
                  className="w-full py-3.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-['Archivo'] font-extrabold rounded-xl text-base shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <Check className="w-5 h-5" />
                  <span>Finalizar Venda</span>
                </button>
                {cartEntries.length > 0 && (
                  <button
                    onClick={handleClearCart}
                    className="w-full py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                  >
                    Limpar venda
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ESTOQUE TAB */}
        {tab === 'estoque' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold font-['Archivo']">Controle de Estoque</h2>
                <p className="text-sm text-neutral-500">Gerencie seus produtos, custos, preços e movimentações na nuvem.</p>
              </div>
              <button
                onClick={() => setActiveModal({ type: 'produto' })}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl shadow transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Produto</span>
              </button>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                <span className="text-xs text-neutral-500 font-medium">Produtos Cadastrados</span>
                <div className="text-2xl font-['Archivo'] font-extrabold mt-1">{prodsList.length}</div>
              </div>
              <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                <span className="text-xs text-neutral-500 font-medium">Total em Estoque</span>
                <div className="text-2xl font-['Archivo'] font-extrabold mt-1">
                  {qn(prodsList.reduce((s, p) => s + (p.estoque || 0), 0))} un.
                </div>
              </div>
              <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                <span className="text-xs text-neutral-500 font-medium">Valor em Estoque (Custo)</span>
                <div className="text-2xl font-['Archivo'] font-extrabold mt-1">
                  {brl(prodsList.reduce((s, p) => s + (p.estoque || 0) * (p.custo || 0), 0))}
                </div>
              </div>
              <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                <span className="text-xs text-neutral-500 font-medium">Abaixo do Mínimo</span>
                <div className={`text-2xl font-['Archivo'] font-extrabold mt-1 ${lowStockCount > 0 ? 'text-red-500' : ''}`}>
                  {lowStockCount}
                </div>
              </div>
            </div>

            {/* Products Table */}
            <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                      <th className="py-3 px-4 font-semibold">Produto</th>
                      <th className="py-3 px-4 font-semibold text-right">Estoque</th>
                      <th className="py-3 px-4 font-semibold text-right">Mínimo</th>
                      <th className="py-3 px-4 font-semibold text-right">Preço Venda</th>
                      <th className="py-3 px-4 font-semibold text-right">Custo</th>
                      <th className="py-3 px-4 font-semibold text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prodsList.map(p => {
                      const est = p.estoque || 0;
                      const isLow = est <= (p.minimo || 0);
                      const tConfig = TIPOS[p.tipo] || TIPOS.outro;
                      return (
                        <tr key={p.id} className="border-b border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold"
                                style={{ backgroundColor: tConfig[1], color: tConfig[2] }}
                              >
                                🥚
                              </span>
                              <span className="font-semibold">{p.nome}</span>
                            </div>
                          </td>
                          <td className={`py-3 px-4 text-right font-bold ${isLow ? 'text-red-500' : ''}`}>
                            {qn(est)} {isLow && <span className="text-xs block text-red-500">repor</span>}
                          </td>
                          <td className="py-3 px-4 text-right">{qn(p.minimo)}</td>
                          <td className="py-3 px-4 text-right font-bold text-[#e89b24]">{brl(p.preco)}</td>
                          <td className="py-3 px-4 text-right text-neutral-500">{brl(p.custo)}</td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'entrada' })}
                                className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-xs font-semibold"
                              >
                                Entrada
                              </button>
                              <button
                                onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'perda' })}
                                className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-xs font-semibold text-red-500"
                              >
                                Perda
                              </button>
                              <button
                                onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'contagem' })}
                                className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-xs font-semibold"
                              >
                                Contar
                              </button>
                              <button
                                onClick={() => setActiveModal({ type: 'produto', id: p.id })}
                                className="p-1 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-lg"
                                title="Editar produto"
                              >
                                <Edit3 className="w-4 h-4 text-neutral-500" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {prodsList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-neutral-400">Nenhum produto cadastrado na nuvem.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent movements */}
            <div className="space-y-3">
              <h3 className="text-lg font-bold font-['Archivo']">Últimas Movimentações de Estoque</h3>
              <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                        <th className="py-3 px-4 font-semibold">Data/Hora</th>
                        <th className="py-3 px-4 font-semibold">Produto</th>
                        <th className="py-3 px-4 font-semibold">Tipo</th>
                        <th className="py-3 px-4 font-semibold text-right">Qtd</th>
                        <th className="py-3 px-4 font-semibold">Obs. / Fornecedor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.values(movs)
                        .sort((a, b) => b.ts - a.ts)
                        .slice(0, 15)
                        .map(m => (
                          <tr key={m.id} className="border-b border-neutral-100 dark:border-neutral-800">
                            <td className="py-3 px-4 text-neutral-500">{dt(m.ts)}</td>
                            <td className="py-3 px-4 font-semibold">{m.nome}</td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                m.tipo === 'entrada' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' :
                                m.tipo === 'perda' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' :
                                'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                              }`}>
                                {m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'perda' ? 'Perda' : 'Contagem'}
                              </span>
                            </td>
                            <td className={`py-3 px-4 text-right font-bold ${m.tipo === 'perda' ? 'text-red-500' : ''}`}>
                              {m.tipo === 'perda' ? '-' : m.tipo === 'entrada' ? '+' : ''}{qn(m.qtd)}
                            </td>
                            <td className="py-3 px-4 text-neutral-500">{m.obs || '—'}</td>
                          </tr>
                        ))}
                      {Object.keys(movs).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-neutral-400">Nenhuma movimentação registrada na nuvem.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VENDAS TAB */}
        {tab === 'vendas' && (() => {
          const t0 = new Date();
          t0.setHours(0, 0, 0, 0);
          const from = periodo === 'hoje' ? +t0 : periodo === '7' ? +t0 - 6 * 864e5 : periodo === '30' ? +t0 - 29 * 864e5 : 0;
          const filteredVendas = vendasList.filter(v => v.ts >= from);
          const activeVendas = filteredVendas.filter(v => v.status !== 'cancelada');

          const faturamento = activeVendas.reduce((s, v) => s + (v.total || 0), 0);
          const custoTotal = activeVendas.reduce((s, v) => s + v.itens.reduce((acc, i) => acc + i.qtd * (i.custo || 0), 0), 0);
          const perdasCusto = Object.values(movs)
            .filter(m => m.tipo === 'perda' && m.ts >= from)
            .reduce((s, m) => s + m.qtd * (m.custo || 0), 0);
          const ticketMedio = activeVendas.length > 0 ? faturamento / activeVendas.length : 0;

          const byPag: Record<string, number> = {};
          const byProd: Record<string, { q: number; v: number }> = {};
          activeVendas.forEach(v => {
            byPag[v.pag] = (byPag[v.pag] || 0) + (v.total || 0);
            v.itens.forEach(i => {
              if (!byProd[i.nome]) byProd[i.nome] = { q: 0, v: 0 };
              byProd[i.nome].q += i.qtd;
              byProd[i.nome].v += i.qtd * i.preco;
            });
          });

          const maxPagVal = Math.max(1, ...Object.values(byPag));
          const sortedProds = Object.entries(byProd).sort((a, b) => b[1].v - a[1].v).slice(0, 6);
          const maxProdVal = Math.max(1, ...sortedProds.map(x => x[1].v));

          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold font-['Archivo']">Relatório de Vendas (Nuvem)</h2>
                  <p className="text-sm text-neutral-500">Acompanhe faturamento, lucro bruto e desempenho sincronizados.</p>
                </div>
                <select
                  value={periodo}
                  onChange={e => setPeriodo(e.target.value as any)}
                  className="py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] text-sm font-semibold"
                >
                  <option value="hoje">Hoje</option>
                  <option value="7">Últimos 7 dias</option>
                  <option value="30">Últimos 30 dias</option>
                  <option value="tudo">Todo o período</option>
                </select>
              </div>

              {/* Metrics */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Faturamento</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-[#e89b24]">{brl(faturamento)}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Qtd. Vendas</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1">{activeVendas.length}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Ticket Médio</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1">{brl(ticketMedio)}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Lucro Bruto Est.</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-green-600">{brl(faturamento - custoTotal)}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Perdas (Custo)</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-red-500">{brl(perdasCusto)}</div>
                </div>
              </div>

              {/* Charts grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                  <h3 className="font-bold text-lg font-['Archivo']">Por Forma de Pagamento</h3>
                  <div className="space-y-3">
                    {Object.entries(byPag).map(([p, val]) => (
                      <div key={p} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-semibold">{p}</span>
                          <span className="font-bold">{brl(val)}</span>
                        </div>
                        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                          <div className="h-full bg-[#e89b24] rounded-full" style={{ width: `${(val / maxPagVal) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                    {Object.keys(byPag).length === 0 && <p className="text-neutral-400 text-sm">Sem vendas no período.</p>}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                  <h3 className="font-bold text-lg font-['Archivo']">Produtos Mais Vendidos</h3>
                  <div className="space-y-3">
                    {sortedProds.map(([nome, data]) => (
                      <div key={nome} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-semibold truncate pr-2">{nome}</span>
                          <span className="font-bold whitespace-nowrap">{qn(data.q)} un. ({brl(data.v)})</span>
                        </div>
                        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                          <div className="h-full bg-[#e89b24] rounded-full" style={{ width: `${(data.v / maxProdVal) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                    {sortedProds.length === 0 && <p className="text-neutral-400 text-sm">Sem vendas no período.</p>}
                  </div>
                </div>
              </div>

              {/* Vendas table */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold font-['Archivo']">Histórico de Vendas</h3>
                <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                          <th className="py-3 px-4 font-semibold">Nº</th>
                          <th className="py-3 px-4 font-semibold">Data/Hora</th>
                          <th className="py-3 px-4 font-semibold">Itens</th>
                          <th className="py-3 px-4 font-semibold">Pagamento</th>
                          <th className="py-3 px-4 font-semibold text-right">Total</th>
                          <th className="py-3 px-4 font-semibold text-center">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredVendas.slice(0, 100).map(v => {
                          const canc = v.status === 'cancelada';
                          return (
                            <tr key={v.id} className={`border-b border-neutral-100 dark:border-neutral-800 ${canc ? 'opacity-60 bg-neutral-50 dark:bg-neutral-900/20' : ''}`}>
                              <td className="py-3 px-4 font-semibold">#{v.num}</td>
                              <td className="py-3 px-4 text-neutral-500">{dt(v.ts)}</td>
                              <td className="py-3 px-4">
                                <span className={canc ? 'line-through' : ''}>
                                  {v.itens.map(i => `${qn(i.qtd)}× ${i.nome}`).join(', ')}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div>{v.pag} {v.pag === 'Fiado' && (v.fiadoPago ? '· pago' : '· em aberto')}</div>
                                {v.cliente && <div className="text-xs text-neutral-500">{v.cliente}</div>}
                                {v.operador && <div className="text-[11px] text-neutral-400">Op: {v.operador}</div>}
                              </td>
                              <td className="py-3 px-4 text-right font-bold">
                                <span className={canc ? 'line-through text-neutral-400' : 'text-[#e89b24]'}>{brl(v.total)}</span>
                                {canc && <span className="block text-xs text-red-500 font-normal">Cancelada</span>}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    onClick={() => setActiveModal({ type: 'cupom', sale: v })}
                                    className="px-3 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-xs font-semibold"
                                  >
                                    Cupom
                                  </button>
                                  {!canc && (
                                    <button
                                      onClick={() => handleCancelSale(v.id)}
                                      className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 rounded-lg text-xs font-semibold"
                                    >
                                      Cancelar
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredVendas.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-neutral-400">Nenhuma venda encontrada neste período.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* FIADO TAB */}
        {tab === 'fiado' && (() => {
          const fiadoGroups: Record<string, { nome: string; tel: string; vs: Sale[]; t: number }> = {};
          abertasVendas.forEach(v => {
            const k = getClientKey(v);
            const cc = clientes[k];
            if (!fiadoGroups[k]) {
              fiadoGroups[k] = {
                nome: cc?.nome || v.cliente || 'Sem nome',
                tel: cc?.tel || '',
                vs: [],
                t: 0
              };
            }
            fiadoGroups[k].vs.push(v);
            fiadoGroups[k].t += v.total || 0;
          });

          const groupsList = Object.entries(fiadoGroups).sort((a, b) => b[1].t - a[1].t);
          const totalAReceber = groupsList.reduce((s, [, o]) => s + o.t, 0);

          const filteredClis = clisList.filter(c =>
            !buscaCli || c.nome.toLowerCase().includes(buscaCli.toLowerCase()) || c.tel.includes(buscaCli)
          );

          const pagosRecentes = vendasList
            .filter(v => v.pag === 'Fiado' && v.status !== 'cancelada' && v.fiadoPago && v.pagoEm)
            .sort((a, b) => (b.pagoEm || 0) - (a.pagoEm || 0))
            .slice(0, 15);

          const recebido30d = pagosRecentes
            .filter(v => (v.pagoEm || 0) >= Date.now() - 30 * 864e5)
            .reduce((s, v) => s + v.total, 0);

          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold font-['Archivo']">Clientes e Fiado (Nuvem)</h2>
                  <p className="text-sm text-neutral-500">Controle contas em aberto e limites sincronizados em tempo real.</p>
                </div>
                <button
                  onClick={() => setActiveModal({ type: 'cliente' })}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl shadow transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Cliente</span>
                </button>
              </div>

              {/* Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Total a Receber (Fiado)</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-red-500">{brl(totalAReceber)}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Clientes com Fiado</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1">{groupsList.length}</div>
                </div>
                <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                  <span className="text-xs text-neutral-500 font-medium">Recebido nos Últimos 30 Dias</span>
                  <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-green-600">{brl(recebido30d)}</div>
                </div>
              </div>

              {/* Contas em Aberto */}
              <div className="space-y-3">
                <h3 className="text-lg font-bold font-['Archivo']">Contas em Aberto</h3>
                <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                          <th className="py-3 px-4 font-semibold">Cliente</th>
                          <th className="py-3 px-4 font-semibold">Telefone</th>
                          <th className="py-3 px-4 font-semibold text-right">Compras</th>
                          <th className="py-3 px-4 font-semibold">Desde</th>
                          <th className="py-3 px-4 font-semibold text-right">Deve</th>
                          <th className="py-3 px-4 font-semibold text-center">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupsList.map(([k, o]) => {
                          const waLink = getWhatsAppLink(o.tel, o.nome, o.t);
                          const minTs = Math.min(...o.vs.map(v => v.ts));
                          return (
                            <tr key={k} className="border-b border-neutral-100 dark:border-neutral-800">
                              <td className="py-3 px-4 font-semibold">{o.nome}</td>
                              <td className="py-3 px-4 text-neutral-500">{o.tel || '—'}</td>
                              <td className="py-3 px-4 text-right">{o.vs.length}</td>
                              <td className="py-3 px-4 text-neutral-500">{dd(minTs)}</td>
                              <td className="py-3 px-4 text-right font-bold text-red-500">{brl(o.t)}</td>
                              <td className="py-3 px-4 text-center">
                                <div className="flex items-center justify-center gap-2 flex-wrap">
                                  <button
                                    onClick={() => setActiveModal({ type: 'receber', clienteKey: k })}
                                    className="px-3 py-1.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-lg text-xs shadow-sm"
                                  >
                                    Receber
                                  </button>
                                  {waLink && (
                                    <a
                                      href={waLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg text-xs"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>Cobrar WhatsApp</span>
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {groupsList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-neutral-400">Nenhuma conta de fiado em aberto na nuvem.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Clientes Cadastrados */}
              <div className="space-y-3 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-bold font-['Archivo']">Clientes Cadastrados</h3>
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-3 w-4 h-4 text-neutral-400" />
                    <input
                      type="search"
                      value={buscaCli}
                      onChange={e => setBuscaCli(e.target.value)}
                      placeholder="Buscar cliente..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] text-sm"
                    />
                  </div>
                </div>

                <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                          <th className="py-3 px-4 font-semibold">Nome</th>
                          <th className="py-3 px-4 font-semibold">Telefone</th>
                          <th className="py-3 px-4 font-semibold">Endereço</th>
                          <th className="py-3 px-4 font-semibold text-right">Limite</th>
                          <th className="py-3 px-4 font-semibold text-right">Deve Agora</th>
                          <th className="py-3 px-4 font-semibold text-center">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredClis.map(c => {
                          const dv = debtOfClient(c.id);
                          return (
                            <tr key={c.id} className="border-b border-neutral-100 dark:border-neutral-800">
                              <td className="py-3 px-4">
                                <div className="font-semibold">{c.nome}</div>
                                {c.obs && <div className="text-xs text-neutral-500">{c.obs}</div>}
                              </td>
                              <td className="py-3 px-4 text-neutral-500">{c.tel || '—'}</td>
                              <td className="py-3 px-4 text-neutral-500">{c.end || '—'}</td>
                              <td className="py-3 px-4 text-right">{c.limite > 0 ? brl(c.limite) : 'Sem limite'}</td>
                              <td className={`py-3 px-4 text-right font-bold ${dv > 0 ? 'text-red-500' : 'text-neutral-500'}`}>
                                {brl(dv)}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    onClick={() => setActiveModal({ type: 'cliente', id: c.id })}
                                    className="px-3 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 rounded-lg text-xs font-semibold"
                                  >
                                    Editar
                                  </button>
                                  {dv > 0 && (
                                    <button
                                      onClick={() => setActiveModal({ type: 'receber', clienteKey: c.id })}
                                      className="px-3 py-1 bg-[#e89b24] text-[#1c1810] rounded-lg text-xs font-bold"
                                    >
                                      Receber
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredClis.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-neutral-400">Nenhum cliente encontrado.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Recebidos recentemente */}
              <div className="space-y-3 pt-4">
                <h3 className="text-lg font-bold font-['Archivo']">Recebimentos Recentes</h3>
                <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                          <th className="py-3 px-4 font-semibold">Cliente</th>
                          <th className="py-3 px-4 font-semibold">Recebido em</th>
                          <th className="py-3 px-4 font-semibold">Forma</th>
                          <th className="py-3 px-4 font-semibold text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagosRecentes.map(v => (
                          <tr key={v.id} className="border-b border-neutral-100 dark:border-neutral-800">
                            <td className="py-3 px-4 font-semibold">{v.cliente}</td>
                            <td className="py-3 px-4 text-neutral-500">{dt(v.pagoEm || v.ts)}</td>
                            <td className="py-3 px-4">{v.pagoCom || 'Dinheiro'}</td>
                            <td className="py-3 px-4 text-right font-bold text-green-600">{brl(v.total)}</td>
                          </tr>
                        ))}
                        {pagosRecentes.length === 0 && (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-neutral-400">Nenhum recebimento registrado recentemente.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* CAIXA DO DIA TAB */}
        {tab === 'caixa' && (() => {
          const cx = currentCaixa;
          const isOpen = cx && cx.status === 'aberto';

          // Payment method breakdown for today
          const byPagToday: Record<string, number> = {};
          todayVendas.forEach(v => {
            byPagToday[v.pag] = (byPagToday[v.pag] || 0) + v.total;
          });

          const totalVendasHoje = todayVendas.reduce((s, v) => s + v.total, 0);
          const expectedCashInDrawer = (cx?.fundoTroco || 0) + todayDinheiroTotal - totalSangriasHoje;

           return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold font-['Archivo']">Abertura e Fechamento de Caixa</h2>
                  <p className="text-sm text-neutral-500">Controle o fundo de troco, sangrias e o fechamento do caixa diário.</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {currentUser?.cargo === 'admin' && (
                    <button
                      onClick={() => {
                        setActiveModal({
                          type: 'ask',
                          msg: 'Deseja apagar todas as vendas registradas e zerar o caixa de simulação? Esta ação limpará o histórico de vendas.',
                          label: 'Zerar Vendas e Caixa',
                          onConfirm: async () => {
                            try {
                              for (const v of Object.values(vendas)) {
                                if (v.status !== 'cancelada') {
                                  for (const i of v.itens) {
                                    const p = produtos[i.id];
                                    if (p) {
                                      await setDoc(doc(db, 'produtos', p.id), { ...p, estoque: p.estoque + i.qtd });
                                    }
                                  }
                                }
                                await deleteDoc(doc(db, 'vendas', v.id));
                              }
                              if (currentCaixa) {
                                await deleteDoc(doc(db, 'caixas', todayKey));
                              }
                              setActiveModal(null);
                              showToast('Vendas de simulação limpas e caixa zerado com sucesso!');
                            } catch {
                              showToast('Erro ao zerar dados.');
                            }
                          }
                        });
                      }}
                      className="px-4 py-2.5 bg-red-100 dark:bg-red-950/40 hover:bg-red-200 text-red-700 dark:text-red-300 font-bold rounded-xl text-sm border border-red-300 dark:border-red-900"
                    >
                      🗑️ Zerar Simulação
                    </button>
                  )}
                  {!isOpen ? (
                    <button
                      onClick={() => setActiveModal({ type: 'abrir_caixa' })}
                      className="flex items-center gap-2 px-5 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow transition-all"
                    >
                      <Wallet className="w-5 h-5" />
                      <span>Abrir Caixa do Dia</span>
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => setActiveModal({ type: 'sangria' })}
                        className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 font-bold rounded-xl text-sm"
                      >
                        <ArrowUpRight className="w-4 h-4 text-red-500" />
                        <span>Registrar Sangria (Retirada)</span>
                      </button>
                      <button
                        onClick={() => setActiveModal({ type: 'fechar_caixa' })}
                        className="flex items-center gap-2 px-5 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow transition-all"
                      >
                        <Lock className="w-5 h-5" />
                        <span>Fechar Caixa</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status Banner */}
              <div className={`p-6 rounded-2xl border ${isOpen ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900' : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'}`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">Status do Caixa ({new Date().toLocaleDateString('pt-BR')})</span>
                    <div className={`text-2xl font-['Archivo'] font-extrabold mt-1 ${isOpen ? 'text-green-600' : 'text-amber-600'}`}>
                      {isOpen ? '🟢 Caixa Aberto' : '🔴 Caixa Fechado'}
                    </div>
                    {isOpen && (
                      <div className="text-xs text-neutral-500 mt-1">
                        Aberto às {dt(cx.aberturaTs)} por <b>{cx.operadorAbertura}</b> · Fundo de troco: <b>{brl(cx.fundoTroco)}</b>
                      </div>
                    )}
                  </div>
                  {isOpen && (
                    <div className="flex gap-4 text-right">
                      <div className="bg-white dark:bg-[#221d14] px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
                        <span className="text-xs text-neutral-500 block">Vendas Hoje</span>
                        <span className="text-xl font-bold font-['Archivo'] text-[#e89b24]">{brl(totalVendasHoje)}</span>
                      </div>
                      <div className="bg-white dark:bg-[#221d14] px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
                        <span className="text-xs text-neutral-500 block">Dinheiro em Gaveta (Esp.)</span>
                        <span className="text-xl font-bold font-['Archivo'] text-green-600">{brl(expectedCashInDrawer)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Today payment summary */}
                  <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                    <h3 className="font-bold text-lg font-['Archivo']">Resumo de Vendas por Pagamento (Hoje)</h3>
                    <div className="space-y-3">
                      {PAGS.map(p => {
                        const val = byPagToday[p] || 0;
                        return (
                          <div key={p} className="flex justify-between items-center py-2 border-b border-neutral-100 dark:border-neutral-800 text-sm">
                            <span className="font-semibold">{p}</span>
                            <span className="font-bold text-[#e89b24]">{brl(val)}</span>
                          </div>
                        );
                      })}
                      <div className="flex justify-between items-center pt-2 font-bold text-base">
                        <span>Total Geral Hoje</span>
                        <span>{brl(totalVendasHoje)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Sangrias / Retiradas */}
                  <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                    <h3 className="font-bold text-lg font-['Archivo']">Sangrias / Retiradas de Caixa</h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {cx?.sangrias && cx.sangrias.length > 0 ? (
                        cx.sangrias.map((sg, idx) => (
                          <div key={idx} className="flex justify-between items-center p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-sm border border-neutral-200 dark:border-neutral-800">
                            <div>
                              <div className="font-semibold">{sg.motivo}</div>
                              <div className="text-xs text-neutral-500">{dt(sg.ts)} · {sg.operador}</div>
                            </div>
                            <span className="font-bold text-red-500">-{brl(sg.valor)}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-neutral-400 text-sm py-6 text-center">Nenhuma sangria registrada hoje.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 py-6 text-center text-xs text-neutral-500">
        <p>Ovos do Grande — Sistema de PDV e Estoque na Nuvem · Jesus é o nosso Rei</p>
      </footer>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1c1810] text-[#f3eee3] px-5 py-3 rounded-xl shadow-xl font-semibold text-sm animate-fade-in flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#e89b24]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* MODALS */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* CUPOM MODAL */}
            {activeModal.type === 'cupom' && (() => {
              const v = activeModal.sale;
              const cupText = generateCupomText(v);
              
              const getWhatsAppCupomLink = () => {
                let phone = '';
                if (v.clienteId && clientes[v.clienteId]?.tel) {
                  phone = clientes[v.clienteId].tel;
                } else if (v.cliente) {
                  const c = findClientByName(v.cliente);
                  if (c?.tel) phone = c.tel;
                }
                let d = phone.replace(/\D/g, '');
                if (d.length === 10 || d.length === 11) d = '55' + d;
                if (d.length < 12) return '';
                return `https://wa.me/${d}?text=${encodeURIComponent(cupText)}`;
              };

              const waLink = getWhatsAppCupomLink();

              return (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">Cupom de Venda #{v.num}</h2>
                    <button onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <pre className="p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed border border-neutral-200 dark:border-neutral-800">
                    {cupText}
                  </pre>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        const printWindow = window.open('', '_blank', 'width=350,height=600');
                        if (printWindow) {
                          printWindow.document.write(`
                            <html>
                              <head>
                                <title>Cupom #${v.num}</title>
                                <style>
                                  body { font-family: 'Courier New', Courier, monospace; font-size: 12px; width: 300px; margin: 0 auto; padding: 10px; color: #000; }
                                  pre { white-space: pre-wrap; font-family: 'Courier New', Courier, monospace; }
                                </style>
                              </head>
                              <body>
                                <pre>${cupText}</pre>
                                <script>
                                  window.onload = () => { window.print(); window.close(); };
                                </script>
                              </body>
                            </html>
                          `);
                          printWindow.document.close();
                        }
                      }}
                      className="py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 font-bold rounded-xl text-sm flex items-center justify-center gap-2"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Imprimir</span>
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(cupText);
                        showToast('Cupom copiado para a área de transferência!');
                      }}
                      className="py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 font-bold rounded-xl text-sm flex items-center justify-center gap-2"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copiar</span>
                    </button>
                    {waLink ? (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Enviar WhatsApp</span>
                      </a>
                    ) : (
                      <button
                        onClick={() => {
                          const telInput = prompt('Informe o número do WhatsApp do cliente (com DDD):');
                          if (telInput) {
                            let d = telInput.replace(/\D/g, '');
                            if (d.length === 10 || d.length === 11) d = '55' + d;
                            if (d.length >= 12) {
                              window.open(`https://wa.me/${d}?text=${encodeURIComponent(cupText)}`, '_blank');
                            } else {
                              showToast('Número de telefone inválido.');
                            }
                          }
                        }}
                        className="py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Enviar WhatsApp</span>
                      </button>
                    )}
                    <button
                      onClick={() => setActiveModal(null)}
                      className="py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* ABRIR CAIXA MODAL */}
            {activeModal.type === 'abrir_caixa' && (
              <form onSubmit={async (e) => {
                e.preventDefault();
                const fundoVal = parseFloat(modalFundo.replace(',', '.')) || 0;
                const cxObj: CashRegister = {
                  id: todayKey,
                  data: todayKey,
                  aberturaTs: Date.now(),
                  fundoTroco: fundoVal,
                  sangrias: [],
                  status: 'aberto',
                  operadorAbertura: currentUser?.nome || currentUser?.usuario || 'Operador'
                };

                try {
                  await setDoc(doc(db, 'caixas', todayKey), cxObj);
                  setActiveModal(null);
                  showToast('Caixa aberto com sucesso!');
                } catch {
                  showToast('Erro ao abrir caixa.');
                }
              }} className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-bold font-['Archivo']">Abertura de Caixa</h2>
                  <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-neutral-500">Informe o valor inicial do fundo de troco para iniciar as vendas do dia.</p>
                <div>
                  <label className="text-xs font-semibold text-neutral-500 mb-1 block">Fundo de Troco (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    autoFocus
                    value={modalFundo}
                    onChange={e => setModalFundo(e.target.value)}
                    placeholder="100.00"
                    className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-green-600 text-white font-bold rounded-xl text-sm shadow"
                  >
                    Abrir Caixa
                  </button>
                </div>
              </form>
            )}

            {/* FECHAR CAIXA MODAL */}
            {activeModal.type === 'fechar_caixa' && (() => {
              const cx = currentCaixa;
              const totalSangrias = (cx?.sangrias || []).reduce((s, sg) => s + sg.valor, 0);
              const expectedCash = (cx?.fundoTroco || 0) + todayDinheiroTotal - totalSangrias;

              const handleFechar = async (e: React.FormEvent) => {
                e.preventDefault();
                const contadoVal = parseFloat(modalContado.replace(',', '.')) || 0;
                if (!cx) return;

                const closedObj: CashRegister = {
                  ...cx,
                  status: 'fechado',
                  fechamentoTs: Date.now(),
                  operadorFechamento: currentUser?.nome || currentUser?.usuario || 'Operador',
                  dinheiroContado: contadoVal
                };

                try {
                  await setDoc(doc(db, 'caixas', todayKey), closedObj);
                  setActiveModal(null);
                  showToast('Caixa fechado com sucesso!');
                } catch {
                  showToast('Erro ao fechar caixa.');
                }
              };

              return (
                <form onSubmit={handleFechar} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">Fechamento de Caixa</h2>
                    <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-2 text-sm bg-neutral-50 dark:bg-neutral-900 p-3 rounded-xl">
                    <div className="flex justify-between"><span>Fundo de Troco:</span> <b>{brl(cx?.fundoTroco || 0)}</b></div>
                    <div className="flex justify-between"><span>Vendas em Dinheiro:</span> <b>{brl(todayDinheiroTotal)}</b></div>
                    <div className="flex justify-between"><span>Total Sangrias:</span> <b className="text-red-500">-{brl(totalSangrias)}</b></div>
                    <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 font-bold">
                      <span>Dinheiro Esperado em Gaveta:</span>
                      <span className="text-green-600">{brl(expectedCash)}</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Dinheiro Contado na Gaveta (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      autoFocus
                      value={modalContado}
                      onChange={e => setModalContado(e.target.value)}
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-red-600 text-white font-bold rounded-xl text-sm shadow"
                    >
                      Confirmar Fechamento
                    </button>
                  </div>
                </form>
              );
            })()}

            {/* SANGRIA MODAL */}
            {activeModal.type === 'sangria' && (
              <form onSubmit={async (e) => {
                e.preventDefault();
                const vNum = parseFloat(modalSangriaValor.replace(',', '.')) || 0;
                if (vNum <= 0 || !currentCaixa) return;

                const newSangria = {
                  ts: Date.now(),
                  valor: vNum,
                  motivo: modalSangriaMotivo.trim() || 'Retirada de dinheiro',
                  operador: currentUser?.nome || currentUser?.usuario || 'Operador'
                };

                const updatedCaixa: CashRegister = {
                  ...currentCaixa,
                  sangrias: [...(currentCaixa.sangrias || []), newSangria]
                };

                try {
                  await setDoc(doc(db, 'caixas', todayKey), updatedCaixa);
                  setActiveModal(null);
                  showToast('Sangria registrada com sucesso!');
                } catch {
                  showToast('Erro ao registrar sangria.');
                }
              }} className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-bold font-['Archivo']">Registrar Sangria</h2>
                  <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-neutral-500">Retirada de dinheiro do caixa para pagamentos ou sangria.</p>
                <div>
                  <label className="text-xs font-semibold text-neutral-500 mb-1 block">Valor da Retirada (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    autoFocus
                    value={modalSangriaValor}
                    onChange={e => setModalSangriaValor(e.target.value)}
                    placeholder="0.00"
                    className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-neutral-500 mb-1 block">Motivo</label>
                  <input
                    type="text"
                    required
                    value={modalSangriaMotivo}
                    onChange={e => setModalSangriaMotivo(e.target.value)}
                    className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                  >
                    Confirmar Sangria
                  </button>
                </div>
              </form>
            )}

            {/* USUARIOS MODAL */}
            {activeModal.type === 'usuarios' && (() => {
              const usersList = Object.values(usuarios);
              return (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">Gerenciar Usuários</h2>
                    <button onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-neutral-500">Usuários cadastrados no sistema.</p>
                    <button
                      onClick={() => setActiveModal({ type: 'usuario_form' })}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-xs shadow-sm"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Novo Usuário</span>
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {usersList.map(u => (
                      <div key={u.id} className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
                        <div>
                          <div className="font-semibold text-sm">{u.nome} ({u.usuario})</div>
                          <div className="text-xs text-neutral-500 uppercase font-bold">{u.cargo}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setActiveModal({ type: 'usuario_form', id: u.id })}
                            className="px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 rounded-lg text-xs font-semibold"
                          >
                            Editar
                          </button>
                          {usersList.length > 1 && u.usuario !== 'admin' && (
                            <button
                              onClick={async () => {
                                if (window.confirm(`Excluir usuário ${u.nome}?`)) {
                                  try {
                                    await deleteDoc(doc(db, 'usuarios', u.id));
                                    showToast('Usuário excluído.');
                                  } catch {
                                    showToast('Erro ao excluir usuário.');
                                  }
                                }
                              }}
                              className="px-2.5 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-semibold"
                            >
                              Excluir
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2">
                    <button
                      onClick={() => setActiveModal(null)}
                      className="w-full py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* USUARIO FORM MODAL */}
            {activeModal.type === 'usuario_form' && (() => {
              const uid = activeModal.id;

              const handleSaveUser = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!modalUserNome.trim() || !modalUserUsuario.trim() || !modalUserSenha.trim()) {
                  showToast('Preencha todos os campos.');
                  return;
                }

                const userObj: AppUser = {
                  id: uid || ('u_' + Date.now().toString(36)),
                  nome: modalUserNome.trim(),
                  usuario: modalUserUsuario.trim().toLowerCase(),
                  senha: modalUserSenha.trim(),
                  cargo: modalUserCargo
                };

                try {
                  await setDoc(doc(db, 'usuarios', userObj.id), userObj);
                  openModal({ type: 'usuarios' });
                  showToast('Usuário salvo com sucesso!');
                } catch {
                  showToast('Erro ao salvar usuário.');
                }
              };

              return (
                <form onSubmit={handleSaveUser} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">{uid ? 'Editar Usuário' : 'Novo Usuário'}</h2>
                    <button type="button" onClick={() => openModal({ type: 'usuarios' })} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nome Completo</label>
                    <input
                      type="text"
                      required
                      value={modalUserNome}
                      onChange={e => setModalUserNome(e.target.value)}
                      placeholder="Ex: João Caixa"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nome de Usuário (Login)</label>
                      <input
                        type="text"
                        required
                        value={modalUserUsuario}
                        onChange={e => setModalUserUsuario(e.target.value)}
                        placeholder="Ex: joao"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Senha</label>
                      <input
                        type="text"
                        required
                        value={modalUserSenha}
                        onChange={e => setModalUserSenha(e.target.value)}
                        placeholder="Senha"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Cargo / Permissão</label>
                    <select
                      value={modalUserCargo}
                      onChange={e => setModalUserCargo(e.target.value as any)}
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                    >
                      <option value="caixa">Caixa / Operador</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openModal({ type: 'usuarios' })}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Voltar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Salvar Usuário
                    </button>
                  </div>
                </form>
              );
            })()}

                        {/* PRODUTO MODAL */}
            {activeModal.type === 'produto' && (() => {
              const pid = activeModal.id;
              const existing = pid ? produtos[pid] : null;

              const handleSaveProd = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!modalProdNome.trim()) return;
                const pVal = parseFloat(modalProdPreco.replace(',', '.')) || 0;
                const cVal = parseFloat(modalProdCusto.replace(',', '.')) || 0;
                const minVal = parseInt(modalProdMinimo, 10) || 0;
                const estVal = pid ? (existing?.estoque || 0) : (parseInt(modalProdEstoqueIni, 10) || 0);

                const prodObj: Product = {
                  id: pid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
                  nome: modalProdNome.trim(),
                  tipo: modalProdTipo,
                  preco: pVal,
                  custo: cVal,
                  minimo: minVal,
                  estoque: estVal,
                  exemplo: false
                };

                try {
                  await setDoc(doc(db, 'produtos', prodObj.id), prodObj);
                  if (!pid && estVal > 0) {
                    const mId = Date.now().toString(36);
                    await setDoc(doc(db, 'movs', mId), {
                      id: mId,
                      ts: Date.now(),
                      prod: prodObj.id,
                      nome: prodObj.nome,
                      tipo: 'entrada',
                      qtd: estVal,
                      custo: cVal,
                      obs: 'Estoque inicial'
                    });
                  }
                  setActiveModal(null);
                  showToast('Produto salvo na nuvem com sucesso!');
                } catch {
                  showToast('Erro ao salvar produto.');
                }
              };

              const handleDeleteProd = async () => {
                if (!pid) return;
                if (window.confirm(`Excluir o produto "${existing?.nome}"?`)) {
                  try {
                    await deleteDoc(doc(db, 'produtos', pid));
                    setActiveModal(null);
                    showToast('Produto excluído.');
                  } catch {
                    showToast('Erro ao excluir produto.');
                  }
                }
              };

              return (
                <form onSubmit={handleSaveProd} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">{pid ? 'Editar Produto' : 'Novo Produto'}</h2>
                    <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nome do Produto</label>
                    <input
                      type="text"
                      required
                      value={modalProdNome}
                      onChange={e => setModalProdNome(e.target.value)}
                      placeholder="Ex: Bandeja 30 ovos brancos"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Tipo</label>
                      <select
                        value={modalProdTipo}
                        onChange={e => setModalProdTipo(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      >
                        {Object.entries(TIPOS).map(([k, v]) => (
                          <option key={k} value={k}>{v[0]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Estoque Mínimo</label>
                      <input
                        type="number"
                        min="0"
                        value={modalProdMinimo}
                        onChange={e => setModalProdMinimo(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Preço de Venda (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={modalProdPreco}
                        onChange={e => setModalProdPreco(e.target.value)}
                        placeholder="0,00"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Custo (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={modalProdCusto}
                        onChange={e => setModalProdCusto(e.target.value)}
                        placeholder="0,00"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                  </div>
                  {!pid && (
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Estoque Inicial</label>
                      <input
                        type="number"
                        min="0"
                        value={modalProdEstoqueIni}
                        onChange={e => setModalProdEstoqueIni(e.target.value)}
                        placeholder="0"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                  )}
                  <div className="flex gap-2 pt-2">
                    {pid && (
                      <button
                        type="button"
                        onClick={handleDeleteProd}
                        className="py-2.5 px-4 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded-xl text-sm"
                      >
                        Excluir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              );
            })()}

                        {/* MOV MODAL */}
            {activeModal.type === 'mov' && (() => {
              const { id, tipo } = activeModal;
              const p = produtos[id];

              if (!p) return null;
              const titles = {
                entrada: 'Entrada de Mercadoria',
                perda: 'Registrar Perda / Quebra',
                contagem: 'Contagem de Estoque'
              };

              const handleSaveMov = async (e: React.FormEvent) => {
                e.preventDefault();
                const qNum = parseFloat(modalMovQtd.replace(',', '.')) || 0;
                if (tipo !== 'contagem' && qNum <= 0) {
                  showToast('Informe a quantidade.');
                  return;
                }
                const curEst = p.estoque || 0;
                let novoEst = curEst;
                let movQtd = qNum;

                if (tipo === 'entrada') {
                  novoEst = curEst + qNum;
                } else if (tipo === 'perda') {
                  if (qNum > curEst) {
                    showToast('A perda não pode ser maior que o estoque atual.');
                    return;
                  }
                  novoEst = curEst - qNum;
                } else if (tipo === 'contagem') {
                  novoEst = qNum;
                  movQtd = qNum - curEst;
                }

                const cVal = tipo === 'entrada' ? (parseFloat(modalMovCustoUnit.replace(',', '.')) || p.custo) : p.custo;
                const mId = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

                try {
                  await setDoc(doc(db, 'movs', mId), {
                    id: mId,
                    ts: Date.now(),
                    prod: id,
                    nome: p.nome,
                    tipo,
                    qtd: movQtd,
                    custo: cVal,
                    obs: modalMovObs.trim() || (tipo === 'perda' ? 'Quebra / Avaria' : '')
                  });

                  await setDoc(doc(db, 'produtos', id), {
                    ...p,
                    estoque: novoEst,
                    ...(tipo === 'entrada' ? { custo: cVal } : {})
                  });

                  setActiveModal(null);
                  showToast('Estoque atualizado na nuvem!');
                } catch {
                  showToast('Erro ao atualizar estoque.');
                }
              };

              return (
                <form onSubmit={handleSaveMov} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">{titles[tipo]}</h2>
                    <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <p className="text-sm text-neutral-500">
                    Produto: <b>{p.nome}</b> · Estoque atual: <b>{qn(p.estoque)}</b>
                  </p>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">
                      {tipo === 'contagem' ? 'Quantidade contada agora' : tipo === 'perda' ? 'Quantidade perdida' : 'Quantidade recebida'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      autoFocus
                      value={modalMovQtd}
                      onChange={e => setModalMovQtd(e.target.value)}
                      placeholder="0"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                    />
                  </div>
                  {tipo === 'entrada' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Custo Unitário (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={modalMovCustoUnit}
                          onChange={e => setModalMovCustoUnit(e.target.value)}
                          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Fornecedor / Obs.</label>
                        <input
                          type="text"
                          value={modalMovObs}
                          onChange={e => setModalMovObs(e.target.value)}
                          placeholder="Ex: Granja São José"
                          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                        />
                      </div>
                    </div>
                  )}
                  {tipo === 'perda' && (
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Motivo / Observação</label>
                      <select
                        value={modalMovObs}
                        onChange={e => setModalMovObs(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      >
                        <option value="Quebra">Quebra no transporte/manuseio</option>
                        <option value="Trincado / Sujo">Trincado / Sujo</option>
                        <option value="Vencido / Estragado">Vencido / Estragado</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                  )}
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Confirmar
                    </button>
                  </div>
                </form>
              );
            })()}

                        {/* CLIENTE MODAL */}
            {activeModal.type === 'cliente' && (() => {
              const cid = activeModal.id;
              const existing = cid ? clientes[cid] : null;

              const handleSaveClient = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!modalCliNome.trim()) return;
                const dup = findClientByName(modalCliNome);
                if (dup && dup.id !== cid) {
                  showToast('Já existe um cliente cadastrado com este nome.');
                  return;
                }

                const cliObj: Customer = {
                  id: cid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
                  criado: existing?.criado || Date.now(),
                  nome: modalCliNome.trim(),
                  tel: modalCliTel.trim(),
                  end: modalCliEnd.trim(),
                  limite: parseFloat(modalCliLimite.replace(',', '.')) || 0,
                  obs: modalCliObs.trim()
                };

                try {
                  await setDoc(doc(db, 'clientes', cliObj.id), cliObj);
                  if (!cid && tab === 'vender') {
                    setCliInput(cliObj.nome);
                  }
                  setActiveModal(null);
                  showToast('Cliente salvo na nuvem!');
                } catch {
                  showToast('Erro ao salvar cliente.');
                }
              };

              const handleDeleteClient = async () => {
                if (!cid) return;
                if (debtOfClient(cid) > 0) {
                  showToast('Este cliente possui fiado em aberto e não pode ser excluído.');
                  return;
                }
                if (window.confirm(`Excluir o cliente "${existing?.nome}"?`)) {
                  try {
                    await deleteDoc(doc(db, 'clientes', cid));
                    setActiveModal(null);
                    showToast('Cliente excluído.');
                  } catch {
                    showToast('Erro ao excluir cliente.');
                  }
                }
              };

              return (
                <form onSubmit={handleSaveClient} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">{cid ? 'Editar Cliente' : 'Novo Cliente'}</h2>
                    <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nome do Cliente</label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={modalCliNome}
                      onChange={e => setModalCliNome(e.target.value)}
                      placeholder="Ex: Maria Silva"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Telefone / WhatsApp</label>
                      <input
                        type="tel"
                        value={modalCliTel}
                        onChange={e => setModalCliTel(e.target.value)}
                        placeholder="(85) 99999-0000"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-neutral-500 mb-1 block">Limite de Fiado (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={modalCliLimite}
                        onChange={e => setModalCliLimite(e.target.value)}
                        placeholder="Sem limite"
                        className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Endereço</label>
                    <input
                      type="text"
                      value={modalCliEnd}
                      onChange={e => setModalCliEnd(e.target.value)}
                      placeholder="Rua, número, bairro"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Observação</label>
                    <input
                      type="text"
                      value={modalCliObs}
                      onChange={e => setModalCliObs(e.target.value)}
                      placeholder="Ex: Paga todo dia 5"
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    {cid && (
                      <button
                        type="button"
                        onClick={handleDeleteClient}
                        className="py-2.5 px-4 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded-xl text-sm"
                      >
                        Excluir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              );
            })()}

            {/* RECEBER FIADO MODAL */}
            {activeModal.type === 'receber' && (() => {
              const { clienteKey } = activeModal;
              const openVs = abertasVendas.filter(v => getClientKey(v) === clienteKey);
              const clienteObj = clientes[clienteKey];
              const nomeCli = clienteObj?.nome || openVs[0]?.cliente || 'Cliente';
              const totalDevendo = openVs.reduce((s, v) => s + (v.total || 0), 0);

              const handleConfirmReceber = async (e: React.FormEvent) => {
                e.preventDefault();
                const now = Date.now();
                try {
                  for (const v of openVs) {
                    await setDoc(doc(db, 'vendas', v.id), {
                      ...v,
                      fiadoPago: true,
                      pagoEm: now,
                      pagoCom: modalReceberFormaPag
                    });
                  }
                  setActiveModal(null);
                  showToast('Recebimento registrado na nuvem!');
                } catch {
                  showToast('Erro ao registrar recebimento.');
                }
              };

              return (
                <form onSubmit={handleConfirmReceber} className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold font-['Archivo']">Receber de {nomeCli}</h2>
                    <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-40 overflow-y-auto p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-sm">
                    {openVs.map(v => (
                      <div key={v.id} className="flex justify-between items-center text-neutral-600 dark:text-neutral-400">
                        <span>Venda #{v.num} ({dd(v.ts)})</span>
                        <span className="font-semibold">{brl(v.total)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <span className="font-bold text-base">Total a Receber</span>
                    <span className="font-['Archivo'] font-extrabold text-2xl text-red-500">{brl(totalDevendo)}</span>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-500 mb-1 block">Forma de Pagamento</label>
                    <select
                      value={modalReceberFormaPag}
                      onChange={e => setModalReceberFormaPag(e.target.value)}
                      className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                    >
                      {PAGS.filter(p => p !== 'Fiado').map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                    >
                      Confirmar Recebimento
                    </button>
                  </div>
                </form>
              );
            })()}

            {/* ASK CONFIRMATION MODAL */}
            {activeModal.type === 'ask' && (
              <div className="space-y-4">
                <h2 className="text-xl font-bold font-['Archivo']">Confirmação necessária</h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">{activeModal.msg}</p>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setActiveModal(null)}
                    className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
                  >
                    Voltar
                  </button>
                  <button
                    onClick={() => {
                      const fn = activeModal.onConfirm;
                      setActiveModal(null);
                      fn();
                    }}
                    className="flex-1 py-2.5 bg-[#e89b24] text-[#1c1810] font-bold rounded-xl text-sm shadow"
                  >
                    {activeModal.label}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
