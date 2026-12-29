// Invoked by pg_cron; not an end-user endpoint. No user payload or secret is logged.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
const supabase = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
 if(req.method!=="POST")return reply(405,{error:"method"});
 const secret=req.headers.get("x-pclo-maintenance")||"";
 if(!/^[a-f0-9]{64}$/.test(secret))return reply(401,{error:"unauthorized"});
 const {data:authorized,error:authError}=await supabase.rpc("pclo_photo_gc_authorize",{candidate:secret});
 if(authError||authorized!==true)return reply(401,{error:"unauthorized"});
 const {data:names,error:claimError}=await supabase.rpc("pclo_photo_gc_claim");
 if(claimError||!Array.isArray(names))return reply(503,{error:"claim_failed"});
 if(names.length){
  const {error}=await supabase.storage.from("pclo-photos").remove(names);
  if(error)return reply(503,{error:"cleanup_failed"});
 }
 const {data:removed,error:finalError}=await supabase.rpc("pclo_photo_gc_finalize");
 if(finalError)return reply(503,{error:"finalize_failed"});
 return reply(200,{ok:true,claimed:names.length,removed});
});
