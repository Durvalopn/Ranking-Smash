'use client';

import { useEffect, useState } from 'react';

interface DebugData {
  user?: { id: string; email: string };
  athlete?: { id: string; user_id: string; status: string };
  season?: { id: string; name: string; year: number; status: string };
  rounds?: { total: number; currentRound: any };
  matches?: { total_all_rounds: number; current_round_count: number; current_round_matches: any[] };
  dashboard_matches?: any[];
  maps?: { allAthletes_count: number; allProfiles_count: number; namesMap_size: number; phonesMap_size: number };
  error?: string;
}

export default function DebugTestPage() {
  const [data, setData] = useState<DebugData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDebug = async () => {
      try {
        const res = await fetch('/api/debug/dashboard');
        const json = await res.json();
        
        if (!res.ok) {
          setError(json.error || 'Erro ao carregar dados');
        } else {
          setData(json);
        }
      } catch (err) {
        setError(String(err));
      } finally {
        setLoading(false);
      }
    };

    fetchDebug();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 p-8 flex items-center justify-center">
        <div className="text-white">Carregando dados de debug...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 p-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-3xl font-bold text-red-400">❌ Erro</h1>
          <p className="mt-4 text-red-300">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-950 p-8">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-3xl font-bold text-red-400">❌ Sem dados</h1>
        </div>
      </div>
    );
  }

  const hasMatch = (data.dashboard_matches?.length ?? 0) > 0;
  const firstMatch = data.dashboard_matches?.[0];
  const hasAdversary = firstMatch?.athlete_two_id;
  const hasPhone = firstMatch?.athlete_two_phone;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 to-slate-900 p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-4xl font-bold text-emerald-400 mb-8">🔧 DEBUG TEST - API Response</h1>

        {/* Status Overview */}
        <div className="mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className={`rounded-lg p-4 border ${hasMatch ? 'bg-emerald-500/10 border-emerald-500' : 'bg-red-500/10 border-red-500'}`}>
            <p className="text-sm text-slate-400">Matches na Rodada</p>
            <p className={`text-2xl font-bold ${hasMatch ? 'text-emerald-300' : 'text-red-300'}`}>{data.dashboard_matches?.length ?? 0}</p>
          </div>
          <div className={`rounded-lg p-4 border ${hasAdversary ? 'bg-emerald-500/10 border-emerald-500' : 'bg-red-500/10 border-red-500'}`}>
            <p className="text-sm text-slate-400">Adversário ID</p>
            <p className={`text-2xl font-bold ${hasAdversary ? 'text-emerald-300' : 'text-red-300'}`}>{hasAdversary ? '✅' : '❌'}</p>
          </div>
          <div className={`rounded-lg p-4 border ${hasPhone ? 'bg-emerald-500/10 border-emerald-500' : 'bg-orange-500/10 border-orange-500'}`}>
            <p className="text-sm text-slate-400">Telefone</p>
            <p className={`text-2xl font-bold ${hasPhone ? 'text-emerald-300' : 'text-orange-300'}`}>{hasPhone ? '✅' : '❌'}</p>
          </div>
          <div className="rounded-lg p-4 border bg-blue-500/10 border-blue-500">
            <p className="text-sm text-slate-400">Mapas</p>
            <p className="text-sm text-blue-300">{data.maps?.namesMap_size ?? 0} nomes</p>
          </div>
        </div>

        {/* Raw JSON */}
        <div className="mb-8 rounded-lg bg-slate-800 p-6 border border-slate-700">
          <h2 className="text-xl font-bold text-white mb-4">📊 JSON Completo da API</h2>
          <div className="bg-slate-900 p-4 rounded overflow-x-auto">
            <pre className="text-xs text-slate-300 whitespace-pre-wrap break-words">
              {JSON.stringify(data, null, 2)}
            </pre>
          </div>
        </div>

        {/* Match Details */}
        {hasMatch && (
          <div className="mb-8 rounded-lg bg-slate-800 p-6 border border-slate-700">
            <h2 className="text-xl font-bold text-white mb-4">🎮 Primeiro Match</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-slate-400 text-sm">Athlete 1 ID</p>
                <p className="text-emerald-300 font-mono text-xs">{firstMatch?.athlete_one_id}</p>
                <p className="text-emerald-300 font-semibold mt-2">{firstMatch?.athlete_one_name}</p>
                {firstMatch?.athlete_one_phone && (
                  <p className="text-slate-400 text-xs mt-1">{firstMatch.athlete_one_phone}</p>
                )}
              </div>
              <div>
                <p className="text-slate-400 text-sm">Athlete 2 ID</p>
                <p className={`font-mono text-xs ${firstMatch?.athlete_two_id ? 'text-blue-300' : 'text-orange-300'}`}>
                  {firstMatch?.athlete_two_id || 'NULL (BYE)'}
                </p>
                <p className={`font-semibold mt-2 ${firstMatch?.athlete_two_id ? 'text-blue-300' : 'text-orange-300'}`}>
                  {firstMatch?.athlete_two_name}
                </p>
                {firstMatch?.athlete_two_phone && (
                  <p className="text-slate-400 text-xs mt-1">{firstMatch.athlete_two_phone}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Diagnosis */}
        <div className="mb-8 rounded-lg bg-gradient-to-r from-cyan-900/30 to-blue-900/30 p-6 border border-cyan-500/30">
          <h2 className="text-xl font-bold text-cyan-300 mb-4">🔍 Diagnóstico</h2>
          <div className="space-y-2 text-slate-300">
            {!hasMatch && <p className="text-orange-300">⚠️ Nenhum match encontrado na rodada atual</p>}
            {hasMatch && !hasAdversary && <p className="text-orange-300">⚠️ Adversário é BYE (nenhum opponent)</p>}
            {hasAdversary && !hasPhone && <p className="text-orange-300">⚠️ Adversário existe mas sem telefone cadastrado</p>}
            {hasAdversary && hasPhone && <p className="text-emerald-300">✅ Dados completos! Nome + Telefone do adversário</p>}
            
            {data.maps && (
              <>
                <p className="mt-4 font-semibold text-slate-200">📋 Mapas de Dados:</p>
                <p className="text-slate-400">- Athletes: {data.maps.allAthletes_count}</p>
                <p className="text-slate-400">- Profiles: {data.maps.allProfiles_count}</p>
                <p className={data.maps.namesMap_size > 0 ? 'text-emerald-300' : 'text-red-300'}>- NamesMap: {data.maps.namesMap_size}</p>
                <p className={data.maps.phonesMap_size > 0 ? 'text-emerald-300' : 'text-red-300'}>- PhonesMap: {data.maps.phonesMap_size}</p>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-slate-400 text-sm">
          <p>Esta página faz um fetch para /api/debug/dashboard</p>
          <p className="mt-2">
            <a href="/dashboard" className="text-emerald-400 hover:text-emerald-300 underline">Ir para Dashboard</a>
            {' | '}
            <a href="/debug/dashboard-ui" className="text-emerald-400 hover:text-emerald-300 underline">Página UI de Debug</a>
          </p>
        </div>
      </div>
    </div>
  );
}
