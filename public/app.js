const socket=io();
const $=id=>document.getElementById(id);
let room=null, currentQuestion=null, selected=null, suggestions=[], active=-1, soundOn=true, deadline=0, tick=null, revealData=null;
const screens=["home","lobby","game","roundReveal","finished"];
function show(id){screens.forEach(s=>$(s).classList.toggle("hidden",s!==id));}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),1800)}
function beep(freq=440,dur=.08,type="sine",vol=.035){if(!soundOn)return;try{const c=beep.ctx||(beep.ctx=new AudioContext()),o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=freq;g.gain.value=vol;o.connect(g);g.connect(c.destination);o.start();g.gain.exponentialRampToValueAtTime(.001,c.currentTime+dur);o.stop(c.currentTime+dur)}catch(e){}}
function sound(kind){const map={click:[420,.05],join:[660,.12],question:[520,.15],select:[740,.06],accepted:[880,.12],dig:[110,.18,"triangle"],rare:[980,.25],end:[330,.3]};const x=map[kind]||map.click;beep(...x)}
$("soundToggle").onclick=()=>{soundOn=!soundOn;$("soundToggle").textContent="♫ SOM: "+(soundOn?"ON":"OFF");sound("click")};
function setError(t){$("homeError").textContent=t||""}
function renderPlayers(players){$("players").innerHTML=players.map(p=>`<div class="player"><img src="${safe(p.skin)}"><div><b>${esc(p.name)}</b><small>${p.answered?"Resposta enviada":"Preparando picareta"}</small></div></div>`).join("");$("lobbyWait").textContent=players.length+" jogador(es) conectado(s)."}
function safe(s){return String(s||"").replace(/["<>]/g,"")}
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function enterRoom(r){room=r;$("code").textContent=r.code;$("lobbyReveal").value=r.revealMode;renderPlayers(r.players);$("hostSettings").classList.toggle("hidden",r.hostId!==socket.id);show("lobby");sound("join")}
$("create").onclick=()=>{setError("");socket.emit("room:create",{name:$("nickname").value,revealMode:$("homeRevealMode").value},res=>res.error?setError(res.error):enterRoom(res.room))};
$("join").onclick=()=>{setError("");socket.emit("room:join",{name:$("nickname").value,code:$("roomCode").value},res=>res.error?setError(res.error):enterRoom(res.room))};
$("copyCode").onclick=()=>navigator.clipboard?.writeText(room.code).then(()=>toast("Código copiado!"));
$("lobbyReveal").onchange=()=>socket.emit("room:settings",{revealMode:$("lobbyReveal").value});
$("start").onclick=()=>socket.emit("game:start");
socket.on("room:update",r=>{room=r;if(!$("lobby").classList.contains("hidden")){renderPlayers(r.players);$("hostSettings").classList.toggle("hidden",r.hostId!==socket.id)}});
socket.on("game:state",g=>{
  show("game");currentQuestion=g.question;selected=null;suggestions=[];active=-1;deadline=g.deadline;
  $("round").textContent=String(g.round).padStart(2,"0")+"/20";$("category").textContent=g.question.category.toUpperCase();
  $("question").textContent=g.question.prompt;$("answerInput").value="";$("answerInput").disabled=false;$("submit").disabled=true;
  $("answerStatus").textContent="Pesquise e selecione uma resposta."; $("answered").textContent="";
  $("suggestions").classList.add("hidden");updateGamePlayers(g.players);sound("question");startClock();
});
function startClock(){clearInterval(tick);tick=setInterval(()=>{const left=Math.max(0,deadline-Date.now()),sec=left/1000;$("timer").textContent=sec.toFixed(1);$("timebar").style.width=(left/10000*100)+"%";$("timer").parentElement.classList.toggle("danger",sec<=3);if(sec<=3&&sec>2.9)sound("end");if(left<=0){clearInterval(tick);$("answerInput").disabled=true;$("submit").disabled=true;$("answerStatus").textContent="Tempo esgotado."; $("suggestions").classList.add("hidden")}},50)}
function updateGamePlayers(players){const me=players.find(p=>p.id===socket.id);$("depth").textContent=(me?.depth||0)+" blocos";$("depthLabel").textContent=(me?.depth||0)+" BLOCOS";$("answered").textContent=players.filter(p=>p.answered).length+" / "+players.length+" responderam";$("leaderboard").innerHTML=[...players].sort((a,b)=>b.depth-a.depth).map((p,i)=>`<div class="rank"><img src="${safe(p.skin)}"><span>${i+1}. ${esc(p.name)}</span><b>${p.depth}m</b></div>`).join("")}
socket.on("room:update",r=>{if($("game").classList.contains("hidden"))return;updateGamePlayers(r.players)});
function filtered(q){const term=norm(q);if(!term)return[];return currentQuestion.answers.filter(a=>norm(a.name).includes(term)||norm(a.id).includes(term)).slice(0,6)}
function norm(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()}
$("answerInput").addEventListener("input",()=>{selected=null;$("submit").disabled=true;const val=$("answerInput").value;suggestions=filtered(val);active=-1;renderSuggestions()});
function renderSuggestions(){const box=$("suggestions");if(!suggestions.length){box.classList.add("hidden");return}box.innerHTML=suggestions.map((a,i)=>`<div class="suggestion ${i===active?"active":""}" data-id="${esc(a.id)}"><span>◈ ${esc(a.name)}</span><small>Selecionar</small></div>`).join("");box.classList.remove("hidden");box.querySelectorAll(".suggestion").forEach(el=>el.onclick=()=>choose(el.dataset.id))}
function choose(id){selected=currentQuestion.answers.find(a=>a.id===id);if(!selected)return;$("answerInput").value=selected.name;$("suggestions").classList.add("hidden");$("submit").disabled=false;$("answerStatus").textContent="Selecionado: "+selected.name;sound("select")}
$("answerInput").addEventListener("keydown",e=>{if(e.key==="ArrowDown"&&suggestions.length){e.preventDefault();active=Math.min(active+1,suggestions.length-1);renderSuggestions()}else if(e.key==="ArrowUp"&&suggestions.length){e.preventDefault();active=Math.max(0,active-1);renderSuggestions()}else if(e.key==="Enter"){e.preventDefault();if(active>=0&&suggestions[active])choose(suggestions[active].id);else if(suggestions.length===1)choose(suggestions[0].id)}else if(e.key==="Escape")$("suggestions").classList.add("hidden")});
$("submit").onclick=()=>{if(!selected)return;socket.emit("answer:submit",{answerId:selected.id});$("submit").disabled=true;$("answerInput").disabled=true;$("answerStatus").textContent="Resposta enviada. Aguardando os outros jogadores...";$("suggestions").classList.add("hidden");sound("accepted")};
socket.on("answer:accepted",d=>toast("Resposta registrada: "+d.answer));
socket.on("answer:error",d=>toast(d.message));
socket.on("round:results",data=>{clearInterval(tick);revealData=data;show("roundReveal");$("revealTitle").textContent="Rodada "+data.round+" — "+(data.mode==="individual"?"Revelação individual":"Revelação simultânea");const list=data.mode==="individual"?data.results:[...data.results];$("results").innerHTML=list.map((r,i)=>`<div class="result" style="${data.mode==="individual"?"animation:fade .4s "+(i*.12)+"s both":""}"><img src="${safe(r.skin)}"><div class="meta"><b>${esc(r.name)}</b><small>${r.answer?esc(r.answer):"Não respondeu"} ${r.frequency>1?"• escolhida por "+r.frequency+" jogadores":r.answer?"• resposta única":""}</small></div><strong>+${r.blocks} blocos</strong><small>${r.depth}m</small></div>`).join("");if(data.results.some(r=>r.blocks>=20))sound("rare");else sound("dig")});
socket.on("game:finished",d=>{show("finished");$("finalRanking").innerHTML=d.ranking.map(r=>`<div class="result"><img src="${safe(r.skin)}"><div class="meta"><b>#${r.position} ${esc(r.name)}</b><small>Profundidade final</small></div><strong>${r.depth} blocos</strong></div>`).join("");sound("rare")});
$("backHome").onclick=()=>location.reload();
window.addEventListener("beforeunload",()=>clearInterval(tick));
