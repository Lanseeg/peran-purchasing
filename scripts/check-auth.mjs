// Public reachability test. No session, credentials or environment file needed.
const url = "https://prvjiechntepgfiyljzh.supabase.co/auth/v1/.well-known/jwks.json";
const start = Date.now();
try {
  const response = await fetch(url, {signal: AbortSignal.timeout(8000),redirect:"manual"});
  const data = await response.json().catch(()=>null);
  const ok = response.ok && Array.isArray(data?.keys);
  console.log({http:response.status, jwks:ok, ms:Date.now()-start});
  if (!ok) process.exitCode = 1;
} catch (e) {
  console.log({network:e.cause?.code ?? e.name, ms:Date.now()-start});
  process.exitCode = 1;
}
