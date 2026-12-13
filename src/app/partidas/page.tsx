"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navigation from "@/components/Navigation";
import { createClient } from "@/lib/supabase/client";
import { loadMatchProfiles } from "@/lib/match-profiles";

type Season={id:string;name:string;year:number;status:string;season_type:string|null;created_at?:string};
type Round={id:string;season_id:string;round_number:number;name:string;status:string};
type Match={id:string;season_id:string;round_id:string;class_number:number;athlete_one_id:string;athlete_two_id:string|null;status:string;result_type:string|null;athlete_one_sets:number|null;athlete_two_sets:number|null;athlete_one_games:number|null;athlete_two_games:number|null;athlete_one_points:number|null;athlete_two_points:number|null;winner_athlete_id:string|null;draw_order:number|null};
type Athlete={id:string;user_id:string};
type Profile={id:string;full_name:string|null};
type ProfilePhone={id:string;phone:string|null};
type Group={label:string;matches:Match[]};
type RoundGroup={round:Round;groups:Group[]};
type SeasonGroup={season:Season;rounds:RoundGroup[]};

const classLabels=["1ª Classe","2ª Classe","3ª Classe","4ª Classe","5ª Classe","6ª Classe","Feminino"];
const pendingStatuses=["scheduled","pending","awaiting_result","contested"];

function statusLabel(match:Match){
 if(pendingStatuses.includes(match.status)) return "Aguardando resultado";
 if(!match.athlete_two_id&&match.result_type==="double_walkover") return "BYE";
 if(match.result_type==="bye") return "BYE";
 if(match.result_type==="double_walkover") return "WO duplo";
 if(match.result_type==="walkover") return "Finalizada por WO";
 return "Resultado registrado";
}
function resultText(match:Match){
 if(pendingStatuses.includes(match.status)) return "O resultado ainda não foi lançado.";
 if(!match.athlete_two_id&&match.result_type==="double_walkover") return "7 pontos · sem alteração no saldo de sets ou games";
 if(match.result_type==="bye") return `${match.athlete_one_points??0} pontos · sem alteração no saldo de sets ou games`;
 if(match.result_type==="double_walkover") return "Nenhum atleta venceu esta partida.";
 if(match.result_type==="walkover") return "Partida finalizada por WO.";
 return `${match.athlete_one_sets??0} x ${match.athlete_two_sets??0} sets · ${match.athlete_one_games??0} x ${match.athlete_two_games??0} games · ${match.athlete_one_points??0} x ${match.athlete_two_points??0} pontos`;
}
function MatchCard({match,names,phones}:{match:Match;names:Record<string,string>;phones?:Record<string,string|null>}){
 const first=names[match.athlete_one_id]??"Atleta";
 const second=match.athlete_two_id?(names[match.athlete_two_id]??"Atleta"):"BYE";
 const pending=pendingStatuses.includes(match.status);
 const winner=match.winner_athlete_id;
 const firstPhone=phones?.[match.athlete_one_id];
 const secondPhone=match.athlete_two_id?phones?.[match.athlete_two_id]:null;
 return <article className={`rounded-xl border p-4 transition ${pending?"border-amber-500/30 bg-amber-500/5":"border-green-200 bg-white/50"}`}>
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-green-500"><span>Confronto {match.draw_order??"-"}</span><span className={`rounded-full border px-2.5 py-1 ${pending?"border-amber-500/40 text-amber-300":"border-emerald-500/30 text-emerald-300"}`}>{statusLabel(match)}</span></div>
  <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
   <div>
    <div className={`min-w-0 truncate text-sm font-semibold ${winner===match.athlete_one_id?"text-emerald-300":"text-green-900"}`}>{first}</div>
    {firstPhone && (
     <a
      href={`https://wa.me/${firstPhone.replace(/\D/g, '')}`}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 text-xs text-green-400 hover:text-green-300"
      title={`Contatar ${first} no WhatsApp`}
     >
      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
       <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.272-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-9.746 9.798c0 2.734.744 5.413 2.176 7.732L2.07 23.994l8.351-2.187c2.267 1.237 4.834 1.891 7.422 1.891 5.582 0 10.324-4.629 10.324-10.296 0-2.757-.704-5.367-2.04-7.646a9.847 9.847 0 00-9.258-5.159z" />
      </svg>
      {firstPhone}
     </a>
    )}
   </div>
   <span className="text-xs font-bold text-green-700">VS</span>
   <div>
    <div className={`min-w-0 truncate text-right text-sm font-semibold ${winner===match.athlete_two_id?"text-emerald-300":"text-green-900"}`}>{second}</div>
    {secondPhone && (
     <a
      href={`https://wa.me/${secondPhone.replace(/\D/g, '')}`}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 text-right text-xs text-green-400 hover:text-green-300"
      title={`Contatar ${second} no WhatsApp`}
     >
      {secondPhone}
      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
       <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.272-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-9.746 9.798c0 2.734.744 5.413 2.176 7.732L2.07 23.994l8.351-2.187c2.267 1.237 4.834 1.891 7.422 1.891 5.582 0 10.324-4.629 10.324-10.296 0-2.757-.704-5.367-2.04-7.646a9.847 9.847 0 00-9.258-5.159z" />
      </svg>
     </a>
    )}
   </div>
  </div>
  <p className="mt-3 text-xs text-green-600">{resultText(match)}</p>
 </article>;
}

export default function PartidasPage(){
 const supabase=createClient();
 const[seasons,setSeasons]=useState<Season[]>([]),[rounds,setRounds]=useState<Round[]>([]),[matches,setMatches]=useState<Match[]>([]),[names,setNames]=useState<Record<string,string>>({}),[phones,setPhones]=useState<Record<string,string|null>>({}),[seasonFilter,setSeasonFilter]=useState("all"),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let mounted=true;
  async function load(){
   setLoading(true);
   setError("");
   const[seasonQuery,roundQuery]=await Promise.all([
    supabase.from("seasons").select("id,name,year,status,season_type,created_at").order("created_at",{ascending:true}),
    supabase.from("rounds").select("id,season_id,round_number,name,status").order("round_number",{ascending:true}),
   ]);
   if(!mounted)return;
   if(seasonQuery.error||roundQuery.error){setError("Não foi possível carregar as partidas.");setLoading(false);return}
   const loadedMatches:Match[]=[];
   const pageSize=1000;
   for(let from=0;;from+=pageSize){
    const{data,error:matchError}=await supabase.from("matches")
     .select("id,season_id,round_id,class_number,athlete_one_id,athlete_two_id,status,result_type,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_points,athlete_two_points,winner_athlete_id,draw_order")
     .order("draw_order",{ascending:true})
    .order("id",{ascending:true})
     .range(from,from+pageSize-1);
    if(!mounted)return;
    if(matchError){setError("Não foi possível carregar as partidas.");setLoading(false);return}
    loadedMatches.push(...((data??[])as Match[]));
    if((data??[]).length<pageSize)break;
   }
   const ids=[...new Set(loadedMatches.flatMap(m=>[m.athlete_one_id,m.athlete_two_id].filter(Boolean)))];
   let map:Record<string,string>={};
   let phoneMap:Record<string,string|null>={};
   if(ids.length){
    const athletes=await supabase.from("athletes").select("id,user_id").in("id",ids);
    if(!mounted)return;
    if(athletes.error){console.error("Erro ao carregar atletas das partidas:",athletes.error);setError("Não foi possível carregar os nomes dos atletas.");setLoading(false);return}
    const userIds=(athletes.data??[]).map((a:Athlete)=>a.user_id);
    const {profiles,phones}=userIds.length?await loadMatchProfiles(supabase,userIds):{profiles:{data:[],error:null},phones:{data:[],error:null}};
    if(!mounted)return;
    if(profiles.error){console.error("Erro ao carregar nomes das partidas:",profiles.error);setError("Não foi possível carregar os nomes dos atletas.");setLoading(false);return}
    if(phones.error)console.error("Erro ao carregar telefones das partidas:",phones.error);
    const profileMap=Object.fromEntries(((profiles.data??[])as Profile[]).map(p=>[p.id,p.full_name??"Atleta"]));
    const phoneProfileMap=Object.fromEntries(((phones.data??[])as ProfilePhone[]).map(p=>[p.id,p.phone]));
    for(const athlete of (athletes.data??[])as Athlete[]){
     map[athlete.id]=profileMap[athlete.user_id]??"Atleta";
     phoneMap[athlete.id]=phoneProfileMap[athlete.user_id]??null;
    }
   }
   if(!mounted)return;
   setSeasons((seasonQuery.data??[])as Season[]);
   setRounds((roundQuery.data??[])as Round[]);
   setMatches(loadedMatches);
   setNames(map);
   setPhones(phoneMap);
   setLoading(false);
  }
  void load();
  return()=>{mounted=false};
 },[supabase]);
 const visibleSeasons=useMemo(()=>seasonFilter==="all"?seasons:seasons.filter(s=>s.id===seasonFilter),[seasonFilter,seasons]);
 const grouped=useMemo<SeasonGroup[]>(()=>visibleSeasons.map(season=>{const seasonRounds=rounds.filter(r=>r.season_id===season.id).map(round=>{const roundMatches=matches.filter(m=>m.round_id===round.id);const groups=classLabels.map((label,index)=>({label,matches:roundMatches.filter(m=>m.class_number===index+1)})).filter(g=>g.matches.length);return{round,groups}}).filter(g=>g.groups.length>0);return{season,rounds:seasonRounds}}).filter(g=>g.rounds.length>0),[visibleSeasons,rounds,matches]);
 const totalMatches=grouped.reduce((sum,s)=>sum+s.rounds.reduce((rTotal,r)=>rTotal+r.groups.reduce((gTotal,g)=>gTotal+g.matches.length,0),0),0);
 const openMatches=matches.filter(m=>pendingStatuses.includes(m.status)).length;
 return <><Navigation/><main className="page-container py-10"><div className="mx-auto max-w-7xl"><div className="flex flex-wrap items-end justify-between gap-4"><div><Link href="/dashboard" className="text-sm text-emerald-400">← Voltar ao dashboard</Link><h1 className="mt-4 text-3xl font-bold text-green-900">Partidas</h1><p className="mt-2 text-green-600">Consulte os confrontos por temporada, rodada e classe.</p></div><label className="text-sm text-green-700">Temporada<select value={seasonFilter} onChange={e=>setSeasonFilter(e.target.value)} className="mt-2 block min-w-56 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-900"><option value="all">Todas as temporadas</option>{seasons.map(s=><option key={s.id} value={s.id}>{s.name} {s.year}</option>)}</select></label></div><div className="mt-6 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4"><strong className="text-xl text-green-900">{totalMatches}</strong><span className="ml-2 text-sm text-green-600">partidas exibidas</span></div><div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"><strong className="text-xl text-green-900">{grouped.length}</strong><span className="ml-2 text-sm text-green-600">temporada(s)</span></div><div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4"><strong className="text-xl text-green-900">{openMatches}</strong><span className="ml-2 text-sm text-green-600">aguardando resultado</span></div></div>{loading?<section className="mt-8 rounded-2xl bg-green-50/70 p-8 text-center text-green-600">Carregando partidas...</section>:error?<section className="mt-8 rounded-2xl bg-red-500/10 p-8 text-center text-red-300">{error}</section>:!grouped.length?<section className="mt-8 rounded-2xl bg-green-50/70 p-8 text-center text-green-600">Nenhuma partida encontrada para o filtro selecionado.</section>:<div className="mt-8 space-y-5">{grouped.map(({season,rounds:seasonRounds})=><details key={season.id} open={seasonFilter!=="all"} className="group rounded-2xl border border-green-200 bg-green-50/70 shadow-xl"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5"><div><p className="text-xs uppercase tracking-widest text-emerald-400">{season.season_type==="finals"?"Finais":"Temporada regular"}</p><h2 className="mt-1 text-2xl font-bold text-green-900">{season.name} {season.year}</h2></div><div className="flex items-center gap-3"><span className={`rounded-full px-3 py-1 text-xs ${season.status==="finished"?"bg-emerald-500/15 text-emerald-300":"bg-amber-500/15 text-amber-300"}`}>{season.status==="finished"?"Encerrada":"Em andamento"}</span><span className="text-green-500 transition group-open:rotate-180">⌄</span></div></summary><div className="space-y-4 border-t border-green-200 p-4 sm:p-5">{seasonRounds.map(({round,groups})=><details key={round.id} open={seasonFilter!=="all"} className="rounded-xl border border-green-200 bg-white/40"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4"><div><h3 className="text-lg font-semibold text-green-900">{round.name||`Rodada ${round.round_number}`}</h3><p className="mt-1 text-sm text-green-600">{groups.reduce((sum,g)=>sum+g.matches.length,0)} confronto(s) · {round.status==="closed"?"Encerrada":"Em andamento"}</p></div><span className="rounded-full border border-green-300 px-3 py-1 text-xs text-green-600">Rodada {round.round_number}</span></summary><div className="space-y-5 border-t border-green-200 p-4">{groups.map(group=><section key={group.label}><div className="mb-3 flex items-center justify-between"><h4 className="font-semibold text-emerald-300">{group.label}</h4><span className="text-xs text-green-500">{group.matches.length} confronto(s)</span></div><div className="grid gap-3 lg:grid-cols-2">{group.matches.map(match=><MatchCard key={match.id} match={match} names={names} phones={phones}/>)}</div></section>)}</div></details>)}</div></details>)}</div>}</div></main></>;
}
