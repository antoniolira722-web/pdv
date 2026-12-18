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
  Edit3,
  AlertTriangle,
  Download,
  MessageCircle,
  Sun,
  Moon,
  ShieldCheck,
  Check,
  Lock,
  LogOut,
  User,
  Shield,
  Wallet,
  ArrowUpRight,
  RotateCcw,
  KeyRound
} from 'lucide-react';
import {
  db,
  auth,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  deleteUser,
  resolveLoginEmail,
  OperationType,
  handleFirestoreError,
  type FirebaseUser
} from './firebase';
import {
  type ActiveModal,
  type AppUser,
  type CashRegister,
  type Customer,
  type Movement,
  type Product,
  type Sale,
  type SaleItem,
  PAGS,
  TIPOS,
  SAMPLE_PRODUCTS,
  brl,
  qn,
  dd,
  dt,
  getLocalDateKey,
  formatWhatsAppNumber
} from './types';
import { Modals } from './components/Modals';

export default function App() {
  // Firebase Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'setup'>('login');
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [setupNome, setSetupNome] = useState('');
  const bootstrappingRef = useRef(false);

  // Navigation tab
  const [tab, setTab] = useState<'vender' | 'estoque' | 'vendas' | 'fiado' | 'caixa'>('vender');

  // Database State (Firebase Firestore)
  const [produtos, setProdutos] = useState<Record<string, Product>>({});
  const [vendas, setVendas] = useState<Record<string, Sale>>({});
  const [movs, setMovs] = useState<Record<string, Movement>>({});
  const [clientes, setClientes] = useState<Record<string, Customer>>({});
  const [usuarios, setUsuarios] = useState<Record<string, AppUser>>({});
  const [caixas, setCaixas] = useState<Record<string, CashRegister>>({});

  // Local date key for cash register (YYYY-MM-DD in local timezone)
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());

  useEffect(() => {
    const interval = setInterval(() => {
      const nextKey = getLocalDateKey();
      setTodayKey(prev => (prev !== nextKey ? nextKey : prev));
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  // Theme state synced with <html class="dark"> and localStorage
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('odg_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('odg_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Toast helper with cleanup
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3500);
  };

  // Subscribe to Firebase Auth and resolve staff role
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async user => {
      if (bootstrappingRef.current) return;

      setFbUser(user);
      setBlockedReason(null);
      setAuthError('');

      if (!user) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (snap.exists()) {
          const data = snap.data() as Partial<AppUser>;
          if (data.ativo === false) {
            setCurrentUser(null);
            setBlockedReason('Sua conta está bloqueada. Fale com o administrador do sistema.');
          } else {
            setCurrentUser({
              id: user.uid,
              nome: data.nome || data.usuario || 'Operador',
              usuario: data.usuario || (user.email ? user.email.split('@')[0] : 'usuario'),
              email: data.email || user.email || '',
              cargo: data.cargo === 'admin' ? 'admin' : 'caixa',
              ativo: true
            });
          }
        } else {
          setCurrentUser(null);
          setBlockedReason('Este usuário não tem cadastro ativo no PDV. Peça acesso ao administrador.');
        }
      } catch (error) {
        console.error('Erro ao verificar perfil do usuário:', error);
        setCurrentUser(null);
        setBlockedReason('Não foi possível validar suas permissões de acesso.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const isAdmin = currentUser?.cargo === 'admin';
  const currentUserId = currentUser?.id || null;
  const currentUserCargo = currentUser?.cargo || null;

  // Real-time Firestore listeners (auth-gated, bounded, with error callbacks)
  useEffect(() => {
    if (!authReady || !currentUserId) return;

    const unsubProds = onSnapshot(
      query(collection(db, 'produtos'), limit(250)),
      snapshot => {
        const prods: Record<string, Product> = {};
        snapshot.forEach(docSnap => {
          prods[docSnap.id] = { ...(docSnap.data() as Product), id: docSnap.id };
        });
        setProdutos(prods);
      },
      error => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'produtos');
        } catch {
          showToast('Sem permissão para carregar produtos.');
        }
      }
    );

    const unsubVendas = onSnapshot(
      query(collection(db, 'vendas'), orderBy('ts', 'desc'), limit(500)),
      snapshot => {
        const vs: Record<string, Sale> = {};
        snapshot.forEach(docSnap => {
          vs[docSnap.id] = { ...(docSnap.data() as Sale), id: docSnap.id };
        });
        setVendas(vs);
      },
      error => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'vendas');
        } catch {
          showToast('Sem permissão para carregar vendas.');
        }
      }
    );

    const unsubMovs = onSnapshot(
      query(collection(db, 'movs'), orderBy('ts', 'desc'), limit(200)),
      snapshot => {
        const ms: Record<string, Movement> = {};
        snapshot.forEach(docSnap => {
          ms[docSnap.id] = { ...(docSnap.data() as Movement), id: docSnap.id };
        });
        setMovs(ms);
      },
      error => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'movs');
        } catch {
          showToast('Sem permissão para carregar movimentações.');
        }
      }
    );

    const unsubClis = onSnapshot(
      query(collection(db, 'clientes'), limit(300)),
      snapshot => {
        const cs: Record<string, Customer> = {};
        snapshot.forEach(docSnap => {
          cs[docSnap.id] = { ...(docSnap.data() as Customer), id: docSnap.id };
        });
        setClientes(cs);
      },
      error => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'clientes');
        } catch {
          showToast('Sem permissão para carregar clientes.');
        }
      }
    );

    const unsubCaixas = onSnapshot(
      query(collection(db, 'caixas'), limit(90)),
      snapshot => {
        const cxs: Record<string, CashRegister> = {};
        snapshot.forEach(docSnap => {
          cxs[docSnap.id] = { ...(docSnap.data() as CashRegister), id: docSnap.id };
        });
        setCaixas(cxs);
      },
      error => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'caixas');
        } catch {
          showToast('Sem permissão para carregar caixas.');
        }
      }
    );

    let unsubUsers = () => {};
    if (currentUserCargo === 'admin') {
      unsubUsers = onSnapshot(
        query(collection(db, 'usuarios'), limit(100)),
        snapshot => {
          const usrs: Record<string, AppUser> = {};
          snapshot.forEach(docSnap => {
            usrs[docSnap.id] = { ...(docSnap.data() as AppUser), id: docSnap.id };
          });
          setUsuarios(usrs);
        },
        error => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'usuarios');
          } catch {
            showToast('Sem permissão para listar usuários.');
          }
        }
      );
    } else {
      setUsuarios({});
    }

    return () => {
      unsubProds();
      unsubVendas();
      unsubMovs();
      unsubClis();
      unsubUsers();
      unsubCaixas();
    };
  }, [authReady, currentUserId, currentUserCargo]);

  // POS UI State
  const [busca, setBusca] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [pag, setPag] = useState<string>('Dinheiro');
  const [descInput, setDescInput] = useState('');
  const [recInput, setRecInput] = useState('');
  const [cliInput, setCliInput] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters & Modals
  const [periodo, setPeriodo] = useState<'hoje' | '7' | '30' | 'tudo'>('hoje');
  const [buscaCli, setBuscaCli] = useState('');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  // Auth actions (Usuário e Senha)
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const { usuario, email } = resolveLoginEmail(loginUser);
    if (usuario.length < 2 || !loginPass) {
      setAuthError('Preencha o usuário e a senha.');
      return;
    }

    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithEmailAndPassword(auth, email, loginPass);
      setLoginPass('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError('Usuário ou senha incorretos.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Muitas tentativas seguidas. Aguarde um instante e tente novamente.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'O login por E-mail/senha precisa ser ativado no Firebase Console (Authentication > Sign-in method > E-mail/senha).'
        );
      } else {
        setAuthError('Não foi possível entrar no sistema. Tente novamente.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = setupNome.trim().slice(0, 100);
    const { usuario, email } = resolveLoginEmail(loginUser);
    if (!cleanNome) {
      setAuthError('Informe seu nome.');
      return;
    }
    if (usuario.length < 2) {
      setAuthError('Escolha um nome de usuário com pelo menos 2 letras ou números (ex: admin).');
      return;
    }
    if (loginPass.length < 6) {
      setAuthError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setSigningIn(true);
    setAuthError('');
    bootstrappingRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, loginPass);
      const uid = cred.user.uid;

      const bootSnap = await getDoc(doc(db, 'config', 'bootstrap')).catch(() => null);
      if (bootSnap && bootSnap.exists()) {
        await deleteUser(cred.user).catch(() => signOut(auth));
        setAuthError('O administrador principal já foi cadastrado. Entre com seu usuário e senha.');
        setAuthMode('login');
        return;
      }

      const adminProfile: AppUser = {
        id: uid,
        nome: cleanNome,
        usuario,
        email,
        cargo: 'admin',
        ativo: true
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'config', 'bootstrap'), {
          adminUid: uid,
          createdAt: serverTimestamp()
        });
        batch.set(doc(db, 'usuarios', uid), {
          ...adminProfile,
          updatedAt: serverTimestamp()
        });
        await batch.commit();
      } catch {
        await deleteUser(cred.user).catch(() => signOut(auth));
        setAuthError('Já existe um administrador configurado. Entre com seu usuário e senha.');
        setAuthMode('login');
        return;
      }

      setFbUser(cred.user);
      setCurrentUser(adminProfile);
      setBlockedReason(null);
      setLoginPass('');
      setSetupNome('');
      setAuthMode('login');
      showToast('Conta de Administrador criada com sucesso!');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setAuthError('Este usuário já existe. Clique em "Já tenho conta" para entrar.');
      } else if (code === 'auth/weak-password') {
        setAuthError('A senha precisa ter pelo menos 6 caracteres.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Ative o método "E-mail/senha" no Firebase Console (Authentication > Sign-in method) para criar o administrador.'
        );
      } else {
        setAuthError('Não foi possível criar o administrador. Tente novamente.');
      }
    } finally {
      bootstrappingRef.current = false;
      setAuthReady(true);
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setBlockedReason(null);
    setActiveModal(null);
    setCart({});
  };

  // Seed sample products explicitly (never inside onSnapshot)
  const handleSeedSampleProducts = async () => {
    if (!isAdmin || busy) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const p of SAMPLE_PRODUCTS) {
        batch.set(doc(db, 'produtos', p.id), {
          ...p,
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
      showToast('Produtos de exemplo carregados na nuvem!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'produtos');
      } catch {
        showToast('Erro ao carregar produtos de exemplo.');
      }
    } finally {
      setBusy(false);
    }
  };

  // Derived lists
  const prodsList = useMemo(
    () => Object.values(produtos).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [produtos]
  );
  const vendasList = useMemo(
    () => Object.values(vendas).sort((a, b) => b.ts - a.ts),
    [vendas]
  );
  const clisList = useMemo(
    () => Object.values(clientes).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [clientes]
  );
  const caixasHistory = useMemo(
    () => Object.values(caixas).sort((a, b) => b.data.localeCompare(a.data)),
    [caixas]
  );

  const currentCaixa = caixas[todayKey] || null;
  const lowStockCount = useMemo(
    () => prodsList.filter(p => (p.estoque || 0) <= (p.minimo || 0)).length,
    [prodsList]
  );

  // Today's local boundaries
  const todayStartTs = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  }, [todayKey]);

  const todayVendas = useMemo(
    () => vendasList.filter(v => v.ts >= todayStartTs && v.status !== 'cancelada'),
    [vendasList, todayStartTs]
  );

  const todayFiadoRecebidos = useMemo(
    () =>
      vendasList.filter(
        v =>
          v.pag === 'Fiado' &&
          v.status !== 'cancelada' &&
          v.fiadoPago &&
          (v.pagoEm || 0) >= todayStartTs
      ),
    [vendasList, todayStartTs]
  );

  const todayDinheiroVendas = useMemo(
    () => todayVendas.filter(v => v.pag === 'Dinheiro').reduce((s, v) => s + (v.total || 0), 0),
    [todayVendas]
  );

  const todayDinheiroFiado = useMemo(
    () =>
      todayFiadoRecebidos
        .filter(v => (v.pagoCom || 'Dinheiro') === 'Dinheiro')
        .reduce((s, v) => s + (v.total || 0), 0),
    [todayFiadoRecebidos]
  );

  const totalSangriasHoje = useMemo(
    () => (currentCaixa?.sangrias || []).reduce((s, sg) => s + sg.valor, 0),
    [currentCaixa]
  );

  // Customer helpers
  const findClientByName = (name: string): Customer | null => {
    const k = name.trim().toLowerCase();
    if (!k) return null;
    return Object.values(clientes).find(c => c.nome.trim().toLowerCase() === k) || null;
  };

  const getClientKey = (v: Sale): string => {
    if (v.clienteId && clientes[v.clienteId]) return v.clienteId;
    const found = findClientByName(v.cliente);
    if (found) return found.id;
    return 'n:' + (v.cliente || 'Sem nome').trim().toLowerCase();
  };

  const abertasVendas = useMemo(
    () => vendasList.filter(v => v.pag === 'Fiado' && v.status !== 'cancelada' && !v.fiadoPago),
    [vendasList]
  );

  const openFiadoClientsCount = useMemo(() => {
    const keys = new Set<string>();
    abertasVendas.forEach(v => keys.add(getClientKey(v)));
    return keys.size;
  }, [abertasVendas, clientes]);

  const debtOfClient = (clientId: string) =>
    abertasVendas
      .filter(v => getClientKey(v) === clientId)
      .reduce((sum, v) => sum + (v.total || 0), 0);

  const getWhatsAppDebtLink = (tel: string, nome: string, total: number) => {
    const d = formatWhatsAppNumber(tel);
    if (!d) return '';
    const msg = `Olá, ${nome}! Aqui é da OVOS DO GRANDE. Seu saldo de fiado em aberto é de ${brl(total)}. Obrigado!`;
    return `https://wa.me/${d}?text=${encodeURIComponent(msg)}`;
  };

  // Cart logic
  const handleAddCart = (id: string, delta: number) => {
    if (!currentCaixa || currentCaixa.status !== 'aberto') {
      showToast('O caixa do dia precisa estar aberto para realizar vendas.');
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

  // Cart calculations
  const cartEntries = Object.entries(cart).filter(([id, q]) => q > 0 && Boolean(produtos[id]));
  const cartSubtotal = cartEntries.reduce((sum, [id, q]) => sum + q * (produtos[id]?.preco || 0), 0);
  const rawDiscount = Math.max(0, parseFloat(descInput.replace(',', '.')) || 0);
  const discount = Math.min(rawDiscount, cartSubtotal);
  const cartTotal = Math.max(0, Number((cartSubtotal - discount).toFixed(2)));
  const recParsed = parseFloat(recInput.replace(',', '.'));
  const recVal = recInput.trim() === '' || isNaN(recParsed) ? cartTotal : Math.max(0, recParsed);
  const trocoVal = recVal >= cartTotal ? Number((recVal - cartTotal).toFixed(2)) : 0;

  const matchedCustomer = findClientByName(cliInput);
  const clientDebt = matchedCustomer ? debtOfClient(matchedCustomer.id) : 0;
  const isOverLimit =
    pag === 'Fiado' &&
    matchedCustomer &&
    matchedCustomer.limite > 0 &&
    clientDebt + cartTotal > matchedCustomer.limite;

  // Finalize sale (atomic writeBatch)
  const handleFinalizeSale = async () => {
    if (busy) return;
    if (!currentCaixa || currentCaixa.status !== 'aberto') {
      showToast('O caixa do dia precisa estar aberto para realizar vendas.');
      setTab('caixa');
      return;
    }
    if (cartEntries.length === 0) {
      showToast('A venda está vazia.');
      return;
    }
    if (pag === 'Dinheiro' && recInput.trim() !== '' && recVal < cartTotal) {
      showToast(`Valor recebido insuficiente. Falta ${brl(cartTotal - recVal)}.`);
      return;
    }
    for (const [id, q] of cartEntries) {
      const p = produtos[id];
      if (!p || q > (p.estoque || 0)) {
        showToast(`Estoque insuficiente de ${p?.nome || 'produto'}.`);
        return;
      }
    }
    const cliName = cliInput.trim();
    if (pag === 'Fiado' && !cliName) {
      showToast('Escolha o cliente para vender fiado.');
      return;
    }
    const cr = findClientByName(cliName);
    if (pag === 'Fiado' && !cr) {
      setActiveModal({ type: 'cliente', preName: cliName });
      showToast('Cadastre o cliente para vender fiado.');
      return;
    }
    if (pag === 'Fiado' && cr && cr.limite > 0) {
      const dv = debtOfClient(cr.id);
      if (dv + cartTotal > cr.limite) {
        setActiveModal({
          type: 'ask',
          msg: `${cr.nome} já deve ${brl(dv)}. Com esta venda passa do limite de ${brl(cr.limite)}. Vender mesmo assim?`,
          label: 'Vender mesmo assim',
          onConfirm: () => {
            void executeFinalize(cr, cliName);
          }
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
      const saleId = 'v_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const newSale: Sale = {
        id: saleId,
        num: nextNum,
        ts: Date.now(),
        itens,
        subtotal: Number(cartSubtotal.toFixed(2)),
        desconto: Number(discount.toFixed(2)),
        total: cartTotal,
        pag,
        cliente: (cr ? cr.nome : cliName).slice(0, 120),
        clienteId: cr ? cr.id : '',
        recebido: pag === 'Dinheiro' ? recVal : cartTotal,
        troco: pag === 'Dinheiro' ? trocoVal : 0,
        status: 'ok',
        fiadoPago: pag !== 'Fiado',
        operador: (currentUser?.nome || currentUser?.email || 'Caixa').slice(0, 100),
        operadorUid: auth.currentUser?.uid || ''
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'vendas', saleId), {
        ...newSale,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      for (const item of itens) {
        const p = produtos[item.id];
        if (p) {
          batch.update(doc(db, 'produtos', p.id), {
            estoque: Math.max(0, Number(((p.estoque || 0) - item.qtd).toFixed(4))),
            updatedAt: serverTimestamp()
          });
        }
      }

      await batch.commit();

      handleClearCart();
      setActiveModal({ type: 'cupom', sale: newSale });
      showToast('Venda finalizada com sucesso!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'vendas');
      } catch {
        showToast('Erro ao finalizar venda na nuvem.');
      }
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

  // Cancel sale (Admin only, atomic batch)
  const handleCancelSale = (saleId: string) => {
    if (!isAdmin) {
      showToast('Apenas administradores podem cancelar vendas.');
      return;
    }
    const v = vendas[saleId];
    if (!v || v.status === 'cancelada') return;
    setActiveModal({
      type: 'ask',
      msg: `Cancelar a venda nº ${v.num} de ${brl(v.total)}? Os produtos voltarão para o estoque.`,
      label: 'Cancelar venda',
      danger: true,
      onConfirm: async () => {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'vendas', saleId), {
            status: 'cancelada',
            canceladaEm: Date.now(),
            updatedAt: serverTimestamp()
          });
          for (const i of v.itens) {
            const p = produtos[i.id];
            if (p) {
              batch.update(doc(db, 'produtos', p.id), {
                estoque: Number(((p.estoque || 0) + i.qtd).toFixed(4)),
                updatedAt: serverTimestamp()
              });
            }
          }
          await batch.commit();
          showToast('Venda cancelada e estoque devolvido.');
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.UPDATE, `vendas/${saleId}`);
          } catch {
            showToast('Erro ao cancelar venda.');
          }
        }
      }
    });
  };

  // Export sales report as CSV
  const handleExportCSV = (list: Sale[]) => {
    const header = ['Numero', 'Data/Hora', 'Status', 'Itens', 'Pagamento', 'Fiado', 'Cliente', 'Operador', 'Subtotal', 'Desconto', 'Total'];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = list.map(v => [
      v.num,
      dt(v.ts),
      v.status === 'cancelada' ? 'Cancelada' : 'OK',
      v.itens.map(i => `${qn(i.qtd)}x ${i.nome}`).join(' | '),
      v.pag,
      v.pag === 'Fiado' ? (v.fiadoPago ? 'Pago' : 'Em aberto') : '-',
      v.cliente || '',
      v.operador || '',
      v.subtotal.toFixed(2).replace('.', ','),
      v.desconto.toFixed(2).replace('.', ','),
      v.total.toFixed(2).replace('.', ',')
    ]);

    const csv = '\uFEFF' + [header, ...rows].map(r => r.map(escapeCsv).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vendas-ovos-do-grande-${todayKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Relatório CSV exportado!');
  };

  const isDark = theme === 'dark';

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#15120c] text-[#1c1810] dark:text-[#f3eee3] flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <img
            src="/logo.png"
            alt="Ovos do Grande"
            className="h-20 w-auto mx-auto object-contain mix-blend-multiply dark:mix-blend-screen animate-pulse"
          />
          <p className="text-sm font-semibold text-neutral-500">Conectando ao sistema...</p>
        </div>
      </div>
    );
  }

  // Logged in, but blocked or missing profile
  if (fbUser && blockedReason) {
    return (
      <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#15120c] text-[#1c1810] dark:text-[#f3eee3] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-8 shadow-2xl space-y-5 text-center">
          <img
            src="/logo.png"
            alt="Ovos do Grande"
            className="h-16 w-auto mx-auto object-contain mix-blend-multiply dark:mix-blend-screen"
          />
          <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold font-['Archivo']">Acesso bloqueado</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{blockedReason}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-['Archivo'] font-extrabold rounded-xl text-sm shadow transition-all"
          >
            Voltar para o login
          </button>
        </div>
      </div>
    );
  }

  // Login / First-run Admin Setup Screen (Usuário e Senha)
  if (!currentUser) {
    const isSetup = authMode === 'setup';
    return (
      <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#15120c] text-[#1c1810] dark:text-[#f3eee3] flex items-center justify-center p-4 transition-colors duration-200">
        <div className="w-full max-w-md bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-8 shadow-2xl space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Alternar tema"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-neutral-700" />}
            </button>
          </div>

          <div className="text-center space-y-3">
            <div className="inline-block py-1">
              <img
                src="/logo.png"
                alt="Ovos do Grande"
                className="h-20 w-auto mx-auto object-contain mix-blend-multiply dark:mix-blend-screen"
              />
            </div>
            <h1 className="text-2xl font-extrabold font-['Archivo'] tracking-tight">
              {isSetup ? 'Primeiro Acesso — Administrador' : 'Acesso ao Sistema'}
            </h1>
            <p className="text-sm text-neutral-500">
              {isSetup
                ? 'Crie o primeiro usuário Administrador para liberar o PDV e cadastrar sua equipe.'
                : 'Entre com seu usuário e senha para acessar o PDV.'}
            </p>
          </div>

          <form onSubmit={isSetup ? handleBootstrapAdmin : handlePasswordLogin} className="space-y-4">
            {authError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 rounded-xl text-sm font-semibold">
                {authError}
              </div>
            )}

            {isSetup && (
              <div>
                <label className="text-xs font-semibold text-neutral-500 mb-1 block">Seu Nome</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={setupNome}
                  onChange={e => setSetupNome(e.target.value)}
                  placeholder="Ex: Antônio"
                  className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-neutral-500 mb-1 block">Usuário</label>
              <div className="relative">
                <User className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUser}
                  onChange={e => setLoginUser(e.target.value)}
                  placeholder="Ex: admin"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-neutral-500 mb-1 block">
                {isSetup ? 'Crie uma Senha (mín. 6 caracteres)' : 'Senha'}
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-400" />
                <input
                  type="password"
                  required
                  minLength={isSetup ? 6 : 1}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  value={loginPass}
                  onChange={e => setLoginPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#e89b24]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full py-3.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-60 text-[#1c1810] font-['Archivo'] font-extrabold rounded-xl text-base shadow-lg transition-all"
            >
              {signingIn
                ? isSetup
                  ? 'Criando administrador...'
                  : 'Entrando...'
                : isSetup
                ? 'Criar Administrador e Entrar'
                : 'Entrar no Sistema'}
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => {
                setAuthError('');
                setAuthMode(isSetup ? 'login' : 'setup');
              }}
              className="text-xs font-bold text-[#e89b24] hover:underline"
            >
              {isSetup
                ? 'Já tenho conta — voltar para o login'
                : 'Primeiro acesso? Criar conta de Administrador'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fcfbf9] dark:bg-[#15120c] text-[#1c1810] dark:text-[#f3eee3] transition-colors duration-200">
      {/* Header */}
      <header className="border-b-4 border-[#e89b24] bg-white dark:bg-[#1e1910] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center py-1">
            <img
              src="/logo.png"
              alt="Ovos do Grande — Jesus é o nosso rei"
              className="h-16 sm:h-20 w-auto object-contain mix-blend-multiply dark:mix-blend-screen"
            />
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              <User className="w-4 h-4 text-[#e89b24]" />
              <span>
                {currentUser.nome} ({currentUser.cargo === 'admin' ? 'Admin' : 'Caixa'})
              </span>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveModal({ type: 'usuarios' })}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                title="Gerenciar Usuários"
              >
                <Shield className="w-4 h-4 text-[#e89b24]" />
                <span className="hidden sm:inline">Usuários</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveModal({ type: 'alterar_senha' })}
              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Alterar minha senha"
              aria-label="Alterar minha senha"
            >
              <KeyRound className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Alternar tema"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-neutral-700" />}
            </button>
            <button
              type="button"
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
              { id: 'estoque', label: 'Estoque', icon: Package, count: lowStockCount },
              { id: 'vendas', label: 'Vendas', icon: TrendingUp },
              { id: 'fiado', label: 'Clientes e Fiado', icon: Users, count: openFiadoClientsCount },
              { id: 'caixa', label: 'Caixa do Dia', icon: Wallet }
            ].map(item => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-sm transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#1c1810] text-[#e89b24] dark:bg-[#f3eee3] dark:text-[#1c1810] shadow-md'
                      : 'hover:bg-neutral-200/60 dark:hover:bg-neutral-800/60 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.id === 'estoque' && lowStockCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] bg-red-600 text-white rounded-full font-extrabold">
                      {lowStockCount}
                    </span>
                  )}
                  {item.id === 'fiado' && openFiadoClientsCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] bg-amber-500 text-[#1c1810] rounded-full font-extrabold">
                      {openFiadoClientsCount}
                    </span>
                  )}
                  {item.id === 'caixa' && (!currentCaixa || currentCaixa.status !== 'aberto') && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] bg-red-600 text-white rounded-full">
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
                <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-500 shrink-0" />
                    <div>
                      <div className="font-bold text-red-700 dark:text-red-300">Caixa Fechado</div>
                      <div className="text-xs text-red-600 dark:text-red-400">
                        Você precisa abrir o caixa do dia com o fundo de troco para realizar vendas.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('caixa')}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm shadow"
                  >
                    Ir para Caixa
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
                  <span>
                    Produtos de exemplo na nuvem. Ajuste em <strong>Estoque &gt; Editar</strong> ou cadastre os seus.
                  </span>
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
                        type="button"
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
                <div className="text-center py-12 border-2 border-dashed border-neutral-300 dark:border-neutral-800 rounded-2xl p-6 space-y-3">
                  <Package className="w-12 h-12 mx-auto text-neutral-400" />
                  <p className="text-neutral-600 dark:text-neutral-400 font-medium">
                    Nenhum produto cadastrado na nuvem.
                  </p>
                  {isAdmin && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveModal({ type: 'produto' })}
                        className="px-4 py-2 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl text-sm"
                      >
                        Cadastrar primeiro produto
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSeedSampleProducts}
                        className="px-4 py-2 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 font-bold rounded-xl text-sm"
                      >
                        Carregar produtos de exemplo
                      </button>
                    </div>
                  )}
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
                      <div
                        key={id}
                        className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800 gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{p.nome}</div>
                          <div className="text-xs text-neutral-500">
                            {brl(p.preco)} cada · <span className="font-bold text-[#e89b24]">{brl(qty * p.preco)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl shrink-0">
                          <button
                            type="button"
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
                            type="button"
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
                  <p className="text-neutral-400 text-sm py-6 text-center">
                    Toque nos produtos ao lado para iniciar a venda.
                  </p>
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
                <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">
                  Forma de Pagamento
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAGS.map(p => (
                    <button
                      key={p}
                      type="button"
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
                  <label className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">
                    Valor Recebido (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={recInput}
                    onChange={e => setRecInput(e.target.value)}
                    placeholder="Ex: 50.00"
                    className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
                  />
                  {cartTotal > 0 && recInput.trim() !== '' && (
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
                  <span>
                    Cliente {pag === 'Fiado' && <span className="text-red-500">* obrigatório</span>}
                  </span>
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
                  {clisList.map(c => (
                    <option key={c.id} value={c.nome} />
                  ))}
                </datalist>

                {matchedCustomer && (
                  <div className="text-xs text-neutral-500 bg-neutral-50 dark:bg-neutral-900 p-2 rounded-lg space-y-0.5">
                    <div>
                      {matchedCustomer.tel && `${matchedCustomer.tel} · `}Fiado em aberto: <b>{brl(clientDebt)}</b>{' '}
                      {matchedCustomer.limite > 0 && `· Limite: ${brl(matchedCustomer.limite)}`}
                    </div>
                    {isOverLimit && (
                      <div className="text-red-500 font-bold">
                        Esta venda passa do limite de crédito do cliente.
                      </div>
                    )}
                  </div>
                )}
                {!matchedCustomer && cliInput.trim() && pag === 'Fiado' && (
                  <button
                    type="button"
                    onClick={() => setActiveModal({ type: 'cliente', preName: cliInput.trim() })}
                    className="text-xs text-[#e89b24] font-bold hover:underline mt-1 block"
                  >
                    + Cadastrar &ldquo;{cliInput.trim()}&rdquo; agora
                  </button>
                )}
              </div>

              {/* Action buttons */}
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={handleFinalizeSale}
                  disabled={cartEntries.length === 0 || busy || !currentCaixa || currentCaixa.status !== 'aberto'}
                  className="w-full py-3.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-['Archivo'] font-extrabold rounded-xl text-base shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <Check className="w-5 h-5" />
                  <span>{busy ? 'Finalizando...' : 'Finalizar Venda'}</span>
                </button>
                {cartEntries.length > 0 && (
                  <button
                    type="button"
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
                <p className="text-sm text-neutral-500">
                  Gerencie seus produtos, custos, preços e movimentações na nuvem.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveModal({ type: 'produto' })}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl shadow transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo Produto</span>
                </button>
              )}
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
                      {isAdmin && <th className="py-3 px-4 font-semibold text-center">Ações</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {prodsList.map(p => {
                      const est = p.estoque || 0;
                      const isLow = est <= (p.minimo || 0);
                      const tConfig = TIPOS[p.tipo] || TIPOS.outro;
                      return (
                        <tr
                          key={p.id}
                          className="border-b border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold shrink-0"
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
                          {isAdmin && (
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'entrada' })}
                                  className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold"
                                >
                                  Entrada
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'perda' })}
                                  className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold text-red-500"
                                >
                                  Perda
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'mov', id: p.id, tipo: 'contagem' })}
                                  className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold"
                                >
                                  Contar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'produto', id: p.id })}
                                  className="p-1.5 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-lg"
                                  title="Editar produto"
                                >
                                  <Edit3 className="w-4 h-4 text-neutral-500" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {prodsList.length === 0 && (
                      <tr>
                        <td colSpan={isAdmin ? 6 : 5} className="py-8 text-center text-neutral-400 space-y-2">
                          <div>Nenhum produto cadastrado na nuvem.</div>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSeedSampleProducts}
                              className="px-3.5 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-[#1c1810] dark:text-[#f3eee3] font-bold rounded-xl text-xs"
                            >
                              Carregar produtos de exemplo
                            </button>
                          )}
                        </td>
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
                        .slice(0, 20)
                        .map(m => {
                          const qtyFormatted =
                            m.tipo === 'perda'
                              ? `-${qn(Math.abs(m.qtd))}`
                              : m.tipo === 'entrada'
                              ? `+${qn(m.qtd)}`
                              : m.qtd > 0
                              ? `+${qn(m.qtd)}`
                              : qn(m.qtd);

                          return (
                            <tr key={m.id} className="border-b border-neutral-100 dark:border-neutral-800">
                              <td className="py-3 px-4 text-neutral-500">{dt(m.ts)}</td>
                              <td className="py-3 px-4 font-semibold">{m.nome}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                    m.tipo === 'entrada'
                                      ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                                      : m.tipo === 'perda'
                                      ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                  }`}
                                >
                                  {m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'perda' ? 'Perda' : 'Contagem'}
                                </span>
                              </td>
                              <td
                                className={`py-3 px-4 text-right font-bold ${
                                  m.tipo === 'perda' || (m.tipo === 'contagem' && m.qtd < 0)
                                    ? 'text-red-500'
                                    : m.tipo === 'entrada' || (m.tipo === 'contagem' && m.qtd > 0)
                                    ? 'text-green-600'
                                    : ''
                                }`}
                              >
                                {qtyFormatted}
                              </td>
                              <td className="py-3 px-4 text-neutral-500">{m.obs || '—'}</td>
                            </tr>
                          );
                        })}
                      {Object.keys(movs).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-neutral-400">
                            Nenhuma movimentação registrada na nuvem.
                          </td>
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
        {tab === 'vendas' &&
          (() => {
            const from =
              periodo === 'hoje'
                ? todayStartTs
                : periodo === '7'
                ? todayStartTs - 6 * 864e5
                : periodo === '30'
                ? todayStartTs - 29 * 864e5
                : 0;
            const filteredVendas = vendasList.filter(v => v.ts >= from);
            const activeVendas = filteredVendas.filter(v => v.status !== 'cancelada');

            const faturamento = activeVendas.reduce((s, v) => s + (v.total || 0), 0);
            const custoTotal = activeVendas.reduce(
              (s, v) => s + v.itens.reduce((acc, i) => acc + i.qtd * (i.custo || 0), 0),
              0
            );
            const perdasCusto = Object.values(movs)
              .filter(m => m.tipo === 'perda' && m.ts >= from)
              .reduce((s, m) => s + Math.abs(m.qtd) * (m.custo || 0), 0);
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
            const sortedProds = Object.entries(byProd)
              .sort((a, b) => b[1].v - a[1].v)
              .slice(0, 6);
            const maxProdVal = Math.max(1, ...sortedProds.map(x => x[1].v));

            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold font-['Archivo']">Relatório de Vendas</h2>
                    <p className="text-sm text-neutral-500">
                      Acompanhe faturamento, lucro bruto e desempenho sincronizados.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={periodo}
                      onChange={e => setPeriodo(e.target.value as typeof periodo)}
                      className="py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] text-sm font-semibold"
                    >
                      <option value="hoje">Hoje</option>
                      <option value="7">Últimos 7 dias</option>
                      <option value="30">Últimos 30 dias</option>
                      <option value="tudo">Todo o período</option>
                    </select>
                    <button
                      type="button"
                      disabled={filteredVendas.length === 0}
                      onClick={() => handleExportCSV(filteredVendas)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 text-sm font-semibold"
                    >
                      <Download className="w-4 h-4 text-[#e89b24]" />
                      <span className="hidden sm:inline">Exportar CSV</span>
                    </button>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                    <span className="text-xs text-neutral-500 font-medium">Faturamento</span>
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-[#e89b24]">
                      {brl(faturamento)}
                    </div>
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
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-green-600">
                      {brl(faturamento - custoTotal)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                    <span className="text-xs text-neutral-500 font-medium">Perdas (Custo)</span>
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-red-500">
                      {brl(perdasCusto)}
                    </div>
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
                            <div
                              className="h-full bg-[#e89b24] rounded-full"
                              style={{ width: `${(val / maxPagVal) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                      {Object.keys(byPag).length === 0 && (
                        <p className="text-neutral-400 text-sm">Sem vendas no período.</p>
                      )}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                    <h3 className="font-bold text-lg font-['Archivo']">Produtos Mais Vendidos</h3>
                    <div className="space-y-3">
                      {sortedProds.map(([nome, data]) => (
                        <div key={nome} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-semibold truncate pr-2">{nome}</span>
                            <span className="font-bold whitespace-nowrap">
                              {qn(data.q)} un. ({brl(data.v)})
                            </span>
                          </div>
                          <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#e89b24] rounded-full"
                              style={{ width: `${(data.v / maxProdVal) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                      {sortedProds.length === 0 && (
                        <p className="text-neutral-400 text-sm">Sem vendas no período.</p>
                      )}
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
                              <tr
                                key={v.id}
                                className={`border-b border-neutral-100 dark:border-neutral-800 ${
                                  canc ? 'opacity-60 bg-neutral-50 dark:bg-neutral-900/20' : ''
                                }`}
                              >
                                <td className="py-3 px-4 font-semibold">#{v.num}</td>
                                <td className="py-3 px-4 text-neutral-500">{dt(v.ts)}</td>
                                <td className="py-3 px-4">
                                  <span className={canc ? 'line-through' : ''}>
                                    {v.itens.map(i => `${qn(i.qtd)}× ${i.nome}`).join(', ')}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div>
                                    {v.pag} {v.pag === 'Fiado' && (v.fiadoPago ? '· pago' : '· em aberto')}
                                  </div>
                                  {v.cliente && <div className="text-xs text-neutral-500">{v.cliente}</div>}
                                  {v.operador && <div className="text-[11px] text-neutral-400">Op: {v.operador}</div>}
                                </td>
                                <td className="py-3 px-4 text-right font-bold">
                                  <span className={canc ? 'line-through text-neutral-400' : 'text-[#e89b24]'}>
                                    {brl(v.total)}
                                  </span>
                                  {canc && <span className="block text-xs text-red-500 font-normal">Cancelada</span>}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setActiveModal({ type: 'cupom', sale: v })}
                                      className="px-3 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold"
                                    >
                                      Cupom
                                    </button>
                                    {!canc && isAdmin && (
                                      <button
                                        type="button"
                                        onClick={() => handleCancelSale(v.id)}
                                        className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-300 rounded-lg text-xs font-semibold"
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
                              <td colSpan={6} className="py-8 text-center text-neutral-400">
                                Nenhuma venda encontrada neste período.
                              </td>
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
        {tab === 'fiado' &&
          (() => {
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

            const filteredClis = clisList.filter(
              c =>
                !buscaCli ||
                c.nome.toLowerCase().includes(buscaCli.toLowerCase()) ||
                c.tel.includes(buscaCli)
            );

            const allPagos = vendasList
              .filter(v => v.pag === 'Fiado' && v.status !== 'cancelada' && v.fiadoPago && v.pagoEm)
              .sort((a, b) => (b.pagoEm || 0) - (a.pagoEm || 0));

            const recebido30d = allPagos
              .filter(v => (v.pagoEm || 0) >= Date.now() - 30 * 864e5)
              .reduce((s, v) => s + (v.total || 0), 0);

            const pagosRecentes = allPagos.slice(0, 15);

            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold font-['Archivo']">Clientes e Fiado</h2>
                    <p className="text-sm text-neutral-500">
                      Controle contas em aberto e limites sincronizados em tempo real.
                    </p>
                  </div>
                  <button
                    type="button"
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
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-red-500">
                      {brl(totalAReceber)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                    <span className="text-xs text-neutral-500 font-medium">Clientes com Fiado</span>
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1">{groupsList.length}</div>
                  </div>
                  <div className="bg-white dark:bg-[#221d14] p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
                    <span className="text-xs text-neutral-500 font-medium">Recebido nos Últimos 30 Dias</span>
                    <div className="text-2xl font-['Archivo'] font-extrabold mt-1 text-green-600">
                      {brl(recebido30d)}
                    </div>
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
                            const waLink = getWhatsAppDebtLink(o.tel, o.nome, o.t);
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
                                      type="button"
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
                              <td colSpan={6} className="py-8 text-center text-neutral-400">
                                Nenhuma conta de fiado em aberto na nuvem.
                              </td>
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
                                <td className="py-3 px-4 text-right">
                                  {c.limite > 0 ? brl(c.limite) : 'Sem limite'}
                                </td>
                                <td
                                  className={`py-3 px-4 text-right font-bold ${
                                    dv > 0 ? 'text-red-500' : 'text-neutral-500'
                                  }`}
                                >
                                  {brl(dv)}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setActiveModal({ type: 'cliente', id: c.id })}
                                      className="px-3 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold"
                                    >
                                      Editar
                                    </button>
                                    {dv > 0 && (
                                      <button
                                        type="button"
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
                              <td colSpan={6} className="py-8 text-center text-neutral-400">
                                Nenhum cliente encontrado.
                              </td>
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
                              <td colSpan={4} className="py-8 text-center text-neutral-400">
                                Nenhum recebimento registrado recentemente.
                              </td>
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
        {tab === 'caixa' &&
          (() => {
            const cx = currentCaixa;
            const isOpen = cx && cx.status === 'aberto';
            const isClosedToday = cx && cx.status === 'fechado';

            const byPagToday: Record<string, number> = {};
            todayVendas.forEach(v => {
              byPagToday[v.pag] = (byPagToday[v.pag] || 0) + (v.total || 0);
            });

            const fiadoRecTodayTotal = todayFiadoRecebidos.reduce((s, v) => s + (v.total || 0), 0);
            const totalVendasHoje = todayVendas.reduce((s, v) => s + (v.total || 0), 0);
            const expectedCashInDrawer =
              (cx?.fundoTroco || 0) + todayDinheiroVendas + todayDinheiroFiado - totalSangriasHoje;

            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold font-['Archivo']">Abertura e Fechamento de Caixa</h2>
                    <p className="text-sm text-neutral-500">
                      Controle fundo de troco, sangrias, recebimentos em dinheiro e conferência diária.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {!cx && (
                      <button
                        type="button"
                        onClick={() => setActiveModal({ type: 'abrir_caixa' })}
                        className="flex items-center gap-2 px-5 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow transition-all"
                      >
                        <Wallet className="w-5 h-5" />
                        <span>Abrir Caixa do Dia</span>
                      </button>
                    )}
                    {isClosedToday && isAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveModal({ type: 'abrir_caixa', reopen: true })}
                        className="flex items-center gap-2 px-4 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl shadow text-sm"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Reabrir Caixa de Hoje</span>
                      </button>
                    )}
                    {isOpen && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveModal({ type: 'sangria' })}
                          className="flex items-center gap-2 px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 font-bold rounded-xl text-sm"
                        >
                          <ArrowUpRight className="w-4 h-4 text-red-500" />
                          <span>Registrar Sangria</span>
                        </button>
                        <button
                          type="button"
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
                <div
                  className={`p-6 rounded-2xl border ${
                    isOpen
                      ? 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900'
                      : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                        Status do Caixa ({todayKey.split('-').reverse().join('/')})
                      </span>
                      <div
                        className={`text-2xl font-['Archivo'] font-extrabold mt-1 ${
                          isOpen ? 'text-green-600' : 'text-amber-600'
                        }`}
                      >
                        {isOpen ? 'Caixa Aberto' : isClosedToday ? 'Caixa Fechado (Encerrado)' : 'Caixa Não Aberto'}
                      </div>
                      {cx && (
                        <div className="text-xs text-neutral-500 mt-1 space-y-0.5">
                          <div>
                            Aberto às {dt(cx.aberturaTs)} por <b>{cx.operadorAbertura}</b> · Fundo de troco:{' '}
                            <b>{brl(cx.fundoTroco)}</b>
                          </div>
                          {isClosedToday && cx.fechamentoTs && (
                            <div>
                              Fechado às {dt(cx.fechamentoTs)} por <b>{cx.operadorFechamento || 'Operador'}</b> · Contado:{' '}
                              <b>{brl(cx.dinheiroContado || 0)}</b>
                              {typeof cx.diferenca === 'number' && (
                                <>
                                  {' '}
                                  · Diferença:{' '}
                                  <b
                                    className={
                                      Math.abs(cx.diferenca) < 0.01
                                        ? 'text-green-600'
                                        : cx.diferenca > 0
                                        ? 'text-blue-600'
                                        : 'text-red-500'
                                    }
                                  >
                                    {Math.abs(cx.diferenca) < 0.01
                                      ? 'Batido'
                                      : cx.diferenca > 0
                                      ? `+${brl(cx.diferenca)}`
                                      : brl(cx.diferenca)}
                                  </b>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    {cx && (
                      <div className="flex gap-3 flex-wrap text-right">
                        <div className="bg-white dark:bg-[#221d14] px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
                          <span className="text-xs text-neutral-500 block">Vendas Hoje</span>
                          <span className="text-xl font-bold font-['Archivo'] text-[#e89b24]">
                            {brl(totalVendasHoje)}
                          </span>
                        </div>
                        <div className="bg-white dark:bg-[#221d14] px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
                          <span className="text-xs text-neutral-500 block">Dinheiro em Gaveta (Esp.)</span>
                          <span className="text-xl font-bold font-['Archivo'] text-green-600">
                            {brl(expectedCashInDrawer)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {cx && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Today payment summary */}
                    <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                      <h3 className="font-bold text-lg font-['Archivo']">Resumo do Dia por Pagamento</h3>
                      <div className="space-y-2.5">
                        {PAGS.map(p => {
                          const val = byPagToday[p] || 0;
                          return (
                            <div
                              key={p}
                              className="flex justify-between items-center py-2 border-b border-neutral-100 dark:border-neutral-800 text-sm"
                            >
                              <span className="font-semibold">{p}</span>
                              <span className="font-bold text-[#e89b24]">{brl(val)}</span>
                            </div>
                          );
                        })}
                        <div className="flex justify-between items-center py-2 border-b border-neutral-100 dark:border-neutral-800 text-sm">
                          <span className="font-semibold text-green-600">Recebimentos de Fiado (Hoje)</span>
                          <span className="font-bold text-green-600">
                            {brl(fiadoRecTodayTotal)}
                            {todayDinheiroFiado > 0 ? ` (${brl(todayDinheiroFiado)} em dinheiro)` : ''}
                          </span>
                        </div>
                        <div className="flex justify-between items-center pt-2 font-bold text-base">
                          <span>Total de Vendas Hoje</span>
                          <span>{brl(totalVendasHoje)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Sangrias / Retiradas */}
                    <div className="bg-white dark:bg-[#221d14] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
                      <div className="flex justify-between items-center">
                        <h3 className="font-bold text-lg font-['Archivo']">Sangrias / Retiradas</h3>
                        {totalSangriasHoje > 0 && (
                          <span className="text-sm font-bold text-red-500">-{brl(totalSangriasHoje)}</span>
                        )}
                      </div>
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {cx.sangrias && cx.sangrias.length > 0 ? (
                          cx.sangrias.map((sg, idx) => (
                            <div
                              key={idx}
                              className="flex justify-between items-center p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-sm border border-neutral-200 dark:border-neutral-800"
                            >
                              <div>
                                <div className="font-semibold">{sg.motivo}</div>
                                <div className="text-xs text-neutral-500">
                                  {dt(sg.ts)} · {sg.operador}
                                </div>
                              </div>
                              <span className="font-bold text-red-500">-{brl(sg.valor)}</span>
                            </div>
                          ))
                        ) : (
                          <p className="text-neutral-400 text-sm py-6 text-center">
                            Nenhuma sangria registrada hoje.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Histórico de Caixas */}
                <div className="space-y-3 pt-2">
                  <h3 className="text-lg font-bold font-['Archivo']">Histórico de Caixas</h3>
                  <div className="bg-white dark:bg-[#221d14] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-neutral-500">
                            <th className="py-3 px-4 font-semibold">Data</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                            <th className="py-3 px-4 font-semibold text-right">Fundo</th>
                            <th className="py-3 px-4 font-semibold text-right">Sangrias</th>
                            <th className="py-3 px-4 font-semibold text-right">Contado</th>
                            <th className="py-3 px-4 font-semibold text-right">Diferença</th>
                            <th className="py-3 px-4 font-semibold">Operador</th>
                          </tr>
                        </thead>
                        <tbody>
                          {caixasHistory.slice(0, 30).map(item => {
                            const sgTotal = (item.sangrias || []).reduce((s, sg) => s + sg.valor, 0);
                            const diff = item.diferenca;
                            return (
                              <tr key={item.id} className="border-b border-neutral-100 dark:border-neutral-800">
                                <td className="py-3 px-4 font-semibold">
                                  {item.data.split('-').reverse().join('/')}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                      item.status === 'aberto'
                                        ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                                        : 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                                    }`}
                                  >
                                    {item.status === 'aberto' ? 'Aberto' : 'Fechado'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right">{brl(item.fundoTroco)}</td>
                                <td className="py-3 px-4 text-right text-red-500">
                                  {sgTotal > 0 ? `-${brl(sgTotal)}` : '—'}
                                </td>
                                <td className="py-3 px-4 text-right font-semibold">
                                  {typeof item.dinheiroContado === 'number' ? brl(item.dinheiroContado) : '—'}
                                </td>
                                <td className="py-3 px-4 text-right font-bold">
                                  {typeof diff === 'number' ? (
                                    <span
                                      className={
                                        Math.abs(diff) < 0.01
                                          ? 'text-green-600'
                                          : diff > 0
                                          ? 'text-blue-600'
                                          : 'text-red-500'
                                      }
                                    >
                                      {Math.abs(diff) < 0.01
                                        ? 'Batido'
                                        : diff > 0
                                        ? `+${brl(diff)}`
                                        : brl(diff)}
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="py-3 px-4 text-xs text-neutral-500">
                                  {item.operadorFechamento || item.operadorAbertura}
                                </td>
                              </tr>
                            );
                          })}
                          {caixasHistory.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-neutral-400">
                                Nenhum registro de caixa encontrado.
                              </td>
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
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 py-6 text-center text-xs text-neutral-500">
        <p>Ovos do Grande — Sistema de PDV e Estoque na Nuvem · Jesus é o nosso Rei</p>
      </footer>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1c1810] text-[#f3eee3] px-5 py-3 rounded-xl shadow-xl font-semibold text-sm animate-fade-in flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#e89b24] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Modals */}
      <Modals
        activeModal={activeModal}
        setActiveModal={setActiveModal}
        currentUser={currentUser}
        todayKey={todayKey}
        currentCaixa={currentCaixa}
        todayDinheiroVendas={todayDinheiroVendas}
        todayDinheiroFiado={todayDinheiroFiado}
        produtos={produtos}
        clientes={clientes}
        usuarios={usuarios}
        abertasVendas={abertasVendas}
        tab={tab}
        setCliInput={setCliInput}
        findClientByName={findClientByName}
        getClientKey={getClientKey}
        debtOfClient={debtOfClient}
        generateCupomText={generateCupomText}
        showToast={showToast}
      />
    </div>
  );
}
