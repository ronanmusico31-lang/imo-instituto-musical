import React, { useEffect, useState } from "react";
import {
  BookmarkPlus,
  ExternalLink,
  History,
  Music,
  NotebookPen,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";

export interface SavedCifraItem {
  id: string;
  title: string;
  keyNote: string;
  url: string;
  createdAt: number;
}

interface CifraClubPanelProps {
  userUid?: string;
  onOpenPracticeTools?: () => void;
  onOpenStudioBooks?: () => void;
}

const CIFRA_CLUB_BASE_URL = "https://www.cifraclub.com.br/";

const QUICK_CATEGORY_LINKS = [
  {
    label: "Mais Acessadas",
    subtitle: "Ranking atualizado no Cifra Club",
    href: "https://www.cifraclub.com.br/mais-acessadas/",
  },
  {
    label: "Gospel & Louvor",
    subtitle: "Repertório para violão, guitarra e teclado",
    href: "https://www.cifraclub.com.br/?q=gospel",
  },
  {
    label: "Sertanejo",
    subtitle: "Clássicos, modões e sertanejo atual",
    href: "https://www.cifraclub.com.br/?q=sertanejo",
  },
  {
    label: "MPB & Bossa Nova",
    subtitle: "Acordes, batidas e harmonia brasileira",
    href: "https://www.cifraclub.com.br/?q=mpb",
  },
  {
    label: "Rock Nacional & Int.",
    subtitle: "Riffs, tablaturas e progressões",
    href: "https://www.cifraclub.com.br/?q=rock",
  },
  {
    label: "Pop & Acoustic",
    subtitle: "Sucessos populares e arranjos fáceis",
    href: "https://www.cifraclub.com.br/?q=pop",
  },
] as const;

const SUGGESTED_SONGS = [
  "Evidências Chitãozinho e Xororó",
  "Tempo Perdido Legião Urbana",
  "Bondade de Deus Isaías Saad",
  "Velha Infância Tribalistas",
  "Anunciação Alceu Valença",
  "Aquarela Toquinho",
];

function buildCifraClubSearchUrl(queryText: string): string {
  const cleaned = queryText.trim();
  if (!cleaned) return CIFRA_CLUB_BASE_URL;
  return `${CIFRA_CLUB_BASE_URL}?q=${encodeURIComponent(cleaned)}`;
}

function normalizeSafeHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  const candidate =
    /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^(www\.)?cifraclub\.com\.br/i.test(trimmed)
        ? `https://${trimmed}`
        : "";

  if (!candidate) return "";

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function CifraClubPanel({
  userUid,
  onOpenPracticeTools,
  onOpenStudioBooks,
}: CifraClubPanelProps) {
  const storageSuffix = userUid || "guest";
  const recentStorageKey = `imo_cifraclub_recent_${storageSuffix}`;
  const savedStorageKey = `imo_cifraclub_saved_${storageSuffix}`;

  const [searchTerm, setSearchTerm] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(recentStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string").slice(0, 8)
        : [];
    } catch {
      return [];
    }
  });

  const [savedCifras, setSavedCifras] = useState<SavedCifraItem[]>(() => {
    try {
      const raw = localStorage.getItem(savedStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter(
            (item): item is SavedCifraItem =>
              Boolean(item && typeof item.id === "string" && typeof item.title === "string")
          )
        : [];
    } catch {
      return [];
    }
  });

  const [newSongTitle, setNewSongTitle] = useState("");
  const [newSongKey, setNewSongKey] = useState("");
  const [newSongUrl, setNewSongUrl] = useState("");

  useEffect(() => {
    try {
      const rawRecent = localStorage.getItem(recentStorageKey);
      const parsedRecent = rawRecent ? JSON.parse(rawRecent) : [];
      setRecentSearches(
        Array.isArray(parsedRecent)
          ? parsedRecent.filter((item): item is string => typeof item === "string").slice(0, 8)
          : []
      );

      const rawSaved = localStorage.getItem(savedStorageKey);
      const parsedSaved = rawSaved ? JSON.parse(rawSaved) : [];
      setSavedCifras(
        Array.isArray(parsedSaved)
          ? parsedSaved.filter(
              (item): item is SavedCifraItem =>
                Boolean(item && typeof item.id === "string" && typeof item.title === "string")
            )
          : []
      );
    } catch {
      // Ignore storage read errors
    }
  }, [recentStorageKey, savedStorageKey]);

  const persistRecentSearches = (next: string[]) => {
    setRecentSearches(next);
    try {
      localStorage.setItem(recentStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const persistSavedCifras = (next: SavedCifraItem[]) => {
    setSavedCifras(next);
    try {
      localStorage.setItem(savedStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const recordSearchTerm = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    const deduped = [
      cleaned,
      ...recentSearches.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
    ].slice(0, 8);
    persistRecentSearches(deduped);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const cleaned = searchTerm.trim();
    if (!cleaned) {
      e.preventDefault();
      toast.info("Digite o nome da música ou artista para procurar no Cifra Club.");
      return;
    }
    recordSearchTerm(cleaned);
  };

  const handleRemoveRecent = (termToRemove: string) => {
    persistRecentSearches(recentSearches.filter((item) => item !== termToRemove));
  };

  const handleSaveSong = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedTitle = newSongTitle.trim();
    if (!cleanedTitle) {
      toast.error("Informe o nome da música ou artista para salvar no seu repertório.");
      return;
    }

    const rawUrl = newSongUrl.trim();
    let safeUrl = "";
    if (rawUrl) {
      safeUrl = normalizeSafeHttpUrl(rawUrl);
      if (!safeUrl) {
        toast.error("Informe um link válido do Cifra Club (ex: https://www.cifraclub.com.br/...) ou deixe em branco.");
        return;
      }
    }

    const item: SavedCifraItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanedTitle,
      keyNote: newSongKey.trim(),
      url: safeUrl,
      createdAt: Date.now(),
    };

    persistSavedCifras([item, ...savedCifras]);
    setNewSongTitle("");
    setNewSongKey("");
    setNewSongUrl("");
    toast.success("Música adicionada ao seu repertório de cifras.");
  };

  const handleRemoveSaved = (id: string) => {
    persistSavedCifras(savedCifras.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-8 text-left">
      {/* Main Cifra Club Search Hero */}
      <section className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 md:p-8 shadow-xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-orange-400">
              <span>Pesquisa de Cifras e Tablaturas</span>
              <span aria-hidden="true">·</span>
              <span>Cifra Club Oficial</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-white tracking-tight text-balance">
              Busque suas cifras direto no Cifra Club
            </h3>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Pesquise músicas, artistas, tablaturas e letras cifradas para treinar no violão, guitarra, teclado, baixo ou ukulele. Os resultados abrem em uma nova guia mantendo sua Sala de Aula IMO aberta ao lado.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={CIFRA_CLUB_BASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-black text-xs uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <span>Abrir Cifra Club</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>

        {/* Native GET Form submits directly to Cifra Club search */}
        <form
          action={CIFRA_CLUB_BASE_URL}
          method="get"
          target="_blank"
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              name="q"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Digite o nome da música ou artista (ex: Evidências, Legião Urbana, Djavan)..."
              aria-label="Buscar música ou artista no Cifra Club"
              className="w-full pl-11 pr-10 py-3.5 rounded-2xl bg-zinc-950 border border-zinc-700 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/70 focus:border-orange-500 transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Limpar pesquisa"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            className="bg-white hover:bg-zinc-200 text-zinc-950 font-black px-7 py-3.5 h-auto rounded-2xl text-xs uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-2"
          >
            <Search className="h-4 w-4" />
            <span>Procurar Cifra</span>
          </Button>
        </form>

        {/* Suggested & Recent Searches */}
        <div className="space-y-4 pt-2 border-t border-zinc-800/80">
          {recentSearches.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-orange-400" />
                  Suas buscas recentes
                </span>
                <button
                  type="button"
                  onClick={() => persistRecentSearches([])}
                  className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                >
                  Limpar histórico
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-xl bg-zinc-950 border border-zinc-800 hover:border-orange-500/60 transition-colors"
                  >
                    <a
                      href={buildCifraClubSearchUrl(term)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordSearchTerm(term)}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-orange-400 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>{term}</span>
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRemoveRecent(term)}
                      aria-label={`Remover ${term}`}
                      className="pr-2 pl-1 py-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Sugestões rápidas para testar agora
            </span>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_SONGS.map((song) => (
                <a
                  key={song}
                  href={buildCifraClubSearchUrl(song)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => recordSearchTerm(song)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800/70 hover:bg-zinc-800 border border-zinc-700/70 hover:border-orange-500/60 text-xs font-medium text-zinc-200 hover:text-orange-300 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{song}</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Split: Quick Categories + Personal Saved Repertoire */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Explore Categories */}
        <section className="lg:col-span-5 rounded-3xl bg-zinc-900 border border-zinc-800 p-6 space-y-5">
          <div className="space-y-1">
            <h4 className="text-lg font-black text-white tracking-tight">
              Atalhos por Estilo no Cifra Club
            </h4>
            <p className="text-xs text-zinc-400">
              Abra diretamente as listas mais procuradas por gênero musical.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {QUICK_CATEGORY_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-950/80 hover:bg-zinc-950 border border-zinc-800 hover:border-orange-500/60 transition-all group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-100 group-hover:text-orange-400 transition-colors truncate">
                    {item.label}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">{item.subtitle}</p>
                </div>
                <ExternalLink className="h-4 w-4 text-zinc-500 group-hover:text-orange-400 shrink-0 transition-colors" />
              </a>
            ))}
          </div>
        </section>

        {/* Personal Saved Repertoire */}
        <section className="lg:col-span-7 rounded-3xl bg-zinc-900 border border-zinc-800 p-6 space-y-5">
          <div className="space-y-1">
            <h4 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
              <BookmarkPlus className="h-5 w-5 text-orange-400" />
              <span>Meu Repertório de Cifras</span>
            </h4>
            <p className="text-xs text-zinc-400">
              Salve as músicas que você está estudando com tom, capotraste ou link direto do Cifra Club.
            </p>
          </div>

          <form onSubmit={handleSaveSong} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={newSongTitle}
              onChange={(e) => setNewSongTitle(e.target.value)}
              placeholder="Música e artista (ex: Asa Branca - Luiz Gonzaga)"
              className="sm:col-span-7 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/60"
            />
            <input
              type="text"
              value={newSongKey}
              onChange={(e) => setNewSongKey(e.target.value)}
              placeholder="Tom / Obs (ex: Tom G · Capo 2)"
              className="sm:col-span-5 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/60"
            />
            <input
              type="url"
              value={newSongUrl}
              onChange={(e) => setNewSongUrl(e.target.value)}
              placeholder="Link opcional da cifra (https://www.cifraclub.com.br/...)"
              className="sm:col-span-8 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/60"
            />
            <Button
              type="submit"
              className="sm:col-span-4 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-black py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer"
            >
              Salvar Música
            </Button>
          </form>

          {savedCifras.length === 0 ? (
            <div className="rounded-2xl bg-zinc-950/70 border border-dashed border-zinc-800 p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-300">
                Nenhuma música salva no repertório ainda.
              </p>
              <p className="text-xs text-zinc-500">
                Adicione acima as cifras que você está treinando na semana para abrir com um clique antes da aula.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {savedCifras.map((item) => {
                const targetHref = item.url || buildCifraClubSearchUrl(item.title);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        {item.keyNote ? (
                          <span>{item.keyNote}</span>
                        ) : (
                          <span>Busca automática no Cifra Club</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={targetHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-orange-500 text-zinc-100 hover:text-zinc-950 font-bold text-xs transition-colors whitespace-nowrap"
                      >
                        <span>Abrir Cifra</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleRemoveSaved(item.id)}
                        aria-label={`Excluir ${item.title}`}
                        className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-zinc-900 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Classroom Integration Footer */}
      {(onOpenPracticeTools || onOpenStudioBooks) && (
        <section className="rounded-3xl bg-zinc-900/70 border border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-white">
              Pratique com a cifra aberta e as ferramentas do IMO
            </p>
            <p className="text-xs text-zinc-400">
              Alterne rapidamente para o afinador, metrônomo ou suas apostilas enquanto toca.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenPracticeTools && (
              <Button
                type="button"
                onClick={onOpenPracticeTools}
                className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer inline-flex items-center gap-2"
              >
                <Music className="h-4 w-4" />
                <span>Metrônomo e Afinador</span>
              </Button>
            )}
            {onOpenStudioBooks && (
              <Button
                type="button"
                onClick={onOpenStudioBooks}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer inline-flex items-center gap-2 border border-zinc-700"
              >
                <NotebookPen className="h-4 w-4" />
                <span>Apostilas e Caderno</span>
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
