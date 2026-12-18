import React, { useState } from 'react';
import {
  Copy,
  Printer,
  MessageCircle,
  X,
  UserPlus
} from 'lucide-react';
import {
  db,
  auth,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  resolveLoginEmail,
  createOperatorAuthAccount,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  OperationType,
  handleFirestoreError
} from '../firebase';
import {
  type ActiveModal,
  type AppUser,
  type CashRegister,
  type Customer,
  type Product,
  type Sale,
  PAGS,
  TIPOS,
  brl,
  dd,
  qn,
  formatWhatsAppNumber
} from '../types';

interface ModalsProps {
  activeModal: ActiveModal;
  setActiveModal: (m: ActiveModal) => void;
  currentUser: AppUser;
  todayKey: string;
  currentCaixa: CashRegister | null;
  todayDinheiroVendas: number;
  todayDinheiroFiado: number;
  produtos: Record<string, Product>;
  clientes: Record<string, Customer>;
  usuarios: Record<string, AppUser>;
  abertasVendas: Sale[];
  tab: string;
  setCliInput: (v: string) => void;
  findClientByName: (name: string) => Customer | null;
  getClientKey: (v: Sale) => string;
  debtOfClient: (clientId: string) => number;
  generateCupomText: (v: Sale) => string;
  showToast: (msg: string) => void;
}

export function Modals(props: ModalsProps) {
  const { activeModal, setActiveModal } = props;
  if (!activeModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-[#1e1910] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto text-[#1c1810] dark:text-[#f3eee3]">
        {activeModal.type === 'cupom' && (
          <CupomModal
            sale={activeModal.sale}
            clientes={props.clientes}
            findClientByName={props.findClientByName}
            generateCupomText={props.generateCupomText}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'abrir_caixa' && (
          <AbrirCaixaModal
            todayKey={props.todayKey}
            currentCaixa={props.currentCaixa}
            reopen={activeModal.reopen}
            currentUser={props.currentUser}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'fechar_caixa' && props.currentCaixa && (
          <FecharCaixaModal
            todayKey={props.todayKey}
            currentCaixa={props.currentCaixa}
            todayDinheiroVendas={props.todayDinheiroVendas}
            todayDinheiroFiado={props.todayDinheiroFiado}
            currentUser={props.currentUser}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'sangria' && props.currentCaixa && (
          <SangriaModal
            todayKey={props.todayKey}
            currentCaixa={props.currentCaixa}
            currentUser={props.currentUser}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'usuarios' && (
          <UsuariosModal
            usuarios={props.usuarios}
            currentUserId={props.currentUser.id}
            setActiveModal={setActiveModal}
            showToast={props.showToast}
          />
        )}

        {activeModal.type === 'usuario_form' && (
          <UsuarioFormModal
            uid={activeModal.id}
            existing={activeModal.id ? props.usuarios[activeModal.id] : null}
            setActiveModal={setActiveModal}
            showToast={props.showToast}
          />
        )}

        {activeModal.type === 'alterar_senha' && (
          <AlterarSenhaModal
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'produto' && (
          <ProdutoModal
            pid={activeModal.id}
            existing={activeModal.id ? props.produtos[activeModal.id] : null}
            currentUser={props.currentUser}
            setActiveModal={setActiveModal}
            showToast={props.showToast}
          />
        )}

        {activeModal.type === 'mov' && props.produtos[activeModal.id] && (
          <MovModal
            product={props.produtos[activeModal.id]}
            tipo={activeModal.tipo}
            currentUser={props.currentUser}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'cliente' && (
          <ClienteModal
            cid={activeModal.id}
            preName={activeModal.preName || ''}
            existing={activeModal.id ? props.clientes[activeModal.id] : null}
            isAdmin={props.currentUser.cargo === 'admin'}
            tab={props.tab}
            setCliInput={props.setCliInput}
            findClientByName={props.findClientByName}
            debtOfClient={props.debtOfClient}
            setActiveModal={setActiveModal}
            showToast={props.showToast}
          />
        )}

        {activeModal.type === 'receber' && (
          <ReceberFiadoModal
            clienteKey={activeModal.clienteKey}
            abertasVendas={props.abertasVendas}
            clientes={props.clientes}
            getClientKey={props.getClientKey}
            showToast={props.showToast}
            onClose={() => setActiveModal(null)}
          />
        )}

        {activeModal.type === 'ask' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold font-['Archivo']">Confirmação necessária</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{activeModal.msg}</p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 font-bold rounded-xl text-sm"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = activeModal.onConfirm;
                  setActiveModal(null);
                  fn();
                }}
                className={`flex-1 py-2.5 font-bold rounded-xl text-sm shadow ${
                  activeModal.danger
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810]'
                }`}
              >
                {activeModal.label}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Cupom Modal ---
function CupomModal({
  sale,
  clientes,
  findClientByName,
  generateCupomText,
  showToast,
  onClose
}: {
  sale: Sale;
  clientes: Record<string, Customer>;
  findClientByName: (n: string) => Customer | null;
  generateCupomText: (v: Sale) => string;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const cupText = generateCupomText(sale);
  const initialPhone =
    (sale.clienteId && clientes[sale.clienteId]?.tel) ||
    (sale.cliente ? findClientByName(sale.cliente)?.tel : '') ||
    '';

  const [showPhoneInput, setShowPhoneInput] = useState(false);
  const [phoneInput, setPhoneInput] = useState(initialPhone);

  const validPhone = formatWhatsAppNumber(phoneInput || initialPhone);
  const waLink = validPhone ? `https://wa.me/${validPhone}?text=${encodeURIComponent(cupText)}` : '';

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Cupom de Venda #{sale.num}</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>

      <pre
        id="cupom-print-area"
        className="p-4 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed border border-neutral-200 dark:border-neutral-800 whitespace-pre-wrap"
      >
        {cupText}
      </pre>

      {showPhoneInput && (
        <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
          <label className="text-xs font-semibold text-neutral-500 block">
            WhatsApp do cliente (com DDD)
          </label>
          <div className="flex gap-2">
            <input
              type="tel"
              value={phoneInput}
              onChange={e => setPhoneInput(e.target.value)}
              placeholder="(85) 99999-0000"
              className="flex-1 py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#221d14] text-sm"
            />
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir</span>
              </a>
            ) : (
              <span className="px-3 py-2 text-xs text-neutral-400 flex items-center">
                Digite com DDD
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 font-bold rounded-xl text-sm flex items-center justify-center gap-2"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir</span>
        </button>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard
              .writeText(cupText)
              .then(() => showToast('Cupom copiado para a área de transferência!'))
              .catch(() => showToast('Não foi possível copiar o cupom.'));
          }}
          className="py-2.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 font-bold rounded-xl text-sm flex items-center justify-center gap-2"
        >
          <Copy className="w-4 h-4" />
          <span>Copiar</span>
        </button>

        {waLink && !showPhoneInput ? (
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
            type="button"
            onClick={() => setShowPhoneInput(v => !v)}
            className="py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="py-2.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

// --- Abrir / Reabrir Caixa Modal ---
function AbrirCaixaModal({
  todayKey,
  currentCaixa,
  reopen,
  currentUser,
  showToast,
  onClose
}: {
  todayKey: string;
  currentCaixa: CashRegister | null;
  reopen?: boolean;
  currentUser: AppUser;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const [fundo, setFundo] = useState(
    currentCaixa ? String(currentCaixa.fundoTroco.toFixed(2)) : '100.00'
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fundoVal = parseFloat(fundo.replace(',', '.'));
    if (isNaN(fundoVal) || fundoVal < 0) {
      showToast('Informe um valor válido para o fundo de troco.');
      return;
    }

    setSaving(true);
    try {
      const ref = doc(db, 'caixas', todayKey);
      if (reopen && currentCaixa) {
        await updateDoc(ref, {
          status: 'aberto',
          fundoTroco: fundoVal,
          aberturaTs: Date.now(),
          operadorAbertura: currentUser.nome || currentUser.email,
          updatedAt: serverTimestamp()
        });
        showToast('Caixa reaberto com sucesso! Sangrias anteriores mantidas.');
      } else {
        await setDoc(ref, {
          id: todayKey,
          data: todayKey,
          aberturaTs: Date.now(),
          fundoTroco: fundoVal,
          sangrias: [],
          status: 'aberto',
          operadorAbertura: currentUser.nome || currentUser.email,
          updatedAt: serverTimestamp()
        });
        showToast('Caixa aberto com sucesso!');
      }
      onClose();
    } catch (error) {
      try {
        handleFirestoreError(error, reopen ? OperationType.UPDATE : OperationType.CREATE, `caixas/${todayKey}`);
      } catch {
        showToast('Erro ao abrir caixa. Verifique sua permissão.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">
          {reopen ? 'Reabrir Caixa do Dia' : 'Abertura de Caixa'}
        </h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-sm text-neutral-500">
        {reopen
          ? 'Reabra o caixa de hoje preservando as vendas e sangrias já registradas.'
          : 'Informe o valor inicial do fundo de troco para iniciar as vendas do dia.'}
      </p>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Fundo de Troco (R$)</label>
        <input
          type="number"
          step="0.01"
          min="0"
          required
          autoFocus
          value={fundo}
          onChange={e => setFundo(e.target.value)}
          placeholder="100.00"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
        />
      </div>
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : reopen ? 'Reabrir Caixa' : 'Abrir Caixa'}
        </button>
      </div>
    </form>
  );
}

// --- Fechar Caixa Modal ---
function FecharCaixaModal({
  todayKey,
  currentCaixa,
  todayDinheiroVendas,
  todayDinheiroFiado,
  currentUser,
  showToast,
  onClose
}: {
  todayKey: string;
  currentCaixa: CashRegister;
  todayDinheiroVendas: number;
  todayDinheiroFiado: number;
  currentUser: AppUser;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const totalSangrias = (currentCaixa.sangrias || []).reduce((s, sg) => s + sg.valor, 0);
  const expectedCash =
    (currentCaixa.fundoTroco || 0) + todayDinheiroVendas + todayDinheiroFiado - totalSangrias;

  const [contado, setContado] = useState(expectedCash.toFixed(2));
  const [saving, setSaving] = useState(false);

  const contadoNum = parseFloat(contado.replace(',', '.'));
  const diff = isNaN(contadoNum) ? 0 : contadoNum - expectedCash;

  const handleFechar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isNaN(contadoNum) || contadoNum < 0) {
      showToast('Informe um valor válido contado na gaveta.');
      return;
    }

    setSaving(true);
    try {
      await updateDoc(doc(db, 'caixas', todayKey), {
        status: 'fechado',
        fechamentoTs: Date.now(),
        operadorFechamento: currentUser.nome || currentUser.email,
        dinheiroContado: contadoNum,
        dinheiroEsperado: Number(expectedCash.toFixed(2)),
        diferenca: Number(diff.toFixed(2)),
        updatedAt: serverTimestamp()
      });
      onClose();
      showToast('Caixa fechado com sucesso!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `caixas/${todayKey}`);
      } catch {
        showToast('Erro ao fechar caixa.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleFechar} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Fechamento de Caixa</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-2 text-sm bg-neutral-50 dark:bg-neutral-900 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
        <div className="flex justify-between">
          <span>Fundo de Troco:</span>
          <b>{brl(currentCaixa.fundoTroco || 0)}</b>
        </div>
        <div className="flex justify-between">
          <span>Vendas em Dinheiro:</span>
          <b>{brl(todayDinheiroVendas)}</b>
        </div>
        {todayDinheiroFiado > 0 && (
          <div className="flex justify-between">
            <span>Fiado Recebido (Dinheiro):</span>
            <b className="text-green-600">+{brl(todayDinheiroFiado)}</b>
          </div>
        )}
        <div className="flex justify-between">
          <span>Total Sangrias:</span>
          <b className="text-red-500">-{brl(totalSangrias)}</b>
        </div>
        <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 font-bold">
          <span>Dinheiro Esperado:</span>
          <span className="text-green-600">{brl(expectedCash)}</span>
        </div>
      </div>

      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Dinheiro Contado na Gaveta (R$)</label>
        <input
          type="number"
          step="0.01"
          min="0"
          required
          autoFocus
          value={contado}
          onChange={e => setContado(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
        />
        {!isNaN(contadoNum) && (
          <div className="mt-2 flex justify-between items-center text-xs font-bold px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <span>Conferência:</span>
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
                ? 'Caixa batido (R$ 0,00)'
                : diff > 0
                ? `Sobra de ${brl(diff)}`
                : `Falta de ${brl(Math.abs(diff))}`}
            </span>
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Fechando...' : 'Confirmar Fechamento'}
        </button>
      </div>
    </form>
  );
}

// --- Sangria Modal ---
function SangriaModal({
  todayKey,
  currentCaixa,
  currentUser,
  showToast,
  onClose
}: {
  todayKey: string;
  currentCaixa: CashRegister;
  currentUser: AppUser;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('Pagamento de despesa / fornecedor');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const vNum = parseFloat(valor.replace(',', '.')) || 0;
    if (vNum <= 0) {
      showToast('Informe um valor maior que zero.');
      return;
    }

    const existingSangrias = currentCaixa.sangrias || [];
    if (existingSangrias.length >= 100) {
      showToast('Limite máximo de sangrias diárias atingido.');
      return;
    }

    const newSangria = {
      ts: Date.now(),
      valor: vNum,
      motivo: motivo.trim().slice(0, 120) || 'Retirada de dinheiro',
      operador: currentUser.nome || currentUser.email
    };

    setSaving(true);
    try {
      await updateDoc(doc(db, 'caixas', todayKey), {
        sangrias: [...existingSangrias, newSangria],
        updatedAt: serverTimestamp()
      });
      onClose();
      showToast('Sangria registrada com sucesso!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `caixas/${todayKey}`);
      } catch {
        showToast('Erro ao registrar sangria.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Registrar Sangria</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-sm text-neutral-500">Retirada de dinheiro do caixa para pagamentos ou sangria.</p>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Valor da Retirada (R$)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          required
          autoFocus
          value={valor}
          onChange={e => setValor(e.target.value)}
          placeholder="0.00"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
        />
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Motivo</label>
        <input
          type="text"
          required
          maxLength={120}
          value={motivo}
          onChange={e => setMotivo(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : 'Confirmar Sangria'}
        </button>
      </div>
    </form>
  );
}

// --- Usuarios Modal ---
function UsuariosModal({
  usuarios,
  currentUserId,
  setActiveModal,
  showToast
}: {
  usuarios: Record<string, AppUser>;
  currentUserId: string;
  setActiveModal: (m: ActiveModal) => void;
  showToast: (m: string) => void;
}) {
  const usersList = Object.values(usuarios).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Gerenciar Usuários</h2>
        <button type="button" onClick={() => setActiveModal(null)} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="flex justify-between items-center gap-2">
        <p className="text-xs text-neutral-500">Operadores e administradores cadastrados no PDV.</p>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'usuario_form' })}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#e89b24] hover:bg-[#d4891b] text-[#1c1810] font-bold rounded-xl text-xs shadow-sm whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Novo Usuário</span>
        </button>
      </div>
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {usersList.map(u => {
          const isMe = u.id === currentUserId;
          const isLegacy = !u.email;
          const isActive = u.ativo !== false;
          return (
            <div
              key={u.id}
              className="flex items-center justify-between gap-2 p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800"
            >
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">
                  {u.nome}{' '}
                  <span className="text-xs font-normal text-neutral-500">({u.usuario || u.id})</span>
                </div>
                <div className="text-[11px] flex items-center gap-2 mt-0.5">
                  <span className="text-[#e89b24] uppercase font-bold">
                    {u.cargo === 'admin' ? 'Administrador' : 'Caixa'}
                  </span>
                  {isMe && <span className="text-neutral-500 font-semibold">· Você</span>}
                  {!isActive && <span className="text-red-500 font-bold">· Bloqueado</span>}
                  {isLegacy && <span className="text-amber-600 font-semibold">· Cadastro antigo</span>}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!isLegacy && (
                  <button
                    type="button"
                    onClick={() => setActiveModal({ type: 'usuario_form', id: u.id })}
                    className="px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 rounded-lg text-xs font-semibold"
                  >
                    Editar
                  </button>
                )}
                {!isMe && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveModal({
                        type: 'ask',
                        msg: `Remover o usuário "${u.nome}" (${u.usuario || u.id})? Ele perderá o acesso imediatamente.`,
                        label: 'Remover',
                        danger: true,
                        onConfirm: async () => {
                          try {
                            await deleteDoc(doc(db, 'usuarios', u.id));
                            showToast('Usuário removido com sucesso.');
                          } catch (error) {
                            try {
                              handleFirestoreError(error, OperationType.DELETE, `usuarios/${u.id}`);
                            } catch {
                              showToast('Erro ao remover usuário.');
                            }
                          }
                        }
                      })
                    }
                    className="px-2.5 py-1 bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-200 rounded-lg text-xs font-semibold"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {usersList.length === 0 && (
          <p className="text-xs text-neutral-400 text-center py-6">Nenhum usuário cadastrado.</p>
        )}
      </div>
      <div className="pt-2">
        <button
          type="button"
          onClick={() => setActiveModal(null)}
          className="w-full py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

// --- Usuario Form Modal ---
function UsuarioFormModal({
  uid,
  existing,
  setActiveModal,
  showToast
}: {
  uid?: string;
  existing: AppUser | null;
  setActiveModal: (m: ActiveModal) => void;
  showToast: (m: string) => void;
}) {
  const [nome, setNome] = useState(existing?.nome || '');
  const [usuario, setUsuario] = useState(existing?.usuario || '');
  const [senha, setSenha] = useState('');
  const [cargo, setCargo] = useState<'admin' | 'caixa'>(existing?.cargo || 'caixa');
  const [ativo, setAtivo] = useState<boolean>(existing ? existing.ativo !== false : true);
  const [saving, setSaving] = useState(false);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = nome.trim().slice(0, 100);
    if (!cleanNome) {
      showToast('Informe o nome completo.');
      return;
    }

    setSaving(true);
    try {
      if (uid && existing) {
        await updateDoc(doc(db, 'usuarios', uid), {
          nome: cleanNome,
          cargo,
          ativo,
          updatedAt: serverTimestamp()
        });
        setActiveModal({ type: 'usuarios' });
        showToast('Usuário atualizado com sucesso!');
      } else {
        const resolved = resolveLoginEmail(usuario);
        if (resolved.usuario.length < 2) {
          showToast('O nome de usuário deve ter pelo menos 2 letras ou números.');
          setSaving(false);
          return;
        }
        if (senha.length < 6) {
          showToast('A senha deve ter pelo menos 6 caracteres.');
          setSaving(false);
          return;
        }

        const newUid = await createOperatorAuthAccount(resolved.email, senha);
        await setDoc(doc(db, 'usuarios', newUid), {
          id: newUid,
          nome: cleanNome,
          usuario: resolved.usuario,
          email: resolved.email,
          cargo,
          ativo: true,
          updatedAt: serverTimestamp()
        });
        setActiveModal({ type: 'usuarios' });
        showToast(`Usuário "${resolved.usuario}" criado com sucesso!`);
      }
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        showToast('Este nome de usuário já está cadastrado. Escolha outro.');
      } else if (code === 'auth/weak-password') {
        showToast('A senha precisa ter pelo menos 6 caracteres.');
      } else if (code === 'auth/operation-not-allowed') {
        showToast('Ative o login "E-mail/senha" no Firebase Console > Authentication.');
      } else {
        try {
          handleFirestoreError(
            error,
            uid ? OperationType.UPDATE : OperationType.CREATE,
            `usuarios/${uid || 'new'}`
          );
        } catch {
          showToast('Erro ao salvar usuário.');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveUser} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">{uid ? 'Editar Usuário' : 'Novo Usuário'}</h2>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'usuarios' })}
          className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nome Completo</label>
        <input
          type="text"
          required
          maxLength={100}
          value={nome}
          onChange={e => setNome(e.target.value)}
          placeholder="Ex: João Caixa"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className={uid ? '' : 'grid grid-cols-2 gap-3'}>
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Usuário (Login)</label>
          <input
            type="text"
            required
            disabled={Boolean(uid)}
            maxLength={60}
            value={usuario}
            onChange={e => setUsuario(e.target.value)}
            placeholder="Ex: joao"
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 disabled:opacity-60 text-sm"
          />
        </div>
        {!uid && (
          <div>
            <label className="text-xs font-semibold text-neutral-500 mb-1 block">Senha (mín. 6)</label>
            <input
              type="password"
              required
              minLength={6}
              value={senha}
              onChange={e => setSenha(e.target.value)}
              placeholder="••••••"
              className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
            />
          </div>
        )}
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Cargo / Permissão</label>
        <select
          value={cargo}
          onChange={e => setCargo(e.target.value as 'admin' | 'caixa')}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
        >
          <option value="caixa">Caixa / Operador (Vendas, Fiado e Caixa)</option>
          <option value="admin">Administrador (Acesso total)</option>
        </select>
      </div>
      {uid && (
        <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={ativo}
            onChange={e => setAtivo(e.target.checked)}
            className="w-4 h-4 accent-[#e89b24]"
          />
          <span>Usuário ativo (pode entrar no sistema)</span>
        </label>
      )}
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'usuarios' })}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Voltar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : 'Salvar Usuário'}
        </button>
      </div>
    </form>
  );
}

// --- Alterar Senha Modal ---
function AlterarSenhaModal({
  showToast,
  onClose
}: {
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (novaSenha.length < 6) {
      showToast('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (novaSenha !== confirmar) {
      showToast('A confirmação da nova senha não confere.');
      return;
    }

    const user = auth.currentUser;
    if (!user || !user.email) {
      showToast('Sessão expirada. Entre novamente.');
      return;
    }

    setSaving(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, senhaAtual);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, novaSenha);
      onClose();
      showToast('Senha alterada com sucesso!');
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        showToast('Senha atual incorreta.');
      } else {
        showToast('Não foi possível alterar a senha. Tente novamente.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Alterar Minha Senha</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Senha Atual</label>
        <input
          type="password"
          required
          autoFocus
          value={senhaAtual}
          onChange={e => setSenhaAtual(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Nova Senha (mín. 6 caracteres)</label>
        <input
          type="password"
          required
          minLength={6}
          value={novaSenha}
          onChange={e => setNovaSenha(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Confirmar Nova Senha</label>
        <input
          type="password"
          required
          minLength={6}
          value={confirmar}
          onChange={e => setConfirmar(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Alterando...' : 'Salvar Senha'}
        </button>
      </div>
    </form>
  );
}

// --- Produto Modal ---
function ProdutoModal({
  pid,
  existing,
  currentUser,
  setActiveModal,
  showToast
}: {
  pid?: string;
  existing: Product | null;
  currentUser: AppUser;
  setActiveModal: (m: ActiveModal) => void;
  showToast: (m: string) => void;
}) {
  const [pnome, setPnome] = useState(existing?.nome || '');
  const [ptipo, setPtipo] = useState<Product['tipo']>(existing?.tipo || 'branco');
  const [ppreco, setPpreco] = useState(existing ? String(existing.preco) : '');
  const [pcusto, setPcusto] = useState(existing ? String(existing.custo) : '');
  const [pminimo, setPminimo] = useState(existing ? String(existing.minimo) : '5');
  const [pEstoqueIni, setPEstoqueIni] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveProd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = pnome.trim().slice(0, 140);
    if (!cleanNome) return;

    const pVal = Math.max(0, parseFloat(ppreco.replace(',', '.')) || 0);
    const cVal = Math.max(0, parseFloat(pcusto.replace(',', '.')) || 0);
    const minVal = Math.max(0, parseFloat(pminimo.replace(',', '.')) || 0);
    const estVal = pid ? Math.max(0, existing?.estoque || 0) : Math.max(0, parseFloat(pEstoqueIni.replace(',', '.')) || 0);

    const prodId = pid || 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setSaving(true);
    try {
      if (pid) {
        await updateDoc(doc(db, 'produtos', prodId), {
          nome: cleanNome,
          tipo: ptipo,
          preco: pVal,
          custo: cVal,
          minimo: minVal,
          exemplo: false,
          updatedAt: serverTimestamp()
        });
      } else {
        const batch = writeBatch(db);
        batch.set(doc(db, 'produtos', prodId), {
          id: prodId,
          nome: cleanNome,
          tipo: ptipo,
          preco: pVal,
          custo: cVal,
          minimo: minVal,
          estoque: estVal,
          exemplo: false,
          updatedAt: serverTimestamp()
        });
        if (estVal > 0) {
          const mId = 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          batch.set(doc(db, 'movs', mId), {
            id: mId,
            ts: Date.now(),
            prod: prodId,
            nome: cleanNome,
            tipo: 'entrada',
            qtd: estVal,
            custo: cVal,
            obs: 'Estoque inicial',
            operador: currentUser.nome || currentUser.email,
            operadorUid: auth.currentUser?.uid || '',
            createdAt: serverTimestamp()
          });
        }
        await batch.commit();
      }
      setActiveModal(null);
      showToast('Produto salvo na nuvem com sucesso!');
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          pid ? OperationType.UPDATE : OperationType.CREATE,
          `produtos/${prodId}`
        );
      } catch {
        showToast('Erro ao salvar produto.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProd = () => {
    if (!pid) return;
    setActiveModal({
      type: 'ask',
      msg: `Excluir o produto "${existing?.nome}"? Ele deixará de aparecer no catálogo.`,
      label: 'Excluir produto',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'produtos', pid));
          showToast('Produto excluído.');
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.DELETE, `produtos/${pid}`);
          } catch {
            showToast('Erro ao excluir produto.');
          }
        }
      }
    });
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
          maxLength={140}
          autoFocus
          value={pnome}
          onChange={e => setPnome(e.target.value)}
          placeholder="Ex: Bandeja 30 ovos brancos"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Tipo</label>
          <select
            value={ptipo}
            onChange={e => setPtipo(e.target.value as Product['tipo'])}
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          >
            {Object.entries(TIPOS).map(([k, v]) => (
              <option key={k} value={k}>
                {v[0]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Estoque Mínimo</label>
          <input
            type="number"
            min="0"
            step="any"
            value={pminimo}
            onChange={e => setPminimo(e.target.value)}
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
            min="0"
            required
            value={ppreco}
            onChange={e => setPpreco(e.target.value)}
            placeholder="0,00"
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Custo (R$)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={pcusto}
            onChange={e => setPcusto(e.target.value)}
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
            step="any"
            value={pEstoqueIni}
            onChange={e => setPEstoqueIni(e.target.value)}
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
            className="py-2.5 px-4 bg-red-100 dark:bg-red-950/50 hover:bg-red-200 text-red-700 dark:text-red-300 font-bold rounded-xl text-sm"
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
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}

// --- Movimentacao Modal ---
function MovModal({
  product,
  tipo,
  currentUser,
  showToast,
  onClose
}: {
  product: Product;
  tipo: 'entrada' | 'perda' | 'contagem';
  currentUser: AppUser;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const [qtd, setQtd] = useState(tipo === 'contagem' ? String(product.estoque || 0) : '');
  const [custoUnit, setCustoUnit] = useState(String(product.custo || 0));
  const [obs, setObs] = useState(tipo === 'perda' ? 'Quebra' : '');
  const [saving, setSaving] = useState(false);

  const titles = {
    entrada: 'Entrada de Mercadoria',
    perda: 'Registrar Perda / Quebra',
    contagem: 'Contagem de Estoque'
  };

  const handleSaveMov = async (e: React.FormEvent) => {
    e.preventDefault();
    const qNum = parseFloat(qtd.replace(',', '.'));
    if (isNaN(qNum) || (tipo !== 'contagem' && qNum <= 0) || (tipo === 'contagem' && qNum < 0)) {
      showToast('Informe uma quantidade válida.');
      return;
    }

    const curEst = product.estoque || 0;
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
    } else {
      novoEst = qNum;
      movQtd = qNum - curEst;
    }

    const cVal =
      tipo === 'entrada'
        ? Math.max(0, parseFloat(custoUnit.replace(',', '.')) || product.custo || 0)
        : product.custo || 0;
    const mId = 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'movs', mId), {
        id: mId,
        ts: Date.now(),
        prod: product.id,
        nome: product.nome,
        tipo,
        qtd: movQtd,
        custo: cVal,
        obs: obs.trim().slice(0, 300) || (tipo === 'perda' ? 'Quebra / Avaria' : ''),
        operador: currentUser.nome || currentUser.email,
        operadorUid: auth.currentUser?.uid || '',
        createdAt: serverTimestamp()
      });

      batch.update(doc(db, 'produtos', product.id), {
        estoque: novoEst,
        ...(tipo === 'entrada' ? { custo: cVal } : {}),
        updatedAt: serverTimestamp()
      });

      await batch.commit();
      onClose();
      showToast('Estoque atualizado na nuvem!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `movs/${mId}`);
      } catch {
        showToast('Erro ao atualizar estoque.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveMov} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">{titles[tipo]}</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-sm text-neutral-500">
        Produto: <b>{product.nome}</b> · Estoque atual: <b>{qn(product.estoque)}</b>
      </p>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">
          {tipo === 'contagem'
            ? 'Quantidade contada agora'
            : tipo === 'perda'
            ? 'Quantidade perdida'
            : 'Quantidade recebida'}
        </label>
        <input
          type="number"
          step="any"
          min={tipo === 'contagem' ? '0' : '0.01'}
          required
          autoFocus
          value={qtd}
          onChange={e => setQtd(e.target.value)}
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
              min="0"
              value={custoUnit}
              onChange={e => setCustoUnit(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-neutral-500 mb-1 block">Fornecedor / Obs.</label>
            <input
              type="text"
              maxLength={300}
              value={obs}
              onChange={e => setObs(e.target.value)}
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
            value={obs}
            onChange={e => setObs(e.target.value)}
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          >
            <option value="Quebra">Quebra no transporte/manuseio</option>
            <option value="Trincado / Sujo">Trincado / Sujo</option>
            <option value="Vencido / Estragado">Vencido / Estragado</option>
            <option value="Outro">Outro</option>
          </select>
        </div>
      )}
      {tipo === 'contagem' && (
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Observação (opcional)</label>
          <input
            type="text"
            maxLength={300}
            value={obs}
            onChange={e => setObs(e.target.value)}
            placeholder="Ex: Conferência semanal"
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          />
        </div>
      )}
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : 'Confirmar'}
        </button>
      </div>
    </form>
  );
}

// --- Cliente Modal ---
function ClienteModal({
  cid,
  preName,
  existing,
  isAdmin,
  tab,
  setCliInput,
  findClientByName,
  debtOfClient,
  setActiveModal,
  showToast
}: {
  cid?: string;
  preName: string;
  existing: Customer | null;
  isAdmin: boolean;
  tab: string;
  setCliInput: (v: string) => void;
  findClientByName: (name: string) => Customer | null;
  debtOfClient: (id: string) => number;
  setActiveModal: (m: ActiveModal) => void;
  showToast: (m: string) => void;
}) {
  const [nome, setNome] = useState(existing?.nome || preName);
  const [tel, setTel] = useState(existing?.tel || '');
  const [end, setEnd] = useState(existing?.end || '');
  const [limite, setLimite] = useState(existing ? (existing.limite ? String(existing.limite) : '') : '');
  const [obs, setObs] = useState(existing?.obs || '');
  const [saving, setSaving] = useState(false);

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = nome.trim().slice(0, 120);
    if (!cleanNome) return;

    const dup = findClientByName(cleanNome);
    if (dup && dup.id !== cid) {
      showToast('Já existe um cliente cadastrado com este nome.');
      return;
    }

    const cliId = cid || 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const limNum = Math.max(0, parseFloat(limite.replace(',', '.')) || 0);

    setSaving(true);
    try {
      if (cid) {
        await updateDoc(doc(db, 'clientes', cliId), {
          nome: cleanNome,
          tel: tel.trim().slice(0, 30),
          end: end.trim().slice(0, 200),
          limite: limNum,
          obs: obs.trim().slice(0, 300),
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(doc(db, 'clientes', cliId), {
          id: cliId,
          criado: Date.now(),
          nome: cleanNome,
          tel: tel.trim().slice(0, 30),
          end: end.trim().slice(0, 200),
          limite: limNum,
          obs: obs.trim().slice(0, 300),
          updatedAt: serverTimestamp()
        });
      }

      if (!cid && tab === 'vender') {
        setCliInput(cleanNome);
      }
      setActiveModal(null);
      showToast('Cliente salvo na nuvem!');
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          cid ? OperationType.UPDATE : OperationType.CREATE,
          `clientes/${cliId}`
        );
      } catch {
        showToast('Erro ao salvar cliente.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClient = () => {
    if (!cid) return;
    if (debtOfClient(cid) > 0) {
      showToast('Este cliente possui fiado em aberto e não pode ser excluído.');
      return;
    }
    setActiveModal({
      type: 'ask',
      msg: `Excluir o cliente "${existing?.nome}"?`,
      label: 'Excluir cliente',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'clientes', cid));
          showToast('Cliente excluído.');
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.DELETE, `clientes/${cid}`);
          } catch {
            showToast('Erro ao excluir cliente.');
          }
        }
      }
    });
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
          maxLength={120}
          autoFocus
          value={nome}
          onChange={e => setNome(e.target.value)}
          placeholder="Ex: Maria Silva"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Telefone / WhatsApp</label>
          <input
            type="tel"
            maxLength={30}
            value={tel}
            onChange={e => setTel(e.target.value)}
            placeholder="(85) 99999-0000"
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-neutral-500 mb-1 block">Limite de Fiado (R$)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={limite}
            onChange={e => setLimite(e.target.value)}
            placeholder="Sem limite"
            className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
          />
        </div>
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Endereço</label>
        <input
          type="text"
          maxLength={200}
          value={end}
          onChange={e => setEnd(e.target.value)}
          placeholder="Rua, número, bairro"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Observação</label>
        <input
          type="text"
          maxLength={300}
          value={obs}
          onChange={e => setObs(e.target.value)}
          placeholder="Ex: Paga todo dia 5"
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm"
        />
      </div>
      <div className="flex gap-2 pt-2">
        {cid && isAdmin && (
          <button
            type="button"
            onClick={handleDeleteClient}
            className="py-2.5 px-4 bg-red-100 dark:bg-red-950/50 hover:bg-red-200 text-red-700 dark:text-red-300 font-bold rounded-xl text-sm"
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
          disabled={saving}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}

// --- Receber Fiado Modal ---
function ReceberFiadoModal({
  clienteKey,
  abertasVendas,
  clientes,
  getClientKey,
  showToast,
  onClose
}: {
  clienteKey: string;
  abertasVendas: Sale[];
  clientes: Record<string, Customer>;
  getClientKey: (v: Sale) => string;
  showToast: (m: string) => void;
  onClose: () => void;
}) {
  const [formaPag, setFormaPag] = useState('Dinheiro');
  const [saving, setSaving] = useState(false);

  const openVs = abertasVendas.filter(v => getClientKey(v) === clienteKey);
  const clienteObj = clientes[clienteKey];
  const nomeCli = clienteObj?.nome || openVs[0]?.cliente || 'Cliente';
  const totalDevendo = openVs.reduce((s, v) => s + (v.total || 0), 0);

  const handleConfirmReceber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (openVs.length === 0) return;

    const now = Date.now();
    setSaving(true);
    try {
      const batch = writeBatch(db);
      for (const v of openVs) {
        batch.update(doc(db, 'vendas', v.id), {
          fiadoPago: true,
          pagoEm: now,
          pagoCom: formaPag,
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
      onClose();
      showToast('Recebimento registrado na nuvem!');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, 'vendas');
      } catch {
        showToast('Erro ao registrar recebimento.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleConfirmReceber} className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold font-['Archivo']">Receber de {nomeCli}</h2>
        <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-2 max-h-40 overflow-y-auto p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl text-sm">
        {openVs.map(v => (
          <div key={v.id} className="flex justify-between items-center text-neutral-600 dark:text-neutral-400">
            <span>
              Venda #{v.num} ({dd(v.ts)})
            </span>
            <span className="font-semibold">{brl(v.total)}</span>
          </div>
        ))}
        {openVs.length === 0 && (
          <p className="text-xs text-neutral-400 text-center">Nenhuma conta em aberto.</p>
        )}
      </div>
      <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200 dark:border-neutral-800">
        <span className="font-bold text-base">Total a Receber</span>
        <span className="font-['Archivo'] font-extrabold text-2xl text-red-500">{brl(totalDevendo)}</span>
      </div>
      <div>
        <label className="text-xs font-semibold text-neutral-500 mb-1 block">Forma de Pagamento</label>
        <select
          value={formaPag}
          onChange={e => setFormaPag(e.target.value)}
          className="w-full py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm font-semibold"
        >
          {PAGS.filter(p => p !== 'Fiado').map(p => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2.5 bg-neutral-100 dark:bg-neutral-800 font-bold rounded-xl text-sm"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || openVs.length === 0}
          className="flex-1 py-2.5 bg-[#e89b24] hover:bg-[#d4891b] disabled:opacity-50 text-[#1c1810] font-bold rounded-xl text-sm shadow"
        >
          {saving ? 'Confirmando...' : 'Confirmar Recebimento'}
        </button>
      </div>
    </form>
  );
}
