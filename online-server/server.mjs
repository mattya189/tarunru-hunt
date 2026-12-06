import http from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';

const key = process.env.FRIEND_ACCESS_KEY || '';
if (key.length < 16) throw new Error('Set FRIEND_ACCESS_KEY to at least 16 characters.');
const hash = s => createHash('sha256').update(s).digest();
const keyHash = hash(key);
const page = readFileSync(new URL('./index.html', import.meta.url));
const maxRooms = 8, maxConnections = 32, capacity = 4;
const rooms = new Map();
const sessions = new Map();
const port = Number(process.env.PORT || 10000);
const allowed = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean));
if (process.env.RENDER_EXTERNAL_URL) allowed.add(new URL(process.env.RENDER_EXTERNAL_URL).origin);
const send = (ws, data) => {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > 65536) { ws.terminate(); return; }
  ws.send(JSON.stringify(data));
};
const fail = (ws, message) => send(ws, {type:'error', message});
const roomView = room => ({
  type:'room', code:room.code, host:room.host,
  members:[...room.members.values()].map(p => ({id:p.id, name:p.name, ready:p.ready}))
});
const broadcast = room => {
  const data = roomView(room);
  for (const p of room.members.values()) send(p.ws, data);
};
function leave(p) {
  const room = rooms.get(p.room);
  p.room = null;
  p.ready = false;
  if (!room) return;
  room.members.delete(p.id);
  if (room.members.size === 0) { rooms.delete(room.code); return; }
  if (room.host === p.id) room.host = room.members.keys().next().value;
  for (const member of room.members.values()) member.ready = false;
  broadcast(room);
}
function join(p,room) {
  leave(p);
  p.room = room.code;
  p.ready = false;
  room.members.set(p.id,p);
  for (const member of room.members.values()) member.ready = false;
  broadcast(room);
}
const server = http.createServer((req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  if (req.url === '/health') {
    res.writeHead(200,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({ok:true,version:'0.1.0'}));
  }
  if (req.url === '/') {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' wss: ws:; base-uri 'none'; frame-ancestors 'none'"});
    return res.end(page);
  }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
server.on('upgrade',(req,socket,head) => {
  const origin = req.headers.origin;
  // Native test clients without Origin still need the shared access key.
  const localOrigin = !process.env.RENDER && (origin === 'http://localhost:'+port || origin === 'http://127.0.0.1:'+port);
  if (req.url !== '/ws' || sessions.size >= maxConnections ||
      (origin && !allowed.has(origin) && !localOrigin)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
  }
  wss.handleUpgrade(req,socket,head,ws => wss.emit('connection',ws));
});
wss.on('connection',ws => {
  const p = {id:randomUUID(),ws,authenticated:false,name:'',room:null,ready:false,
    alive:true,rateAt:Date.now(),messages:0};
  sessions.set(ws,p);
  const deadline = setTimeout(() => {if(!p.authenticated) ws.close(1008,'Authentication timeout');},10000);
  ws.on('pong',()=>{p.alive=true;});
  ws.on('error',()=>ws.terminate());
  ws.on('close',()=>{clearTimeout(deadline); leave(p); sessions.delete(ws);});
  ws.on('message',(raw,binary)=>{
    if(binary) return ws.close(1003,'Text only');
    const now=Date.now();
    if(now-p.rateAt>=1000){p.rateAt=now;p.messages=0;}
    if(++p.messages>25)return ws.close(1008,'Rate limit');
    let m;
    try {m=JSON.parse(raw.toString());} catch {return fail(ws,'Invalid JSON');}
    if(!m || typeof m!=='object' || Array.isArray(m))return fail(ws,'Invalid message');
    if(!p.authenticated){
      if(m.type!=='auth'||typeof m.key!=='string'||m.key.length>256||!timingSafeEqual(hash(m.key),keyHash))
        return ws.close(1008,'Authentication failed');
      p.name=typeof m.name==='string'?m.name.trim().slice(0,20):'';
      if(!p.name)p.name='プレイヤー';
      p.authenticated=true;clearTimeout(deadline);
      return send(ws,{type:'welcome',id:p.id,capacity});
    }
    if(m.type==='create'){
      if(rooms.size>=maxRooms)return fail(ws,'ルーム上限です');
      let code;
      do{code=randomBytes(5).toString('hex').toUpperCase();}while(rooms.has(code));
      const room={code,host:p.id,members:new Map()};
      rooms.set(code,room);join(p,room);return;
    }
    if(m.type==='join'){
      const code=typeof m.code==='string'?m.code.trim().toUpperCase():'';
      const room=rooms.get(code);
      if(!room)return fail(ws,'ルームが見つかりません');
      if(p.room===code)return send(ws,roomView(room));
      if(room.members.size>=capacity)return fail(ws,'満員です');
      join(p,room);return;
    }
    if(m.type==='leave'){leave(p);return send(ws,{type:'left'});}
    if(m.type==='ping')return send(ws,{type:'pong',nonce:typeof m.nonce==='number'?m.nonce:0});
    const room=rooms.get(p.room);
    if(!room)return fail(ws,'先にルームに参加してください');
    if(m.type==='ready'){p.ready=m.ready===true;broadcast(room);return;}
    if(m.type==='test-start'){
      if(room.host!==p.id)return fail(ws,'ホストだけが開始できます');
      if(room.members.size<2||[...room.members.values()].some(member=>!member.ready))
        return fail(ws,'2人以上が準備完了する必要があります');
      const startsAt=Date.now()+3000;
      for(const member of room.members.values()){
        member.ready=false;
        send(member.ws,{type:'test-start',startsAt});
      }
      broadcast(room);return;
    }
    fail(ws,'未対応の操作です');
  });
});
const heartbeat=setInterval(()=>{
  for(const p of sessions.values()){
    if(!p.alive){p.ws.terminate();continue;}
    p.alive=false;p.ws.ping();
  }
},30000);
heartbeat.unref();
process.on('SIGTERM',()=>{clearInterval(heartbeat);for(const ws of sessions.keys())ws.close(1001,'Server restart');server.close();});
server.listen(port,'0.0.0.0',()=>console.log('Online lobby listening on '+port));
