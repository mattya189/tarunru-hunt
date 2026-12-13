import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import http from 'node:http'
const db=new PGlite()
await db.exec('create role anon;create role authenticated;'+fs.readFileSync('supabase/migrations/20261214000000_hunt_coop.sql','utf8')+';set role anon;')
const rpc=async(t,a,d={})=>(await db.query('select public.hunt_coop_v1($1,$2,$3) as r',[t,a,JSON.stringify(d)])).rows[0].r
http.createServer(async(req,res)=>{
res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:6161')
res.setHeader('Access-Control-Allow-Headers','*')
res.setHeader('Content-Type','application/json')
if(req.method=='OPTIONS')return res.end()
try{let raw='';for await(const chunk of req)raw+=chunk; const {p_token,p_action,p_data}=JSON.parse(raw);res.end(JSON.stringify(await rpc(p_token,p_action,p_data)))}catch(e){console.log(e.message);res.statusCode=400;res.end(JSON.stringify({message:e.message}))}
}).listen(7788,'127.0.0.1')
