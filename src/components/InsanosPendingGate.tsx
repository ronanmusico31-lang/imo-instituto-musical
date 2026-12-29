import React, { useEffect, useState } from "react";
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Lock,
  LogOut,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  INSANOS_FLYER_IMAGE,
  INSANOS_MEMBER_GROUPS,
  INSANOS_WHATSAPP,
  INSANOS_WHATSAPP_WA,
  type InsanosApprovalStatus,
  type InsanosMemberGroup,
  type InsanosMembershipRequest,
} from "../lib/insanosAccess";

interface InsanosPendingGateProps {
  user: {
    uid: string;
    email: string;
    name?: string;
    phone?: string;
    instrument?: string;
    modality?: string;
    isInclusive?: boolean;
    insanosGroup?: InsanosMemberGroup;
    insanosDivision?: string;
    insanosTitularName?: string;
    insanosApprovalStatus?: InsanosApprovalStatus;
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
  "Violino / Cordas",
  "Sopro / Metais",
  "Outro",
];

export function InsanosPendingGate({ user, onLogout }: InsanosPendingGateProps) {
  const [requestData, setRequestData] = useState<InsanosMembershipRequest | null>(null);
  const [loadingReq, setLoadingReq] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [formState, setFormState] = useState({
    name: user.name || "",
    phone: user.phone || "",
    memberGroup: (user.insanosGroup || "Insanos MC") as InsanosMemberGroup,
    titularName: user.insanosTitularName || "",
    division: user.insanosDivision || "",
    instrument: user.instrument || "Guitarra",
    modality: (user.modality === "Presencial" ? "Presencial" : "Online") as "Online" | "Presencial",
    isInclusive: Boolean(user.isInclusive),
    notes: "",
  });

  useEffect(() => {
    if (!user?.uid) return;
    const reqRef = doc(db, "insanos_requests", user.uid);
    const unsub = onSnapshot(
      reqRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as InsanosMembershipRequest;
          setRequestData(d);
          setFormState((prev) => ({
            name: d.name || prev.name || user.name || "",
            phone: d.phone ?? prev.phone ?? "",
            memberGroup: (d.memberGroup || prev.memberGroup || "Insanos MC") as InsanosMemberGroup,
            titularName: d.titularName ?? prev.titularName ?? "",
            division: d.division ?? prev.division ?? "",
            instrument: d.instrument || prev.instrument || "Guitarra",
            modality: d.modality === "Presencial" ? "Presencial" : "Online",
            isInclusive: typeof d.isInclusive === "boolean" ? d.isInclusive : prev.isInclusive,
            notes: d.notes ?? prev.notes ?? "",
          }));
        } else {
          setRequestData(null);
        }
        setLoadingReq(false);
      },
      (err) => {
        console.warn("Erro ao carregar solicitação Insanos:", err);
        setLoadingReq(false);
      }
    );
    return () => unsub();
  }, [user?.uid]);

  const effectiveStatus: InsanosApprovalStatus =
    user.insanosApprovalStatus || requestData?.status || "pending";
  const isRejected = effectiveStatus === "rejected";

  const handleSaveVerificationData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    const cleanName = formState.name.trim() || user.name || "Membro MC";
    if (!formState.phone.trim()) {
      toast.error("Informe seu WhatsApp / Telefone para confirmação do vínculo.");
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const reqRef = doc(db, "insanos_requests", user.uid);
      const existingSnap = await getDoc(reqRef);

      if (!existingSnap.exists()) {
        await setDoc(reqRef, {
          id: user.uid,
          uid: user.uid,
          name: cleanName.slice(0, 150),
          email: (user.email || "").toLowerCase().trim().slice(0, 200),
          phone: formState.phone.trim().slice(0, 40),
          memberGroup: formState.memberGroup,
          titularName: formState.titularName.trim().slice(0, 120),
          division: formState.division.trim().slice(0, 80),
          instrument: formState.instrument.slice(0, 80),
          modality: formState.modality,
          isInclusive: Boolean(formState.isInclusive),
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
            memberGroup: formState.memberGroup,
            titularName: formState.titularName.trim().slice(0, 120),
            division: formState.division.trim().slice(0, 80),
            instrument: formState.instrument.slice(0, 80),
            modality: formState.modality,
            isInclusive: Boolean(formState.isInclusive),
            notes: formState.notes.trim().slice(0, 500),
            updatedAt: nowIso,
          });
        }
      }

      await updateDoc(doc(db, "users", user.uid), {
        name: cleanName.slice(0, 150),
        phone: formState.phone.trim().slice(0, 40),
        insanosGroup: formState.memberGroup,
        insanosDivision: formState.division.trim().slice(0, 80),
        insanosTitularName: formState.titularName.trim().slice(0, 120),
        instrument: formState.instrument.slice(0, 80),
        modality: formState.modality,
        isInclusive: Boolean(formState.isInclusive),
      });

      toast.success("Dados atualizados! Aguarde a confirmação do Prof. Ronan para liberar seu acesso.");
    } catch (err: any) {
      console.error("Erro ao atualizar dados Insanos:", err);
      toast.error("Não foi possível salvar os dados. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  };

  const whatsappText = encodeURIComponent(
    `Olá Prof. Ronan! Acabei de me cadastrar no app da IMO pela aba Insanos / Lokas MC para confirmar meu vínculo e liberar o acesso com 30% de desconto.\n\n` +
      `Nome: ${formState.name || user.name || ""}\n` +
      `E-mail: ${user.email}\n` +
      `Vínculo: ${formState.memberGroup}\n` +
      (formState.division ? `Divisão: ${formState.division}\n` : "") +
      (formState.titularName ? `Titular MC: ${formState.titularName}\n` : "") +
      `WhatsApp: ${formState.phone || "não informado"}`
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-zinc-900/95 border border-zinc-400/35 shadow-[0_25px_70px_-15px_rgba(244,244,245,0.14)] overflow-hidden">
        {/* Top White/Silver Header */}
        <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 border-b border-zinc-400/25 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-16 w-14 rounded-2xl overflow-hidden border-2 border-zinc-300/60 shrink-0 shadow-lg bg-zinc-950">
              <img
                src={INSANOS_FLYER_IMAGE}
                alt="Convênio IMO x Insanos MC e Lokas MC"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest bg-zinc-100 text-zinc-950 px-2.5 py-0.5 rounded-full">
                <Lock className="h-3 w-3" />
                CONVÊNIO INSANOS MC & LOKAS MC • 30% OFF
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {isRejected ? "Acesso Bloqueado / Não Aprovado" : "Acesso Travado • Aguardando Verificação"}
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
          {/* Status Banner */}
          {isRejected ? (
            <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-black uppercase text-red-300">
                  Não foi possível confirmar o vínculo Insanos MC / Lokas MC
                </p>
                <p className="text-zinc-300">
                  Seu acesso ao aplicativo está bloqueado no momento. Caso seja membro, cônjuge ou filho(a), entre em contato pelo WhatsApp abaixo com o Prof. Ronan para validar sua carteirinha/colete e liberar o aplicativo.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-400/35 bg-zinc-200/10 p-4 flex items-start gap-3">
              <Clock className="h-5 w-5 text-zinc-100 shrink-0 mt-0.5 animate-pulse" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-black uppercase text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-zinc-200" />
                  Confirmação Obrigatória de Membro para Desbloqueio
                </p>
                <p className="text-zinc-300">
                  Para garantir o <strong className="text-white">desconto exclusivo de 30%</strong> apenas para membros reais do{" "}
                  <strong>Insanos MC, Lokas MC, cônjuges e filhos</strong>, todo o aplicativo permanece travado até que o{" "}
                  <strong>Prof. Ronan</strong> confirme seu vínculo e faça a liberação. Assim que aprovado, o app abrirá automaticamente!
                </p>
              </div>
            </div>
          )}

          {/* Confirmation Form (lets Google or email users complete/update MC details) */}
          {!isRejected && (
            <form onSubmit={handleSaveVerificationData} className="space-y-3.5 text-xs bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black uppercase tracking-wider text-zinc-200 text-[11px]">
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
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-zinc-300"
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
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-zinc-300"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Vínculo no Moto Clube *</label>
                      <select
                        value={formState.memberGroup}
                        onChange={(e) =>
                          setFormState((p) => ({
                            ...p,
                            memberGroup: e.target.value as InsanosMemberGroup,
                          }))
                        }
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-zinc-300"
                      >
                        {INSANOS_MEMBER_GROUPS.map((grp) => (
                          <option key={grp} value={grp}>
                            {grp}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Divisão / Regional</label>
                      <input
                        type="text"
                        value={formState.division}
                        onChange={(e) => setFormState((p) => ({ ...p, division: e.target.value }))}
                        placeholder="Ex: Zona Sul, ABC, Regional SP..."
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm text-white focus:outline-none focus:border-zinc-300"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Nome do Titular MC (se Cônjuge / Filho)</label>
                      <input
                        type="text"
                        value={formState.titularName}
                        onChange={(e) => setFormState((p) => ({ ...p, titularName: e.target.value }))}
                        placeholder="Nome/Apelido do membro titular"
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm text-white focus:outline-none focus:border-zinc-300"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Instrumento de Interesse</label>
                      <select
                        value={formState.instrument}
                        onChange={(e) => setFormState((p) => ({ ...p, instrument: e.target.value }))}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-semibold text-white focus:outline-none focus:border-zinc-300"
                      >
                        {INSTRUMENTS.map((inst) => (
                          <option key={inst} value={inst}>
                            {inst}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFormState((p) => ({ ...p, modality: "Online" }))}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer transition-all ${
                        formState.modality === "Online"
                          ? "bg-zinc-100 text-zinc-950 border-white"
                          : "bg-zinc-900 text-zinc-400 border-zinc-800"
                      }`}
                    >
                      Aulas Online
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormState((p) => ({ ...p, modality: "Presencial" }))}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer transition-all ${
                        formState.modality === "Presencial"
                          ? "bg-zinc-100 text-zinc-950 border-white"
                          : "bg-zinc-900 text-zinc-400 border-zinc-800"
                      }`}
                    >
                      Aulas Presenciais
                    </button>
                    <label
                      className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer transition-all ${
                        formState.isInclusive
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/50"
                          : "bg-zinc-900 text-zinc-400 border-zinc-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={formState.isInclusive}
                        onChange={(e) =>
                          setFormState((p) => ({ ...p, isInclusive: e.target.checked }))
                        }
                        className="h-4 w-4 accent-amber-400"
                      />
                      <HeartHandshake className="h-3.5 w-3.5" />
                      <span>Inclusiva</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-5 flex items-center gap-2"
                    >
                      <Save className="h-4 w-4" />
                      <span>{isSaving ? "Salvando..." : "Atualizar Dados de Confirmação"}</span>
                    </Button>

                    <a
                      href={`https://wa.me/${INSANOS_WHATSAPP_WA}?text=${whatsappText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider px-4 h-10 rounded-xl transition-colors"
                    >
                      <Phone className="h-4 w-4" />
                      <span>Confirmar no WhatsApp {INSANOS_WHATSAPP}</span>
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
