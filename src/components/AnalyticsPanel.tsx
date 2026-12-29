import { useState, useEffect } from "react";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { motion } from "motion/react";
import { Eye, Users, Calendar, ArrowRight, RefreshCw, BarChart2, TrendingUp, Info } from "lucide-react";

export function AnalyticsPanel() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{
    totalViews: number;
    uniqueViews: number;
    viewsByDay: Record<string, number>;
    uniqueByDay: Record<string, number>;
    lastViewed?: any;
  } | null>(null);

  const [activeChartTab, setActiveChartTab] = useState<'views' | 'uniques'>('views');

  useEffect(() => {
    // Listen to real-time updates from Firestore views_counter document
    const docRef = doc(db, "analytics", "views_counter");
    
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setStats({
          totalViews: data.totalViews || 0,
          uniqueViews: data.uniqueViews || 0,
          viewsByDay: data.viewsByDay || {},
          uniqueByDay: data.uniqueByDay || {},
          lastViewed: data.lastViewed
        });
      } else {
        setStats({
          totalViews: 0,
          uniqueViews: 0,
          viewsByDay: {},
          uniqueByDay: {}
        });
      }
      setLoading(false);
    }, (error) => {
      console.error("Erro ao escutar estatísticas:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const docRef = doc(db, "analytics", "views_counter");
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        setStats({
          totalViews: data.totalViews || 0,
          uniqueViews: data.uniqueViews || 0,
          viewsByDay: data.viewsByDay || {},
          uniqueByDay: data.uniqueByDay || {},
          lastViewed: data.lastViewed
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Get current date string in local YYYY-MM-DD
  const today = new Date();
  const tzOffset = today.getTimezoneOffset() * 60000;
  const todayStr = (new Date(today.getTime() - tzOffset)).toISOString().slice(0, 10);

  // Get views today
  const viewsToday = stats?.viewsByDay?.[todayStr] || 0;
  const uniquesToday = stats?.uniqueByDay?.[todayStr] || 0;

  // Process last 14 days for the chart
  const last14Days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(today.getDate() - (13 - i));
    const localDOffset = d.getTimezoneOffset() * 60000;
    const dateStr = (new Date(d.getTime() - localDOffset)).toISOString().slice(0, 10);
    
    // Format label to Portuguese "DD/MM"
    const [year, month, day] = dateStr.split('-');
    const label = `${day}/${month}`;
    
    return {
      dateStr,
      label,
      views: stats?.viewsByDay?.[dateStr] || 0,
      uniques: stats?.uniqueByDay?.[dateStr] || 0
    };
  });

  // Calculate chart metrics
  const maxViews = Math.max(...last14Days.map(item => item.views), 1);
  const maxUniques = Math.max(...last14Days.map(item => item.uniques), 1);
  const maxVal = activeChartTab === 'views' ? maxViews : maxUniques;

  // Total views in last 14 days
  const totalViewsLast14 = last14Days.reduce((acc, curr) => acc + curr.views, 0);
  const totalUniquesLast14 = last14Days.reduce((acc, curr) => acc + curr.uniques, 0);

  if (loading && !stats) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <RefreshCw className="h-8 w-8 text-amber-500 animate-spin" />
        <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">Carregando dados de visualizações...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <BarChart2 className="h-5 w-5 text-amber-500" />
            Métricas de Visualização do App
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Acompanhe o engajamento de seus alunos e visitantes em tempo real.
          </p>
        </div>
        <button
          onClick={handleRefresh}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-xl text-xs font-bold border border-zinc-200/60 dark:border-zinc-800 transition-all cursor-pointer shadow-sm"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-amber-500' : ''}`} />
          Atualizar Dados
        </button>
      </div>

      {/* Grid Cards (KPIs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Page Views */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-amber-500/10 text-amber-500 rounded-xl">
            <Eye className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-black tracking-wider text-zinc-400">Total de Visualizações</span>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-100">{stats?.totalViews.toLocaleString('pt-BR') || 0}</div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-emerald-500" />
              <span>Acumulado de acessos</span>
            </div>
          </div>
        </div>

        {/* Unique Visitors */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-purple-500/10 text-purple-500 rounded-xl">
            <Users className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-black tracking-wider text-zinc-400">Visitantes Únicos</span>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-100">{stats?.uniqueViews.toLocaleString('pt-BR') || 0}</div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-1">
              <span className="font-bold text-purple-400">Navegadores únicos</span>
            </div>
          </div>
        </div>

        {/* Views Today */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-blue-500/10 text-blue-500 rounded-xl">
            <Calendar className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-black tracking-wider text-zinc-400">Visualizações Hoje</span>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-100">{viewsToday.toLocaleString('pt-BR')}</div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-1">
              <span>Dia corrente: {todayStr.split('-').reverse().join('/')}</span>
            </div>
          </div>
        </div>

        {/* Uniques Today */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-emerald-500/10 text-emerald-500 rounded-xl">
            <Users className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-black tracking-wider text-zinc-400">Visitantes de Hoje</span>
            <div className="text-2xl font-black text-zinc-900 dark:text-zinc-100">{uniquesToday.toLocaleString('pt-BR')}</div>
            <div className="text-[10px] text-zinc-500 flex items-center gap-1">
              <span className="font-bold text-emerald-500">Únicos hoje</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart Section */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-6 rounded-3xl shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Tendência dos Últimos 14 Dias</h4>
            <p className="text-xs text-zinc-500">
              {activeChartTab === 'views' 
                ? `Total de ${totalViewsLast14} visualizações neste período`
                : `Total de ${totalUniquesLast14} visitantes únicos neste período`
              }
            </p>
          </div>

          <div className="flex bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl border border-zinc-200/60 dark:border-zinc-805 w-fit">
            <button
              onClick={() => setActiveChartTab('views')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeChartTab === 'views'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Visualizações
            </button>
            <button
              onClick={() => setActiveChartTab('uniques')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeChartTab === 'uniques'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Visitantes Únicos
            </button>
          </div>
        </div>

        {/* Custom Visual Bar Chart */}
        <div className="h-64 flex items-end gap-1.5 sm:gap-3 pt-6 border-b border-zinc-100 dark:border-zinc-805 px-2 select-none">
          {last14Days.map((day) => {
            const value = activeChartTab === 'views' ? day.views : day.uniques;
            const percent = (value / maxVal) * 100;

            return (
              <div key={day.dateStr} className="flex-1 flex flex-col items-center h-full group relative">
                {/* Tooltip on hover */}
                <div className="absolute bottom-full mb-2 bg-zinc-950 text-white text-[10px] font-bold py-1 px-2.5 rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap shadow-xl border border-zinc-800 z-30">
                  <span className="block font-black text-amber-500">{day.label}</span>
                  <span>{value} {activeChartTab === 'views' ? 'Visualizações' : 'Visitantes'}</span>
                </div>

                {/* The Bar */}
                <div className="w-full flex items-end justify-center h-full">
                  <div 
                    style={{ height: `${Math.max(percent, 4)}%` }}
                    className={`w-full max-w-[20px] rounded-t-md transition-all duration-500 relative ${
                      activeChartTab === 'views'
                        ? 'bg-gradient-to-t from-amber-600/70 to-amber-400 group-hover:from-amber-500 group-hover:to-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.15)] group-hover:shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                        : 'bg-gradient-to-t from-purple-700/70 to-purple-500 group-hover:from-purple-600 group-hover:to-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.15)] group-hover:shadow-[0_0_15px_rgba(168,85,247,0.3)]'
                    }`}
                  >
                    {value > 0 && (
                      <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[9px] font-black text-zinc-500 group-hover:text-zinc-100 transition-colors">
                        {value}
                      </span>
                    )}
                  </div>
                </div>

                {/* Day Label */}
                <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 mt-2 truncate w-full text-center">
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Info Notice & Methodology */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* How it works */}
        <div className="md:col-span-2 bg-zinc-50 dark:bg-zinc-950/20 p-5 rounded-2xl border border-zinc-200/60 dark:border-zinc-850 flex items-start gap-3">
          <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h5 className="text-xs font-black uppercase text-zinc-700 dark:text-zinc-300">Como funciona o monitoramento?</h5>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Nosso sistema utiliza identificadores leves gerados no navegador do cliente (armazenados de forma segura em <code className="text-[10px] bg-zinc-150 dark:bg-zinc-800 px-1 rounded font-mono text-zinc-600 dark:text-zinc-400">localStorage</code>) para diferenciar os <strong>Visitantes Únicos</strong> de <strong>Visualizações Repetidas</strong>. As visualizações por sessão são reiniciadas sempre que o usuário fecha e reabre o navegador para evitar inflação artificial.
            </p>
          </div>
        </div>

        {/* Real-time stats footer block */}
        <div className="bg-gradient-to-br from-amber-500/5 to-purple-500/5 p-5 rounded-2xl border border-zinc-250 dark:border-zinc-805 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="text-[9px] uppercase font-black text-zinc-400 tracking-wider">Última Atualização</span>
            <h6 className="text-xs font-bold text-zinc-850 dark:text-zinc-200">Em tempo real com o Firestore</h6>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Sempre que qualquer pessoa entra no app, esses contadores refletem a atividade de maneira instantânea.
            </p>
          </div>
          {stats?.lastViewed && (
            <div className="text-[10px] text-zinc-400 mt-4 pt-4 border-t border-zinc-200/40 dark:border-zinc-800/40">
              Último acesso detectado em: <strong className="text-zinc-300">{stats.lastViewed.toDate ? stats.lastViewed.toDate().toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR')}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
