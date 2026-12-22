"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AthletePage, Notice, PageTitle, Pill, SelectField } from "@/components/athlete/ui";
import { CLASS_NUMBERS, classPill, classTitle, seasonTitle, standingZone } from "@/lib/athlete-view";
import { createClient } from "@/lib/supabase/client";
import { buildAnnualRows, buildFinalsRows, buildOfficialPositions, buildSeasonRows, findChampionKeys, sortRows, sortSeasonRows, type MovementPosition, type StandingRow, type StandingsAssignment, type StandingsEvent, type StandingsMatch, type StandingsSeason } from "@/lib/standings";

type Season=StandingsSeason;
type Athlete={id:string;user_id:string;status:string};
type Profile={id:string;full_name:string|null};
type Assignment=StandingsAssignment;
type Match=StandingsMatch;
type MatchEvent=StandingsEvent;
type Row=StandingRow;

type Tab="season"|"annual"|"finals";
const tabs:{value:Tab;label:string}[]=[{value:"season",label:"Temporada"},{value:"annual",label:"Anual"},{value:"finals",label:"Finals"}];
async function loadAllMatches(db:any){
 const rows:Match[]=[];
 const pageSize=1000;
 for(let from=0;;from+=pageSize){
    const{data,error}=await db.from("matches").select("id,season_id,round_id,class_number,status,result_type,athlete_one_id,athlete_two_id,athlete_one_points,athlete_two_points,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,winner_athlete_id").order("id",{ascending:true}).range(from,from+pageSize-1);
  if(error)return{data:null,error};
  const page=(data??[])as Match[];
  rows.push(...page);
  if(page.length<pageSize)break;
 }
 return{data:rows,error:null};
}
export default function ClassificacaoPage(){
 const db=createClient();
 const[tab,setTab]=useState<Tab>("season");
 const[seasons,setSeasons]=useState<Season[]>([]),[athletes,setAthletes]=useState<Athlete[]>([]),[profiles,setProfiles]=useState<Record<string,Profile>>({}),[assignments,setAssignments]=useState<Assignment[]>([]),[matches,setMatches]=useState<Match[]>([]),[matchEvents,setMatchEvents]=useState<MatchEvent[]>([]),[movementPositions,setMovementPositions]=useState<MovementPosition[]>([]),[selectedId,setSelectedId]=useState(""),[ownUserId,setOwnUserId]=useState(""),[classFilter,setClassFilter]=useState<number|null>(null),[isDesktop,setIsDesktop]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState("");
 async function load(){setError("");const[q1,q2,q3,q4,q5,q6,q7]=await Promise.all([db.from("seasons").select("id,name,year,status,season_type").order("year",{ascending:false}).order("created_at",{ascending:false}),db.from("athletes").select("id,user_id,status"),db.from("profiles").select("id,full_name"),db.from("season_athlete_classes").select("season_id,athlete_id,class_number"),loadAllMatches(db),db.from("match_events").select("season_id,round_id,athlete_id,event_type,points").in("event_type",["bye","licensed"]),db.from("season_class_movements").select("season_id,athlete_id,from_class,final_position")]);const failure=[q1,q2,q3,q4,q5,q6,q7].find(x=>x.error);if(failure?.error){setError("Não foi possível carregar a classificação.");setLoading(false);return}const loaded=(q1.data??[])as Season[];setSeasons(loaded);setAthletes((q2.data??[])as Athlete[]);setProfiles(Object.fromEntries(((q3.data??[])as Profile[]).map(p=>[p.id,p])));setAssignments((q4.data??[])as Assignment[]);setMatches((q5.data??[])as Match[]);setMatchEvents((q6.data??[])as MatchEvent[]);setMovementPositions((q7.data??[])as MovementPosition[]);setSelectedId(c=>c&&loaded.some(s=>s.id===c)?c:loaded.find(s=>s.season_type!=="finals")?.id??"");setLoading(false)}
 useEffect(()=>{void load();const timer=setInterval(()=>void load(),15000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{let active=true;void db.auth.getUser().then(({data})=>{if(active)setOwnUserId(data.user?.id??"")});const query=window.matchMedia("(min-width: 1024px)");const sync=()=>setIsDesktop(query.matches);sync();query.addEventListener("change",sync);return()=>{active=false;query.removeEventListener("change",sync)}},[db]);
 const regularSeasons=useMemo(()=>seasons.filter(s=>s.season_type!=="finals"),[seasons]);
 const selected=regularSeasons.find(s=>s.id===selectedId);
 const names=useMemo(()=>Object.fromEntries(athletes.map(a=>[a.id,profiles[a.user_id]?.full_name??"Atleta"])),[athletes,profiles]);
 const statuses=useMemo(()=>Object.fromEntries(athletes.map(a=>[a.id,a.status])),[athletes]);
 const positionByKey=useMemo(()=>buildOfficialPositions(movementPositions),[movementPositions]);
 const seasonRows=useMemo(()=>buildSeasonRows(selectedId,assignments,matches,matchEvents,names,statuses,positionByKey),[selectedId,assignments,matches,matchEvents,names,statuses,positionByKey]);
 const championKeys=useMemo(()=>findChampionKeys(regularSeasons,assignments,matches,matchEvents,names,statuses,positionByKey),[regularSeasons,assignments,matches,matchEvents,names,statuses,positionByKey]);
 const annualRows=useMemo(()=>buildAnnualRows(regularSeasons,assignments,matches,matchEvents,names,statuses,championKeys),[assignments,matches,matchEvents,regularSeasons,names,statuses,championKeys]);
 const finalsRows=useMemo(()=>buildFinalsRows(annualRows,championKeys),[annualRows,championKeys]);
 const display=tab==="annual"?annualRows:tab==="finals"?finalsRows:seasonRows;
 const sorter=tab==="season"?sortSeasonRows:sortRows;
 const classes=CLASS_NUMBERS.filter(number=>display.some(row=>row.classNumber===number));
 const ownAthlete=athletes.find(a=>a.user_id===ownUserId);
 const ownClasses=display.filter(row=>row.athleteId===ownAthlete?.id).map(row=>row.classNumber);
 // No computador a tela abre com todas as classes; no celular, uma por vez, começando pela do atleta.
 const fallbackClass=isDesktop?0:classes.find(c=>ownClasses.includes(c))??classes[0]??0;
 const selectedClass=classFilter!==null&&(classes.includes(classFilter)||(classFilter===0&&isDesktop))?classFilter:fallbackClass;
 const visibleClasses=selectedClass===0?classes:[selectedClass];
 return <AthletePage>
  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><PageTitle>Classificação</PageTitle>
   <div role="group" aria-label="Tipo de classificação" className="grid grid-cols-3 rounded-xl bg-green-100 p-1 lg:w-96">{tabs.map(item=><button key={item.value} type="button" aria-pressed={tab===item.value} onClick={()=>setTab(item.value)} className={`min-h-11 rounded-lg text-sm font-semibold transition ${tab===item.value?"bg-white text-green-950 shadow-sm":"text-green-900 hover:bg-green-50"}`}>{item.label}</button>)}</div>
  </div>
  {loading?<Notice>Carregando classificação...</Notice>:error?<Notice tone="error">{error}</Notice>:!selected?<Notice>Nenhuma temporada regular disponível.</Notice>:<>
   {tab==="annual"&&<Notice>🏆 marca quem foi campeão de uma temporada na classe. A pontuação anual é separada por atleta e classe.</Notice>}
   {tab==="finals"&&<Notice><p><strong className="text-green-950">Classificados para o Finals.</strong> Primeiro entram os campeões das temporadas e, depois, os maiores pontuadores do ano. São até 8 atletas por classe, sem repetir o mesmo atleta em outra classe.</p></Notice>}
   <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
    {tab==="season"&&<div className="lg:order-2"><SelectField label="Temporada" value={selectedId} onChange={setSelectedId}>{regularSeasons.map(s=><option key={s.id} value={s.id}>{seasonTitle(s)}</option>)}</SelectField></div>}
    <div role="group" aria-label="Classe" className="flex flex-wrap gap-2">{isDesktop&&<Pill active={selectedClass===0} onClick={()=>setClassFilter(0)}>Todas</Pill>}{classes.map(c=><Pill key={c} active={selectedClass===c} onClick={()=>setClassFilter(c)}>{classPill(c,ownClasses.includes(c))}</Pill>)}</div>
   </div>
   {!classes.length&&<Notice>{tab==="finals"?"Ainda não há classificados para o Finals.":"Nenhum atleta nesta classificação."}</Notice>}
   <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">{visibleClasses.map(c=><ClassTable key={c} classNumber={c} rows={sorter(display.filter(row=>row.classNumber===c))} tab={tab} championKeys={championKeys} ownAthleteId={ownAthlete?.id}/>)}</div>
   {tab==="season"&&classes.length>0&&<div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700"><span className="flex items-center gap-1"><ArrowUp aria-hidden className="h-4 w-4 text-green-700"/>Zona de acesso</span><span className="flex items-center gap-1"><ArrowDown aria-hidden className="h-4 w-4 text-red-700"/>Zona de rebaixamento</span></div>}
  </>}
 </AthletePage>;
}

function ClassTable({classNumber,rows,tab,championKeys,ownAthleteId}:{classNumber:number;rows:Row[];tab:Tab;championKeys:Set<string>;ownAthleteId?:string}){
 return <section className="overflow-hidden rounded-2xl border border-green-200 bg-white shadow-sm">
  <div className="flex items-center justify-between px-4 py-3"><h2 className="text-lg font-bold text-green-950">{classTitle(classNumber)}</h2><span className="text-xs text-slate-600">{rows.length} {tab==="finals"?(rows.length===1?"classificado":"classificados"):(rows.length===1?"atleta":"atletas")}</span></div>
  <table className="w-full text-sm text-green-950"><thead className="bg-green-50 text-xs text-slate-700"><tr><th className="w-12 py-2 pl-2 text-center font-semibold">Pos.</th><th className="px-1 py-2 text-left font-semibold">Atleta</th><th className="w-14 py-2 text-center font-semibold">{tab==="season"?"Pontos":"Pontos anuais"}</th><th className="w-12 py-2 text-center font-semibold"><abbr title="Vitórias e derrotas" className="no-underline">V-D</abbr></th><th className="w-12 py-2 pr-2 text-center font-semibold">Jogos</th></tr></thead>
  <tbody>{rows.map((row,index)=>{
   const own=row.athleteId===ownAthleteId;
   const champion=tab!=="season"&&championKeys.has(row.key);
   const zone=tab==="season"?standingZone(index,rows.length,classNumber):null;
   return <tr key={row.key} className={`h-12 border-t border-green-100 ${own?"bg-green-700 text-white":""}`}>
    <td className={`pl-2 font-bold ${own?"":zone==="up"?"text-green-700":zone==="down"?"text-red-700":""}`}><span className="flex items-center justify-center gap-0.5">{zone==="up"&&<ArrowUp role="img" aria-label="Zona de acesso" className="h-3.5 w-3.5"/>}{zone==="down"&&<ArrowDown role="img" aria-label="Zona de rebaixamento" className="h-3.5 w-3.5"/>}{index+1}</span></td>
    <td className="px-1 py-1.5 font-semibold">{row.name}{own&&" (você)"}{tab==="annual"&&champion&&<span title="Campeão de temporada"> 🏆</span>}{tab==="finals"&&<span className={`mt-0.5 block text-xs font-medium ${own?"text-white":champion?"text-amber-900":"text-blue-900"}`}>{champion?"🏆 Campeão de temporada":"📊 Pontuação anual"}</span>}</td>
    <td className="text-center text-base font-bold">{row.points}</td><td className="whitespace-nowrap text-center">{row.wins}-{row.losses}</td><td className="pr-2 text-center">{row.matches}</td>
   </tr>;
  })}</tbody></table>
 </section>;
}
