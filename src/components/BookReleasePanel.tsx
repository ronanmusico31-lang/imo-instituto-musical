import React, { useState, useMemo } from "react";
import { 
  BookOpen, Plus, Search, Trash2, User, CheckCircle2, 
  AlertCircle, Unlock, Info, RefreshCw 
} from "lucide-react";
import { Button } from "./ui/button";
import { doc, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore";
import { db } from "../lib/firebase";
import { toast } from "sonner";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import { isGborgesUserRecord } from "../lib/gborgesAccess";

interface Book {
  id: string;
  title: string;
  description?: string;
}

interface Track {
  name: string;
  books: Book[];
}

interface BookReleasePanelProps {
  usersList: any[];
  tracks: Track[];
  onClose?: () => void;
}

export function BookReleasePanel({ usersList, tracks, onClose }: BookReleasePanelProps) {
  // State for selecting student & book to grant access
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedBookId, setSelectedBookId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [revokingCombo, setRevokingCombo] = useState<string | null>(null);

  // State for searching active bindings
  const [searchQuery, setSearchQuery] = useState("");

  // Get all books flattened from tracks
  const allBooks = useMemo(() => {
    return tracks.reduce<Book[]>((acc, track) => {
      if (track.books) {
        return [...acc, ...track.books];
      }
      return acc;
    }, []);
  }, [tracks]);

  // Sort students alphabetically
  const sortedStudents = useMemo(() => {
    return [...usersList]
      .filter(u => u.name && u.email && u.role !== 'teacher' && u.role !== 'admin' && !isInsanosUserRecord(u) && !isGborgesUserRecord(u))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [usersList]);

  // Action: Grant a workbook to a student
  const handleGrantAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      toast.error("Por favor, selecione um aluno.");
      return;
    }
    if (!selectedBookId) {
      toast.error("Por favor, selecione a apostila.");
      return;
    }

    const student = usersList.find(u => u.id === selectedStudentId);
    const book = allBooks.find(b => b.id === selectedBookId);

    if (!student || !book) {
      toast.error("Aluno ou Apostila não encontrados.");
      return;
    }

    // Check if student already has this book
    const currentBooks = student.purchasedBooks || [];
    if (currentBooks.includes(selectedBookId)) {
      toast.error(`O aluno ${student.name} já possui acesso a esta apostila.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const studentDocRef = doc(db, "users", selectedStudentId);
      await updateDoc(studentDocRef, {
        purchasedBooks: arrayUnion(selectedBookId)
      });

      toast.success(`Apostila "${book.title}" liberada com sucesso para ${student.name}!`);
      setSelectedBookId(""); // reset book dropdown
    } catch (error: any) {
      console.error("Erro ao liberar apostila:", error);
      toast.error(`Erro ao liberar acesso: ${error?.message || "Erro desconhecido"}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Action: Revoke workbook access from a student
  const handleRevokeAccess = async (studentId: string, studentName: string, bookId: string, bookTitle: string) => {
    if (!studentId || !bookId) return;

    const comboId = `${studentId}-${bookId}`;
    if (revokingCombo !== comboId) {
      setRevokingCombo(comboId);
      toast.warning(`Atenção! Clique de novo no botão vermelho de Lixeira para confirmar a revogação do acesso do aluno "${studentName}" à apostila "${bookTitle}".`);
      return;
    }

    try {
      const studentDocRef = doc(db, "users", studentId);
      await updateDoc(studentDocRef, {
        purchasedBooks: arrayRemove(bookId)
      });
      toast.success(`Acesso à apostila "${bookTitle}" revogado de ${studentName}.`);
      setRevokingCombo(null);
    } catch (error: any) {
      console.error("Erro ao revogar acesso:", error);
      toast.error(`Erro ao revogar acesso: ${error?.message || "Erro desconhecido"}`);
    }
  };

  // Compute all individual student-book assignments (active bindings)
  const activeBindings = useMemo(() => {
    const list: Array<{
      studentId: string;
      studentName: string;
      studentEmail: string;
      bookId: string;
      bookTitle: string;
    }> = [];

    usersList.forEach(student => {
      if (isInsanosUserRecord(student) || isGborgesUserRecord(student)) return;
      const books = student.purchasedBooks || [];
      books.forEach((bookId: string) => {
        const bookObj = allBooks.find(b => b.id === bookId);
        list.push({
          studentId: student.id,
          studentName: student.name || "Aluno sem nome",
          studentEmail: student.email || "",
          bookId: bookId,
          bookTitle: bookObj ? bookObj.title : bookId
        });
      });
    });

    // Sort by student name
    return list.sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [usersList, allBooks]);

  // Filter bindings based on search query
  const filteredBindings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeBindings;

    return activeBindings.filter(binding => {
      return (
        binding.studentName.toLowerCase().includes(query) ||
        binding.studentEmail.toLowerCase().includes(query) ||
        binding.bookTitle.toLowerCase().includes(query)
      );
    });
  }, [activeBindings, searchQuery]);

  return (
    <div id="book-release-panel-root" className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 shadow-md space-y-6">
      {/* Title block */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-5">
        <div>
          <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2.5">
            <Unlock className="h-6 w-6 text-amber-500" />
            VINCULAR & LIBERAR APOSTILAS
          </h4>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Gestão rápida de acessibilidade aos métodos de estudo e livros didáticos do IMO.
          </p>
        </div>
        <div className="text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold px-3 py-1.5 rounded-full border border-amber-500/10 flex items-center gap-1.5 uppercase tracking-wide self-start md:self-auto">
          <BookOpen className="h-3.5 w-3.5" />
          {activeBindings.length} {activeBindings.length === 1 ? "Apostila Ativa" : "Apostilas Ativas"}
        </div>
      </div>

      {/* Grid of actions and bindings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left column: New allocation */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-zinc-50 dark:bg-zinc-800/40 p-5 rounded-2xl border border-zinc-100 dark:border-zinc-800/60">
            <h5 className="font-extrabold text-sm text-zinc-800 dark:text-zinc-200 uppercase tracking-tight mb-4 flex items-center gap-2">
              <Plus className="h-4 w-4 text-emerald-500" />
              Liberar Novo Acesso
            </h5>

            <form onSubmit={handleGrantAccess} className="space-y-4">
              {/* Select Student */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400 dark:text-zinc-500 block">
                  Escolha o Aluno:
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-amber-500/50 outline-none text-zinc-800 dark:text-zinc-200"
                >
                  <option value="">-- Selecione o Aluno... --</option>
                  {sortedStudents.map(student => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.email})
                    </option>
                  ))}
                </select>
              </div>

              {/* Select Book */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400 dark:text-zinc-500 block">
                  Escolha a Apostila:
                </label>
                <select
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-amber-500/50 outline-none text-zinc-800 dark:text-zinc-200"
                >
                  <option value="">-- Selecione a Apostila... --</option>
                  {allBooks.map(book => (
                    <option key={book.id} value={book.id}>
                      {book.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Direct access info tip */}
              <div className="flex gap-2 p-3 bg-blue-500/5 border border-blue-500/10 rounded-xl text-blue-600 dark:text-blue-400 text-xs">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  Isso liberará imediatamente a visualização protegida da apostila no painel do aluno.
                </p>
              </div>

              {/* Action Button */}
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black tracking-wider text-xs uppercase h-11 rounded-xl transition-all shadow-sm"
              >
                {isSubmitting ? "LIBERANDO..." : "LIBERAR ACESSO IMEDIATO"}
              </Button>
            </form>
          </div>
        </div>

        {/* Right column: Active binding lists */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h5 className="font-extrabold text-sm text-zinc-800 dark:text-zinc-200 uppercase tracking-tight flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Histórico / Acessos Vigentes
            </h5>

            {/* Quick Search inside active bindings */}
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                placeholder="Filtrar por aluno ou apostila..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 rounded-lg pl-9 pr-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500 text-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* List of active matches */}
          <div className="border border-zinc-100 dark:border-zinc-800 rounded-2xl overflow-hidden max-h-[360px] overflow-y-auto">
            {filteredBindings.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-center bg-zinc-50/50 dark:bg-zinc-900/40">
                <AlertCircle className="h-8 w-8 text-zinc-300 dark:text-zinc-700 mb-2" />
                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-semibold">
                  Nenhuma apostila vinculada encontrada.
                </p>
                <p className="text-[10px] text-zinc-400 mt-1">
                  Use o painel à esquerda para liberar o primeiro acesso.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                {filteredBindings.map((binding, index) => (
                  <div
                    key={`${binding.studentId}-${binding.bookId}-${index}`}
                    className="p-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-extrabold text-zinc-900 dark:text-zinc-100 truncate">
                          {binding.studentName}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-mono truncate">
                          ({binding.studentEmail})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                        <BookOpen className="h-3 w-3 shrink-0" />
                        <span className="truncate">{binding.bookTitle}</span>
                      </div>
                    </div>

                    {/* Revoke button */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        handleRevokeAccess(
                          binding.studentId,
                          binding.studentName,
                          binding.bookId,
                          binding.bookTitle
                        )
                      }
                      className={`h-8 w-8 p-0 shrink-0 rounded-lg transition-all ${
                        revokingCombo === `${binding.studentId}-${binding.bookId}`
                          ? "bg-red-600 hover:bg-red-700 text-white animate-pulse"
                          : "text-red-500 hover:text-red-600 hover:bg-red-500/10"
                      }`}
                      title={revokingCombo === `${binding.studentId}-${binding.bookId}` ? "Clique de novo para CONFIRMAR" : "Revogar Acesso"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
