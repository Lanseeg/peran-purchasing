import type {SupabaseClient} from "@supabase/supabase-js";

type Auth=Pick<SupabaseClient["auth"],"signInWithPassword"|"updateUser"|"signOut">;

// Use a short-lived client with no browser session or cookie adapter.
export async function changePassword(auth:Auth,user:{id:string;email:string},body:{
  expectedUser?:unknown;demo?:unknown;password?:unknown;newPassword?:unknown;
}){
  const {password,newPassword}=body;
  if(body.demo||body.expectedUser!==user.id)return "authUnverified";
  if(typeof password!=="string"||!password||password.length>1024)return "pwWrong";
  if(typeof newPassword!=="string"||Array.from(newPassword).length<12||newPassword.length>1024)return "pwWeak";
  if(password===newPassword)return "pwSame";
  let signedIn=false;
  try{
    const verified=await auth.signInWithPassword({email:user.email,password});
    signedIn=!!verified.data.session;
    if(verified.error?.status===429)return "authLimit";
    if(verified.error?.code==="invalid_credentials")return "pwWrong";
    if(verified.error||!signedIn||verified.data.user?.id!==user.id)return "authUnverified";
    const {error,data}=await auth.updateUser({password:newPassword,current_password:password});
    if(error?.status===429)return "authLimit";
    if(error?.code==="weak_password")return "pwWeak";
    if(error?.code==="same_password")return "pwSame";
    if(error||data.user?.id!==user.id)return "pwFailed";
    return null;
  }catch{return "pwFailed";}
  finally{
    if(signedIn)await auth.signOut({scope:"local"}).catch(()=>undefined);
  }
}
