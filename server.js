const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");
const { QUESTIONS } = require("./data/questions");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, game: "DEEPCRAFT" }));

const rooms = new Map();
const ROUND_MS = 10000, REVEAL_MS = 5000, MAX_PLAYERS = 12;
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const makeCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

function publicRoom(r) {
  return { code:r.code, phase:r.phase, round:r.round, maxRounds:20, revealMode:r.revealMode,
    players:[...r.players.values()].map(p=>({id:p.id,name:p.name,skin:p.skin,depth:p.depth,answered:p.answered})),
    hostId:r.hostId };
}
function emitRoom(r) { io.to(r.code).emit("room:update", publicRoom(r)); }
function emitGame(r) {
  io.to(r.code).emit("game:state", {phase:r.phase,round:r.round,maxRounds:20,question:r.currentQuestion,
    deadline:r.deadline,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,skin:p.skin,depth:p.depth,answered:p.answered}))});
}
function pickQuestions(r) {
  const recent = r.history.slice(-80);
  let pool = QUESTIONS.filter(q => !recent.includes(q.id));
  if (pool.length < 20) pool = QUESTIONS.slice();
  const chosen = [];
  const categories = new Set();
  while (chosen.length < 20 && pool.length) {
    const eligible = pool.filter(q => !chosen.includes(q) && (chosen.length < 12 || !categories.has(q.category)));
    const source = eligible.length ? eligible : pool.filter(q=>!chosen.includes(q));
    const q = source[Math.floor(Math.random()*source.length)];
    chosen.push(q); categories.add(q.category);
  }
  r.questions = chosen;
  r.history.push(...chosen.map(q=>q.id));
  if (r.history.length > 300) r.history = r.history.slice(-300);
}
function startRound(r) {
  r.phase = "question";
  r.round++;
  r.answers = new Map();
  r.currentQuestion = r.questions[r.round-1];
  r.deadline = Date.now() + ROUND_MS;
  for (const p of r.players.values()) p.answered = false;
  emitGame(r); emitRoom(r);
  clearTimeout(r.timer);
  r.timer = setTimeout(()=>finishRound(r), ROUND_MS);
}
function scoreFor(answer, frequency, total) {
  const letters = [...answer.label.replace(/[\s\p{P}\p{S}]/gu,"")].length;
  const lengthBonus = Math.min(5, Math.max(0, Math.floor((letters-4)/3)));
  const rarityBonus = Math.round(18 * (1-frequency/Math.max(1,total)));
  return Math.min(25, 2 + lengthBonus + rarityBonus);
}
function finishRound(r) {
  if (r.phase !== "question") return;
  clearTimeout(r.timer);
  const counts = new Map();
  for (const a of r.answers.values()) counts.set(a.key, (counts.get(a.key)||0)+1);
  const total = r.answers.size;
  const results = [];
  for (const p of r.players.values()) {
    const a = r.answers.get(p.id);
    if (!a) { results.push({id:p.id,name:p.name,skin:p.skin,answer:null,blocks:0,depth:p.depth,frequency:0}); continue; }
    const frequency = counts.get(a.key);
    const blocks = scoreFor(a, frequency, total);
    p.depth += blocks;
    results.push({id:p.id,name:p.name,skin:p.skin,answer:a.label,blocks,depth:p.depth,frequency});
  }
  results.sort((a,b)=>b.blocks-a.blocks || b.depth-a.depth);
  r.results = results;
  r.phase = "reveal";
  io.to(r.code).emit("round:results", {round:r.round,mode:r.revealMode,results,question:r.currentQuestion});
  emitRoom(r);
  r.timer = setTimeout(()=>{
    if (r.round >= 20) {
      r.phase = "finished";
      const ranking = [...r.players.values()].sort((a,b)=>b.depth-a.depth).map((p,i)=>({position:i+1,name:p.name,skin:p.skin,depth:p.depth}));
      io.to(r.code).emit("game:finished", {ranking});
      emitRoom(r);
    } else startRound(r);
  }, REVEAL_MS);
}
io.on("connection", socket => {
  socket.on("room:create", ({name,revealMode}, cb) => {
    name = String(name||"").trim().slice(0,16);
    if (!name) return cb({error:"Informe seu nickname."});
    const code = makeCode();
    const room = {code,hostId:socket.id,phase:"lobby",round:0,revealMode:revealMode==="individual"?"individual":"simultaneous",
      players:new Map(),history:[],questions:[],answers:new Map(),deadline:0,timer:null};
    room.players.set(socket.id,{id:socket.id,name,skin:`https://minotar.net/helm/${encodeURIComponent(name)}/64.png`,depth:0,answered:false});
    rooms.set(code,room); socket.join(code); socket.data.room=code;
    cb({room:publicRoom(room)});
  });
  socket.on("room:join", ({code,name}, cb) => {
    code=String(code||"").toUpperCase().trim(); name=String(name||"").trim().slice(0,16);
    const r=rooms.get(code);
    if (!r) return cb({error:"Sala não encontrada."});
    if (r.phase!=="lobby") return cb({error:"A partida já começou."});
    if (r.players.size>=MAX_PLAYERS) return cb({error:"Sala cheia (máximo 12)."});
    if (!name) return cb({error:"Informe seu nickname."});
    if ([...r.players.values()].some(p=>norm(p.name)===norm(name))) return cb({error:"Esse nickname já está na sala."});
    r.players.set(socket.id,{id:socket.id,name,skin:`https://minotar.net/helm/${encodeURIComponent(name)}/64.png`,depth:0,answered:false});
    socket.join(code); socket.data.room=code; cb({room:publicRoom(r)}); emitRoom(r);
  });
  socket.on("room:settings", ({revealMode}) => {
    const r=rooms.get(socket.data.room); if(!r || r.hostId!==socket.id || r.phase!=="lobby") return;
    r.revealMode=revealMode==="individual"?"individual":"simultaneous"; emitRoom(r);
  });
  socket.on("game:start", () => {
    const r=rooms.get(socket.data.room); if(!r || r.hostId!==socket.id || r.phase!=="lobby" || r.players.size<1) return;
    pickQuestions(r); startRound(r);
  });
  socket.on("answer:submit", ({answerId}) => {
    const r=rooms.get(socket.data.room); if(!r || r.phase!=="question" || Date.now()>r.deadline || r.answers.has(socket.id)) return;
    const p=r.players.get(socket.id); if(!p) return;
    const q=r.currentQuestion;
    const answer=q.answers.find(a=>a.id===answerId);
    if(!answer) return socket.emit("answer:error",{message:"Resposta inválida para esta pergunta."});
    r.answers.set(socket.id,{key:answer.id,label:answer.name}); p.answered=true;
    socket.emit("answer:accepted",{answer:answer.name});
    emitRoom(r);
    if(r.answers.size===r.players.size) finishRound(r);
  });
  socket.on("disconnect",()=>{
    const code=socket.data.room, r=rooms.get(code); if(!r)return;
    r.players.delete(socket.id); r.answers.delete(socket.id);
    if(r.hostId===socket.id) r.hostId=r.players.keys().next().value || null;
    if(r.players.size===0){clearTimeout(r.timer);rooms.delete(code);return;}
    emitRoom(r);
    if(r.phase==="question" && r.answers.size===r.players.size) finishRound(r);
  });
});

const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`DEEPCRAFT online em http://localhost:${PORT}`));
