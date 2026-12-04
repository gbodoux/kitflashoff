import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const auth=req.headers.get("authorization");
 if(!process.env.CRON_SECRET||auth!== "Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Unauthorized"},{status:401});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return NextResponse.json({error:"Supabase server config missing"},{status:503});
 const supabase=createClient(url,key,{auth:{persistSession:false}});
 const {data,error}=await supabase.rpc("generate_weekly_quests");
 if(error)return NextResponse.json({error:error.message},{status:500});
 return NextResponse.json({ok:true,result:data});
}