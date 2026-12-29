import React, { useEffect, useState } from "react";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  Music,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";
import type {
  GborgesApprovalStatus,
  GborgesMembershipRequest,
} from "../lib/gborgesAccess";
import { INSANOS_WHATSAPP, INSANOS_WHATSAPP_WA } from "../lib/insanosAccess";

interface GborgesPendingGateProps {
  user: {
    uid: string;
    email: string;
    name?: string;
    phone?: string;
    instrument?: string;
    gborgesApprovalStatus?: GborgesApprovalStatus;
  };
  onLogout: () => void;
}

const INSTRUMENTS = [
  "Violão",
  "Guitarra",
  "Teclado / Piano",
  "Contrabaixo",
  "Bateria",
  "Canto / Técnica Vocal",
  "Musicalização Infantil",
  "Teoria Musical",
  "Outro",
];

export function GborgesPendingGate({ user, onLogout }: GborgesPendingGateProps) {
  const [requestData, setRequestData] = useState<GborgesMembershipRequest | null>(null);
  const [loadingReq, setLoadingReq] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [formState, setFormState] = useState({
    name: user.name || "",
    phone: user.phone || "",
    instrument: user.instrument || "Guitarra",
    notes: "",
  });

  useEffect(() => {
    if (!user?.uid) return;
    const reqRef = doc(db, "gborges_requests", user.uid);
    const unsub = onSnapshot(
      reqRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as GborgesMembershipRequest;
          setRequestData(d);
          setFormState((prev) => ({
            name: d.name || prev.name || user.name || "",
            phone: d.phone ?? prev.phone ?? "",
            instrument: d.instrument || prev.instrument || "Guitarra",
            notes: d.notes ?? prev.notes ?? "",
          }));
        } else {
          setRequestData(null);
        }
        setLoadingReq(false);
      },
      (err) => {
        console.warn("Erro ao carregar solicitação Gborges:", err);
        setLoadingReq(false);
      }
    );
    return () => unsub();
  }, [user?.uid]);

  const effectiveStatus: GborgesApprovalStatus =
    user.gborgesApprovalStatus || requestData?.status || "pending";
  const isRejected = effectiveStatus === "rejected";

  const handleSaveVerificationData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    const cleanName = formState.name.trim() || user.name || "Aluno Gborges";
    if (!formState.phone.trim()) {
      toast.error("Informe seu WhatsApp / Telefone para confirmação do cadastro.");
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const reqRef = doc(db, "gborges_requests", user.uid);
      const existingSnap = await getDoc(reqRef);

      if (!existingSnap.exists()) {
        await setDoc(reqRef, {
          id: user.uid,
          uid: user.uid,
          name: cleanName.slice(0, 150),
          email: (user.email || "").toLowerCase().trim().slice(0, 200),
          phone: formState.phone.trim().slice(0, 40),
          instrument: formState.instrument.slice(0, 80),
          status: "pending",
          notes: formState.notes.trim().slice(0, 500),
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } else {
        const currentStatus = existingSnap.data()?.status;
        if (currentStatus === "pending") {
          await updateDoc(reqRef, {
            name: cleanName.slice(0, 150),
            phone: formState.phone.trim().slice(0, 40),
            instrument: formState.instrument.slice(0, 80),
            notes: formState.notes.trim().slice(0, 500),
            updatedAt: nowIso,
          });
        }
      }

      await updateDoc(doc(db, "users", user.uid), {
        name: cleanName.slice(0, 150),
        phone: formState.phone.trim().slice(0, 40),
        instrument: formState.instrument.slice(0, 80),
      });

      toast.success("Dados atualizados! Aguarde a liberação do Prof. Ronan na aba Gborges.");
    } catch (err: any) {
      console.error("Erro ao atualizar dados Gborges:", err);
      toast.error("Não foi possível salvar os dados. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  };

  const whatsappText = encodeURIComponent(
    `Olá Prof. Ronan! Estou aguardando a liberação do meu acesso exclusivo aos alunos da Escola Gborges.\n\n` +
      `Nome: ${formState.name || user.name || ""}\n` +
      `E-mail: ${user.email}\n` +
      `Instrumento: ${formState.instrument}\n` +
      `WhatsApp: ${formState.phone || "não informado"}`
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-zinc-900/95 border border-emerald-500/35 shadow-[0_25px_70px_-15px_rgba(16,185,129,0.22)] overflow-hidden">
        {/* Top Emerald Header */}
        <div className="bg-gradient-to-r from-zinc-950 via-emerald-950/60 to-zinc-950 border-b border-emerald-500/25 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0 shadow-inner">
              <Music className="h-7 w-7 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest bg-emerald-500 text-zinc-950 px-2.5 py-0.5 rounded-full">
                <Lock className="h-3 w-3" />
                ESCOLA GBORGES • ACESSO EXCLUSIVO
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {isRejected ? "Acesso Bloqueado / Não Aprovado" : "Acesso Travado • Aguardando Confirmação"}
              </h1>
              <p className="text-xs text-zinc-400">{user.email}</p>
            </div>
          </div>

          <Button
            type="button"
            onClick={onLogout}
            variant="outline"
            className="border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200 hover:text-white rounded-xl h-10 px-4 text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair da Conta</span>
          </Button>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          {isRejected ? (
            <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-black uppercase text-red-300">
                  Não foi possível confirmar seu vínculo na Escola Gborges
                </p>
                <p className="text-zinc-300">
                  Seu acesso permanece bloqueado. Se você é aluno do Prof. Ronan na Escola Gborges, envie uma mensagem no WhatsApp abaixo para liberar o seu portal.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
              <Clock className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5 animate-pulse" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-black uppercase text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Liberação Exclusiva pelo Prof. Ronan
                </p>
                <p className="text-zinc-300">
                  Este portal é 100% separado da IMO e exclusivo para alunos do Prof. Ronan na Escola Gborges. Assim que ele confirmar seu cadastro, seu acesso abrirá automaticamente.
                </p>
              </div>
            </div>
          )}

          {!isRejected && (
            <form onSubmit={handleSaveVerificationData} className="space-y-3.5 text-xs bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black uppercase tracking-wider text-emerald-300 text-[11px]">
                  Seus Dados para Conferência do Prof. Ronan
                </span>
                {requestData && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="h-3 w-3" />
                    Solicitação Enviada
                  </span>
                )}
              </div>

              {loadingReq ? (
                <p className="text-zinc-400 py-3">Carregando solicitação...</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Nome Completo *</label>
                      <input
                        type="text"
                        required
                        value={formState.name}
                        onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                        placeholder="Seu nome completo"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">WhatsApp para Confirmação *</label>
                      <input
                        type="text"
                        required
                        value={formState.phone}
                        onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="(11) 99999-9999"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Instrumento</label>
                      <select
                        value={formState.instrument}
                        onChange={(e) => setFormState((p) => ({ ...p, instrument: e.target.value }))}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-semibold text-white focus:outline-none focus:border-emerald-400"
                      >
                        {INSTRUMENTS.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Observação / Turma</label>
                      <input
                        type="text"
                        value={formState.notes}
                        onChange={(e) => setFormState((p) => ({ ...p, notes: e.target.value }))}
                        placeholder="Dia/horário da sua aula"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-5 flex items-center gap-2"
                    >
                      <Save className="h-4 w-4" />
                      <span>{isSaving ? "Salvando..." : "Atualizar Dados de Confirmação"}</span>
                    </Button>

                    <a
                      href={`https://wa.me/${INSANOS_WHATSAPP_WA}?text=${whatsappText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-emerald-500/30 font-black text-xs uppercase tracking-wider px-4 h-10 rounded-xl transition-colors"
                    >
                      <Phone className="h-4 w-4" />
                      <span>Falar no WhatsApp {INSANOS_WHATSAPP}</span>
                    </a>
                  </div>
                </>
              )}
            </form>
          )}

          {isRejected && (
            <div className="flex justify-center pt-1">
              <a
                href={`https://wa.me/${INSANOS_WHATSAPP_WA}?text=${whatsappText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider px-5 py-3 rounded-xl transition-colors"
              >
                <Phone className="h-4 w-4" />
                <span>Falar com Prof. Ronan no WhatsApp {INSANOS_WHATSAPP}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
