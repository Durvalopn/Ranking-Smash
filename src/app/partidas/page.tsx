"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Trophy } from "lucide-react";
import { AthletePage, Badge, Notice, PageTitle, Pill, SelectField, WhatsAppIcon } from "@/components/athlete/ui";
import { createClient } from "@/lib/supabase/client";
import { CLASS_NUMBERS, classPill, classTitle, deadlineLabel, seasonTitle } from "@/lib/athlete-view";
import { loadMatchProfiles } from "@/lib/match-profiles";
import { isBye, isPending } from "@/lib/match-result";
import { whatsappUrl } from "@/lib/whatsapp";

type Season={id:string;name:string;year:number;status:string;season_type:string|null;created_at?:string};
type Round={id:string;season_id:string;round_number:number;name:string;status:string;closes_at:string|null};
type Match={id:string;season_id:string;round_id:string;class_number:number;athlete_one_id:string;athlete_two_id:string|null;status:string;result_type:string|null;athlete_one_sets:number|null;athlete_two_sets:number|null;athlete_one_games:number|null;athlete_two_games:number|null;athlete_one_tiebreak:number|null;athlete_two_tiebreak:number|null;athlete_one_points:number|null;athlete_two_points:number|null;winner_athlete_id:string|null;draw_order:number|null};
type Athlete={id:string;user_id:string};
type Profile={id:string;full_name:string|null};
type ProfilePhone={id:string;phone:string|null};

const endedStatuses=["closed","finished","completed","cancelled"];

function roundPill(round:Round){
 const name=!round.name||/^rodada\s*\d+$/i.test(round.name.trim())?String(round.round_number):round.name;
 return round.status==="open"?`${name} · aberta`:name;
}
function matchBadge(match:Match){
 if(isBye(match)) return <Badge tone="info">BYE</Badge>;
 if(match.status==="contested") return <Badge tone="warning">Resultado contestado</Badge>;
 if(isPending(match)) return <Badge tone="warning">Aguardando resultado</Badge>;
 if(match.result_type==="double_walkover") return <Badge tone="success">WO duplo</Badge>;
 if(match.result_type==="walkover") return <Badge tone="success">Encerrado por WO</Badge>;
 return <Badge tone="success">Encerrado</Badge>;
}
function MatchCard({match,names,phones,ownId}:{match:Match;names:Record<string,string>;phones:Record<string,string|null>;ownId:string|null}){
 const own=ownId!==null&&(match.athlete_one_id===ownId||match.athlete_two_id===ownId);
 const pending=isPending(match);
 const bye=isBye(match);
 const showScore=!pending&&!bye&&match.result_type!=="walkover"&&match.result_type!=="double_walkover";
 const sides=[
  {id:match.athlete_one_id,games:match.athlete_one_games,tiebreak:match.athlete_one_tiebreak},
  ...(match.athlete_two_id?[{id:match.athlete_two_id,games:match.athlete_two_games,tiebreak:match.athlete_two_tiebreak}]:[]),
 ].sort((a,b)=>Number(b.id===ownId)-Number(a.id===ownId));
 return <article className={`rounded-2xl p-4 ${own?"border-2 border-green-700 bg-green-50":"border border-green-200 bg-white"}`}>
  <div className="mb-3 flex items-center justify-between gap-2"><span className={`text-xs font-semibold ${own?"text-green-800":"text-slate-600"}`}>{own?"Seu jogo":`Confronto ${match.draw_order??"-"}`}</span>{matchBadge(match)}</div>
  <div className="space-y-1">{sides.map(side=>{
   const isOwn=side.id===ownId;
   const name=isOwn?"Você":names[side.id]??"Atleta";
   const won=!bye&&!pending&&match.winner_athlete_id===side.id;
   const whatsapp=pending&&!isOwn?whatsappUrl(phones[side.id]):null;
   return <div key={side.id} className="flex min-h-11 items-center gap-2">
    <span className={`min-w-0 flex-1 truncate text-[15px] text-green-950 ${won||own?"font-bold":"font-medium"}`}>{name}</span>
    {won&&<><Trophy aria-hidden className="h-4 w-4 shrink-0 text-green-700"/><span className="sr-only">Venceu</span></>}
    {showScore&&<span className={`w-7 text-right text-lg font-bold ${won?"text-green-950":"text-slate-600"}`}>{side.games??0}</span>}
    {whatsapp&&<a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Chamar ${name} no WhatsApp`} title={`Chamar ${name} no WhatsApp`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-green-100 text-green-800 hover:bg-green-200"><WhatsAppIcon/></a>}
   </div>;
  })}</div>
  {showScore&&sides.every(side=>side.tiebreak!=null)&&<p className="text-right text-sm text-slate-600">Tiebreak: {sides.map(side=>side.tiebreak).join(" × ")}</p>}
  {bye&&<p className="text-sm text-slate-600">Folga nesta rodada.</p>}
 </article>;
}

export default function PartidasPage(){
 const supabase=createClient();
 const[seasons,setSeasons]=useState<Season[]>([]),[rounds,setRounds]=useState<Round[]>([]),[matches,setMatches]=useState<Match[]>([]),[names,setNames]=useState<Record<string,string>>({}),[phones,setPhones]=useState<Record<string,string|null>>({}),[seasonFilter,setSeasonFilter]=useState(""),[roundFilter,setRoundFilter]=useState(""),[classFilter,setClassFilter]=useState(0),[own,setOwn]=useState<{id:string;current_class:number|null}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let mounted=true;
  async function load(){
   setLoading(true);
   setError("");
   const{data:{user}}=await supabase.auth.getUser();
   const[seasonQuery,roundQuery,ownQuery]=await Promise.all([
    supabase.from("seasons").select("id,name,year,status,season_type,created_at").order("created_at",{ascending:true}),
    supabase.from("rounds").select("id,season_id,round_number,name,status,closes_at").order("round_number",{ascending:true}),
    user?supabase.from("athletes").select("id,current_class").eq("user_id",user.id).maybeSingle():null,
   ]);
   if(!mounted)return;
   if(seasonQuery.error||roundQuery.error){setError("Não foi possível carregar as partidas.");setLoading(false);return}
   const loadedMatches:Match[]=[];
   const pageSize=1000;
   for(let from=0;;from+=pageSize){
    const{data,error:matchError}=await supabase.from("matches")
     .select("id,season_id,round_id,class_number,athlete_one_id,athlete_two_id,status,result_type,athlete_one_sets,athlete_two_sets,athlete_one_games,athlete_two_games,athlete_one_tiebreak,athlete_two_tiebreak,athlete_one_points,athlete_two_points,winner_athlete_id,draw_order")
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
   setOwn((ownQuery?.data??null)as {id:string;current_class:number|null}|null);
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
 const season=useMemo(()=>{
  const chosen=seasons.find(s=>s.id===seasonFilter);
  if(chosen)return chosen;
  const newestFirst=[...seasons].reverse();
  const withMatches=newestFirst.filter(s=>matches.some(m=>m.season_id===s.id));
  return withMatches.find(s=>!endedStatuses.includes(s.status))??withMatches[0]??newestFirst[0];
 },[seasons,matches,seasonFilter]);
 const seasonRounds=useMemo(()=>rounds.filter(r=>r.season_id===season?.id&&matches.some(m=>m.round_id===r.id)),[rounds,matches,season]);
 const round=seasonRounds.find(r=>r.id===roundFilter)??seasonRounds.find(r=>!endedStatuses.includes(r.status))??seasonRounds[seasonRounds.length-1];
 const roundMatches=useMemo(()=>matches.filter(m=>m.round_id===round?.id),[matches,round]);
 const classes=CLASS_NUMBERS.filter(number=>roundMatches.some(m=>m.class_number===number));
 const isOwnMatch=(m:Match)=>own!==null&&(m.athlete_one_id===own.id||m.athlete_two_id===own.id);
 const ownClass=roundMatches.find(isOwnMatch)?.class_number??own?.current_class??null;
 const selectedClass=classes.find(c=>c===classFilter)??classes.find(c=>c===ownClass)??classes[0];
 const shown=roundMatches.filter(m=>m.class_number===selectedClass).sort((a,b)=>Number(isOwnMatch(b))-Number(isOwnMatch(a)));
 const open=shown.filter(isPending).length;
 const deadline=round?.status==="open"?deadlineLabel(round.closes_at):null;
 return <AthletePage>
  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><PageTitle>Partidas</PageTitle>{seasons.length>0&&<SelectField label="Temporada" value={season?.id??""} onChange={value=>{setSeasonFilter(value);setRoundFilter("")}}>{seasons.map(s=><option key={s.id} value={s.id}>{seasonTitle(s)}</option>)}</SelectField>}</div>
  {loading?<Notice>Carregando partidas...</Notice>:error?<Notice tone="error">{error}</Notice>:!round?<Notice>Nenhuma partida encontrada nesta temporada.</Notice>:<>
   <div className="grid gap-4 lg:grid-cols-2">
    <div role="group" aria-labelledby="escolha-rodada"><h2 id="escolha-rodada" className="mb-2 text-sm font-semibold text-green-950">Rodada</h2><div className="flex flex-wrap gap-2">{seasonRounds.map(r=><Pill key={r.id} active={r.id===round.id} onClick={()=>setRoundFilter(r.id)}>{roundPill(r)}</Pill>)}</div></div>
    <div role="group" aria-labelledby="escolha-classe"><h2 id="escolha-classe" className="mb-2 text-sm font-semibold text-green-950">Classe</h2><div className="flex flex-wrap gap-2">{classes.map(c=><Pill key={c} active={c===selectedClass} onClick={()=>setClassFilter(c)}>{classPill(c,c===ownClass)}</Pill>)}</div></div>
   </div>
   {deadline&&<p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><CalendarClock aria-hidden className="h-4 w-4 shrink-0"/>{deadline}</p>}
   <p className="text-sm text-slate-600" aria-live="polite">{selectedClass?`${classTitle(selectedClass)} · `:""}{shown.length} {shown.length===1?"confronto":"confrontos"} · {open} aguardando resultado</p>
   <div className="grid items-start gap-4 lg:grid-cols-2">{shown.map(match=><MatchCard key={match.id} match={match} names={names} phones={phones} ownId={own?.id??null}/>)}</div>
  </>}
 </AthletePage>;
}
