import {footprint} from "../../../db/footprint";
import {createClient} from "@supabase/supabase-js";
import {deletionPlan,removeAccount,removeOrganization} from "../../../db/account-removal";
import {resetData} from "../../../db/reset-data";
import {locateSite} from "../../../db/geocode";
import {itemInfoRecords,itemSpecs,supplierMetrics,priceHistory} from "../../../db/card-metrics";
import {technical} from "../../../db/technical";
import "server-only";
import {administer} from "../../../db/administration";
import {gunzip} from "node:zlib";
import {promisify} from "node:util";
import {breakdown} from "../../../db/erp-breakdown";
import {spendSettings} from "../../../db/spend-settings";
import {compareSuppliers} from "../../../db/supplier-comparison";
import {matrix} from "../../../db/kraljic";
import {review,reviewBoard} from "../../../db/supplier-review";
import {access,allowed,readJson} from "../../../db/workspace-access";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connect } from "../../../db/connection.mts";
import { purchasing } from "../../../db/purchasing";
import { runBatch } from "../../../db/batches";
import { profileLibrary } from "../../../db/profile-library";
import { itemMatch } from "../../../db/item-match";
import { procurement } from "../../../db/procurement";
import { orderBook } from "../../../db/order-book";
import { sourcing } from "../../../db/sourcing";
import { saveItem, itemDirectory } from "../../../db/items";
import {editTree,treePeople} from "../../../db/tree-history";
import { partners } from "../../../db/partners";
import { editSupplier, directory } from "../../../db/supplier-directory";
import { createSupplier } from "../../../db/create-supplier";
import { overview, type Overview } from "../../../db/workspace";
import { savePersonal } from "../../../db/personal";
import { myOrganizations } from "../../../db/my-organizations.ts";

import {changePassword} from "./change-password";

export const runtime = "nodejs";
const reply = (data: object, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  const policy=access(process.env,request.headers);
  if(typeof policy==="number") return reply({},policy);
  const hosted=policy==="hosted";
  const cookieName=hosted?"__Host-peran-auth":"pp-development-auth";
  let body;
  try { body=await readJson(request,hosted?4_000_000:32_000_000); }
  catch(e){ return e instanceof RangeError ? reply({issue:"size"},413) : reply({},400); }
  if(hosted && body.demo===true) return reply({},403);
  if(hosted && !process.env.PERAN_DATABASE_URL) return reply({issue:"authConfig"},503);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url !== "https://prvjiechntepgfiyljzh.supabase.co" || !key?.startsWith("sb_publishable_"))
    return reply({ issue: "authConfig" }, 503);

  try {

    const jar = await cookies();
    // Supabase may rotate tokens during getUser. Delay publication until access is verified.
    const writes:Array<()=>void>=[];
    const publish=()=>writes.splice(0).forEach(write=>write());
    const clear=()=>{
      for(const {name} of jar.getAll()){
        if(name===cookieName || name.startsWith(cookieName+"."))
          jar.set(name,"",{path:"/",secure:hosted,httpOnly:true,sameSite:"strict",maxAge:0});
      }
    };
    // Bound Auth only. A timeout must never start a second business mutation.
    const deadline = AbortSignal.timeout(7000);
    let unavailable = false;
    const offline = () => reply({issue:"authNetwork"}, 503);
    const { auth } = createServerClient(url, key, {
      global: { fetch: async (input, init) => {
        const signal = init?.signal ? AbortSignal.any([deadline, init.signal]) : deadline;
        try {
          const response = await fetch(input, {...init, signal, cache:"no-store"});
          unavailable = response.status >= 500;
          return response;
        } catch (e) {
          unavailable = true;
          const cause = (e as {cause?:{code?:string}})?.cause?.code;
          console.warn("[Peran Auth]", deadline.aborted ? "TIMEOUT" :
            typeof cause==="string" && /^[A-Z0-9_]{2,60}$/.test(cause) ? cause : "NETWORK");
          throw e;
        }
      } },
      cookieOptions: { name: cookieName },
      cookies: {
        getAll: () => jar.getAll(),
        setAll: entries => {
          writes.push(()=>{for (const { name, value, options } of entries) {
            jar.set(name, value, { ...options, httpOnly: true, sameSite: "strict",
              secure: hosted, path: "/", maxAge: options.maxAge === 0 ? 0 : 28800 });
          }});
        },
      },
    });
    if (body.action === "logout") {
      const { error } = await auth.signOut({ scope: "local" });
      if (error) return reply({ issue: "logoutError" }, 502);
      publish(); clear();
      return reply({ account: null });
    }
    if (body.action === "login") {
      if (typeof body.email !== "string" || typeof body.password !== "string" ||
          !body.email.trim() || !body.password) return reply({ issue: "authFailed" }, 400);
      const { error } = await auth.signInWithPassword({email:body.email.trim(), password:body.password});
      if (error && (unavailable || error.name==="AuthRetryableFetchError")) return offline();
      if (error) return reply({issue:error.status === 429 ? "authLimit" : "authFailed"}, 401);
    } else if (body.action !== "changePassword" && body.action !== "deletionPlan" && body.action !== "removeAccount" && body.action !== "removeOrganization" && body.action !== "resetData" && body.action !== "cardMetrics" && body.action !== "technical" && body.action !== "administration" && body.action !== "directory" && body.action !== "spendSettings" && body.action !== "erpBreakdown" && body.action !== "supplierComparison" && body.action !== "kraljic" && body.action !== "reviewBoard" && body.action !== "supplierReview" && body.action !== "check" && body.action !== "personal" && body.action !== "workspace" && body.action !== "createSupplier" && body.action !== "item" && body.action !== "segment" && body.action !== "purchasing" && body.action !== "batch" && body.action !== "profiles" && body.action !== "matchItem" && body.action !== "procurement" && body.action !== "orders" && body.action !== "sourcing" && body.action !== "partners" && body.action !== "editSupplier") return reply({}, 400);

    const { data: { user }, error } = await auth.getUser();
    if (!user && (unavailable || error?.name==="AuthRetryableFetchError")) return offline();
    if (error || !user?.email || user.is_anonymous) {
      if (hosted) clear();
      if (error?.name === "AuthSessionMissingError" && body.action === "check")
        return reply({account:null});
      return reply({issue:"authUnverified"}, 401);
    }
    if(hosted && !allowed(process.env,user.id)){
      clear();
      return reply({issue:"authRestricted"},403);
    }
    publish();
    if(body.action==="changePassword"){
      const check=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
        global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store",signal:AbortSignal.timeout(10000)})}});
      const issue=await changePassword(check.auth,{id:user.id,email:user.email},body);
      if(issue)return reply({issue},issue==="authLimit"?429:issue==="authUnverified"?403:400);
      clear();
      return reply({changed:true});
    }
    // Never return tokens, raw Auth metadata or a privileged database handle.
    try {
      const { db, close } = connect();
      try {
        if(body.action==="technical"||body.action==="cardMetrics"){
          if(body.expectedUser!==user.id||body.demo)throw Error("DENIED");
          const write=body.change!==undefined;
          try{
            return reply(await db.$client.begin(write?"isolation level repeatable read":"isolation level repeatable read read only",async tx=>{
              const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
              if(!org||write&&(!["admin","buyer"].includes(org.role)||org.id==="dd08d32b-78fb-4666-a68d-5b63a633c701"))
                throw Error("DENIED");
              if(body.action==="cardMetrics"){
                if(body.section==="footprint")return footprint(tx,org.id,body.year,body.plant,body.currency);
                if(body.section==="infoRecords")return itemInfoRecords(tx,org.id,body.item,body.plant);
                if(body.section==="specs")return itemSpecs(tx,org.id,body.item,body.change);
                if(body.section==="ppv")return priceHistory(tx,org.id,body.plant);
                if(body.section==="metrics")return supplierMetrics(tx,org.id,body.code,body.year,body.plant);
                throw Error("TECH_INVALID");
              }
              return technical(tx,org.id,body.change);
            }));
          }catch(error){
            const code=(error as {code?:string}).code;
            if(code==="42P01"||code==="42703")return reply({issue:"techMigration"},503);
            if(code==="23505"||code==="40001"||error instanceof Error&&error.message==="TECH_CONFLICT")
              return reply({issue:"techConflict"},409);
            if(error instanceof Error&&error.message==="TECH_INVALID")return reply({issue:"techInvalid"},400);
            throw error;
          }
        }
        if(body.action==="deletionPlan"){
          if(body.expectedUser!==user.id||body.demo)throw Error("DENIED");
          return reply({blocked:await db.$client.begin("read only",tx=>deletionPlan(tx,user.id))});
        }
        if(body.action==="resetData"||body.action==="removeAccount"||body.action==="removeOrganization"){
          if(body.action==="removeAccount"&&(body.name!==user.email||body.confirmAccount!==true))throw Error("DENIED");
          if(body.action==="removeOrganization"&&body.confirmOrganization!==true)throw Error("DENIED");
          if(body.expectedUser!==user.id||body.demo||typeof body.password!=="string"||
            !body.password||body.password.length>1024||typeof body.organization!=="string")throw Error("DENIED");
          // Never switch the browser session while checking the current user's password.
          const check=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
            global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(10000)})}});
          const verified=await check.auth.signInWithPassword({email:user.email,password:body.password});
          if(verified.error||verified.data.user?.id!==user.id)
            return reply({issue:verified.error?.status===429?"authLimit":"authFailed"},401);
          await check.auth.signOut({scope:"local"});
          if(body.action==="removeAccount"){
            const result=await db.$client.begin("isolation level serializable",tx=>removeAccount(tx,user.id,user.email!));
            clear();
            return reply(result);
          }
          if(body.action==="removeOrganization")
            return reply(await db.$client.begin("isolation level serializable",tx=>removeOrganization(tx,user.id,body.organization,body.name)));
          return reply(await db.$client.begin("isolation level serializable",tx=>
            resetData(tx,user.id,body.organization,body.name,body.scope)));
        }
        if(body.action==="administration"){
          if(body.section==="tree"&&body.expectedUser===user.id&&!body.demo)return reply(await db.$client.begin("isolation level repeatable read read only",tx=>treePeople(tx,body.organization,user.id,body.family)));
          if(body.expectedUser!==user.id||body.demo)throw Error("DENIED");
          try{
            return reply(await db.$client.begin(body.change?"isolation level serializable":"isolation level repeatable read read only",
              tx=>administer(tx,body.organization,user.id,body.change,id=>!hosted||allowed(process.env,id))));
          }catch(error){
            if(error instanceof Error&&["ADMIN_STALE","ADMIN_ACCOUNT","ADMIN_INVALID","ADMIN_SITE_CODE"].includes(error.message))
              return reply({issue:error.message},409);
            throw error;
          }
        }
        if(body.action==="directory"){
          if(body.expectedUser!==user.id || !["item","supplier"].includes(body.kind))throw Error("DENIED");
          return reply(await db.$client.begin("isolation level repeatable read read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org)throw Error("DENIED");
            if(body.kind==="item")return itemDirectory(tx,org.id,body.filter);
            return directory(tx,org.id,body.filter);
          }));
        }
        if(body.action==="batch"){
          if(body.expectedUser!==user.id || typeof body.organization!=="string") throw Error("DENIED");
          try {
            if(body.compressed!==undefined){
              if(body.undo || body.batch || typeof body.compressed!=="string")throw Error("layout");
              try{
                const raw=await promisify(gunzip)(Buffer.from(body.compressed,"base64"),{maxOutputLength:96000000});
                body.batch=JSON.parse(raw.toString("utf8"));
              }catch{throw Error("size");}
            }
            return reply(await db.$client.begin("isolation level serializable",tx=>
              runBatch(tx,body.organization,user.id,body)));
          } catch(e) {
            const reason=e instanceof Error?e.message:"";
            if(reason==="DENIED") throw e;
            return reply({issue:["stale","linked","stamp","size","layout"].includes(reason)?reason:"blocked"},409);
          }
        }
        if(body.action==="spendSettings"){
          if(body.expectedUser!==user.id||body.demo)throw Error("DENIED");
          return reply(await db.$client.begin(body.change?"read write":"read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org)throw Error("DENIED");
            return spendSettings(tx,{id:org.id,role:org.role},body.section,body.change);
          }));
        }
        if (body.action==="erpBreakdown") {
          if(body.expectedUser!==user.id || body.demo) throw Error("DENIED");
          return reply(await db.$client.begin("isolation level repeatable read read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org)throw Error("DENIED");
            return breakdown(tx,org.id,body.field,body.year,body.plant);
          }));
        }
        if (body.action==="reviewBoard" || body.action==="kraljic" || body.action==="supplierComparison") {
          if(body.expectedUser!==user.id || body.demo) throw Error("DENIED");
          const result=await db.$client.begin("isolation level repeatable read read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org) throw Error("DENIED");
            if (body.action==="reviewBoard")return reviewBoard(tx,org.id,body.year,body.plant);
            if (body.action==="supplierComparison")
              return compareSuppliers(tx,org.id,body.year,body.currency,body.erp===true,body.plant);
            return matrix(tx,org.id,body.level,body.year,body.category,body.currency,body.erp===true,body.plant);
          });
          return reply(result);
        }
        if (body.action==="supplierReview") {
          if(body.expectedUser!==user.id) throw Error("DENIED");
          return reply(await db.$client.begin(body.change?"read write":"read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org || (body.change && (!["admin","buyer"].includes(org.role) ||
              org.id==="dd08d32b-78fb-4666-a68d-5b63a633c701"))) throw Error("DENIED");
            return review(tx,org.id,body.code,body.year,body.change,body.plant);
          }));
        }
        if (body.action==="profiles") {
          if (body.expectedUser!==user.id) throw Error("DENIED");
          return reply(await db.$client.begin(body.change?"read write":"read only",async tx=>{
            const org=(await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if(!org) throw Error("DENIED");
            return profileLibrary(tx,{id:org.id,role:org.role},body.change);
          }));
        }
        if (body.action==="matchItem") {
          if (body.expectedUser!==user.id || (body.demo===true && body.code!==undefined)) throw Error("DENIED");
          const result = await db.$client.begin(body.code===undefined?"read only":"read write",async tx=>{
            const org = (await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if (!org) throw Error("DENIED");
            if (body.demo===true) return null;
            return itemMatch(tx,{organization:org.id,role:org.role},body);
          });
          return reply(result ?? await db.$client.begin("read only",async tx=>
            itemMatch(tx,{demo:true},{line:body.line})));
        }
        if (body.action === "procurement" || body.action === "orders" || body.action === "purchasing") {
          if (body.expectedUser !== user.id) throw Error("DENIED");
          const mode = "isolation level repeatable read read only";
          const result = await db.$client.begin(mode, async tx => {
            const org = (await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if (!org) throw Error("DENIED");
            if (body.action==="procurement") return procurement(tx,org.id,body.filter);
            if (body.demo===true) return null;
            if (body.action==="purchasing"){
              const scope={organization:org.id};
              const report=await purchasing(tx,scope,body.slice,body.currency);
              const slice=body.slice;
              if(slice?.autoDirect===true&&slice.treeParent&&!slice.regroup&&!slice.focus&&!slice.drill&&!slice.quantity&&
                (report.kind==="category"||report.kind==="sub")&&report.rows.length&&report.rows.every(r=>r.id===slice.treeParent)){
                const suppliers=await purchasing(tx,scope,{...slice,regroup:"supplier"},body.currency);
                return {...suppliers,directOnly:true};
              }
              return report;
            }
            return orderBook(tx,{organization:org.id},body.filter,body.focus);
          });
          // Separate transaction with fixed demo identifiers only, as in /demo-db.
          const book = result ?? await db.$client.begin(mode,async tx=>{
            if (body.action==="purchasing") return purchasing(tx,{demo:true},body.slice,body.currency);
            return orderBook(tx,{demo:true},body.filter,body.focus);
          });
          return reply({book});
        }
        if (body.action === "sourcing" || body.action === "partners") {
          if (body.expectedUser !== user.id) throw Error("DENIED");
          const site=body.change;
          if(body.action==="partners"&&site?.kind==="location"&&["create","edit"].includes(site.operation)
            && !site.latitude&&!site.longitude&&(site.address||site.city)){
            const allowed=await db.$client.begin("read only",async tx=>(await myOrganizations(tx,user.id))
              .some(o=>o.id===body.organization&&["admin","buyer"].includes(o.role)&&o.id!=="dd08d32b-78fb-4666-a68d-5b63a633c701"));
            if(!allowed)throw Error("DENIED");
            Object.assign(site,await locateSite(site));
          }
          const details = await db.$client.begin(body.change ? "read write" : "isolation level repeatable read read only", async tx => {
            const org = (await myOrganizations(tx,user.id)).find(o=>o.id===body.organization);
            if (!org || (body.change && (!["admin","buyer"].includes(org.role) ||
              org.id === "dd08d32b-78fb-4666-a68d-5b63a633c701"))) throw Error("DENIED");
            if (body.action==="sourcing") return sourcing(tx,org.id,org.role,body);
            return partners(tx,org.id,body.code,body.revision,body.change);
          });
          return reply({details});
        }
        const creating = body.action === "createSupplier";
        const editing = body.action === "editSupplier";
        const classifying = body.action === "segment";
        const savingItem = body.action === "item";
        const editingItem=savingItem&&body.change?.operation==="edit";
        const write = savingItem || classifying || body.action === "personal" || creating || editing;
        let workspace: Overview | undefined;
        const organizations = await db.$client.begin(classifying||editingItem?"isolation level serializable":write ? "read write" : "isolation level repeatable read read only", async tx => {
          const visible = await myOrganizations(tx, user.id);
          if (body.action === "workspace") {
            if (body.expectedUser !== user.id || !visible.some(row => row.id === body.organization))
              throw Error("DENIED");
            workspace = await overview(tx, body.organization, body.filter, body.itemFilter);
          }
          if (!write) return visible;
          const org = visible.find(row => row.id === body.organization);
          if (!org || body.expectedUser !== user.id) throw Error("DENIED");
          if (creating || editing || classifying || savingItem) {
            if (!["admin","buyer"].includes(org.role) || org.id === "dd08d32b-78fb-4666-a68d-5b63a633c701")
              throw Error("DENIED");
            if(editingItem)await editTree(tx,org.id,user.id,{operation:"itemEdit",change:body.change});
            else if (savingItem) await saveItem(tx,org.id,body.change);
            else if (classifying) await editTree(tx,org.id,user.id,body.change);
            else if (editing) await editSupplier(tx, org.id, body.change);
            else await createSupplier(tx, org.id, body.change);
            workspace = await overview(tx, org.id, creating ? undefined : body.filter, body.itemFilter);
            return editing || savingItem ? myOrganizations(tx,user.id) : visible;
          }
          await savePersonal(tx, org.id, body.change);
          return myOrganizations(tx, user.id);
        });
        return reply({account:{ id:user.id, email:user.email, organizations }, workspace});
      } finally { await close(); }
    } catch (error) {
      if (error instanceof Error && error.message === "INVALID_ORDER" && ["procurement","kraljic","erpBreakdown","supplierComparison"].includes(body.action))
        return reply({},400);
      if (error instanceof Error && error.message === "ACTIVE_CONTACTS")
        return reply({issue:"activeContactsBlock"}, 409);
      if (error instanceof Error && error.message === "ARCHIVED_LOCATION")
        return reply({issue:"restoreLocationFirst"}, 409);
      if (error instanceof Error && error.message === "STALE_ENTRY")
        return reply({issue:"entryConflict"}, 409);
      if (error instanceof Error && error.message === "INVALID_SOURCE")
        return reply({issue:"invalidSource"},400);
      if (error instanceof Error && error.message === "STALE_SOURCE")
        return reply({issue:"staleSource"},409);
      if (error instanceof Error && error.message === "SITE_EXISTS")
        return reply({issue:"siteExists"},409);
      if (error instanceof Error && error.message === "INVALID_ITEM")
        return reply({issue:"invalidItem"}, 400);
      if (error instanceof Error && error.message === "DUPLICATE_ITEM")
        return reply({issue:"duplicateItem"}, 409);
      if (error instanceof Error && error.message === "STALE_ITEM")
        return reply({issue:"itemConflict"}, 409);
      if(body.action==="segment"&&(error as {code?:string}).code==="40001")return reply({issue:"segmentConflict"},409);
      if(error instanceof Error&&error.message==="TREE_TARGET")return reply({issue:"treeTarget"},409);
      if(error instanceof Error&&error.message==="LAST_ADMIN")return reply({issue:"lastAdmin"},409);
      if (error instanceof Error && error.message === "INVALID_SEGMENT")
        return reply({issue:"invalidSegment"}, 400);
      if (error instanceof Error && error.message === "DUPLICATE_SEGMENT")
        return reply({issue:"duplicateSegment"}, 409);
      if (error instanceof Error && error.message === "STALE_SEGMENT")
        return reply({issue:"segmentConflict"}, 409);
      if (error instanceof Error && error.message === "PROFILE_CONFLICT") return reply({},409);
      if(body.action==="partners"&&((error instanceof Error&&error.message==="INVALID_TEAMS")||
        ((error as {code?:string})?.code==="23514"&&String((error as {constraint_name?:string}).constraint_name).includes("teams_url"))))
        return reply({issue:"invalidTeams"},400);
      if (error instanceof Error && error.message === "INVALID_ENTRY")
        return reply({issue:"invalidEntry"}, 400);
      if (error instanceof Error && error.message === "DUPLICATE_ENTRY")
        return reply({issue:"duplicateEntry"}, 409);
      if (error instanceof Error && error.message === "STALE_SUPPLIER")
        return reply({issue:"supplierConflict"}, 409);
      if (error instanceof Error && error.message === "DUPLICATE_SUPPLIER")
        return reply({issue:"duplicateSupplier"}, 409);
      if (error instanceof Error && error.message === "INVALID_SUPPLIER")
        return reply({issue:"invalidSupplier"}, 400);
      if (error instanceof Error && error.message === "NO_RECORD")
        return reply({issue:"noRecord"}, 404);
      if (error instanceof Error && error.message === "DENIED")
        return reply({issue:"authUnverified"}, 403);
      return reply({account:{ id:user.id, email:user.email, organizations:[] }, issue:"orgUnavailable"}, 503);
    }
  } catch {
    return reply({issue:"authUnverified"}, 503);
  }
}
