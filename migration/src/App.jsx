import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Button, Glass, SearchField, SidebarProvider, Sidebar, SidebarHeader, SidebarContent,
  SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarMenu,
  SidebarMenuItem, SidebarMenuButton, SidebarTrigger, SidebarInset, Toolbar, ToolbarTitle, SegmentedControl
} from "glisse";

const cfg = window.SUPABASE_CONFIG || {};
const supabase = cfg.url && cfg.anonKey ? createClient(cfg.url, cfg.anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;
const articleCover = a => `${import.meta.env.BASE_URL}images/articles/${["tv","audio","smart","product","marketing","sales","market","competitor","general"].includes(a.category) ? a.category : "general"}.svg`;
const categories = {
  tv:"تلویزیون و نمایشگر", audio:"صوت و آکوستیک", smart:"اکوسیستم هوشمند",
  product:"مدیریت محصول", marketing:"بازاریابی و برند", sales:"فروش و خرده‌فروشی",
  market:"هوشمندی بازار", competitor:"دانشنامه رقبا", general:"مبانی و دانش عمومی"
};
const nav = [
  { title:"فضای دانش", items:[["home","خانه","⌂"],["insights","داشبوردها و گزارش‌ها","◫"],["knowledge","دانشنامه تخصصی","▤"],["documents","مرکز اسناد","▧"],["admin","مدیریت کاربران","⚙"]] }
];
const fmtFa = v => v==null?"—":Number(v).toLocaleString("fa-IR",{maximumFractionDigits:0});
const faDate = v => v ? new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium"}).format(new Date(v)) : "—";
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"")+"-"+Date.now().toString(36);

function Auth({ onSignedIn }) {
  const [mode,setMode]=useState("login"), [email,setEmail]=useState(""), [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState(""), [message,setMessage]=useState(""), [busy,setBusy]=useState(false);
  useEffect(()=>{ if(!supabase){setMessage("تنظیمات اتصال پایگاه داده در دسترس نیست.");return;}
    const authHash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const authQuery = new URLSearchParams(location.search);
    const authType = authHash.get("type") || authQuery.get("type");
    // Invite and recovery links are single-use credentials. Keep either flow on
    // the password-setup screen, regardless of whether Supabase returns a hash or PKCE code.
    const recovering = authType === "invite" || authType === "recovery" ||
      authQuery.has("code");
    if(recovering) setMode("recovery");
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="PASSWORD_RECOVERY") setMode("recovery");
      if(event==="SIGNED_IN" && session?.user && !recovering) onSignedIn(session.user);
    });
    supabase.auth.getSession().then(({data})=>{if(data.session && !recovering)onSignedIn(data.session.user)});
    return ()=>subscription.unsubscribe();
  },[]);
  const submit=async e=>{
    e.preventDefault(); if(!supabase)return; setBusy(true);setMessage("");
    try {
      if(mode==="login"){const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error)throw error;}
      else if(mode==="forgot"){const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;setMessage("اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی ارسال می‌شود.");}
      else {if(password.length<8)throw new Error("رمز عبور باید حداقل ۸ کاراکتر باشد.");if(password!==confirm)throw new Error("تکرار رمز عبور مطابقت ندارد.");const {error}=await supabase.auth.updateUser({password});if(error)throw error;await supabase.auth.signOut();setMode("login");setPassword("");setConfirm("");setMessage("رمز عبور تغییر کرد؛ اکنون وارد شوید.");}
    } catch(err){setMessage(err.message==="Invalid login credentials"?"ایمیل یا رمز عبور صحیح نیست.":err.message);}
    finally{setBusy(false)}
  };
  return <div className="auth-layout"><div className="auth-visual"><div className="brand-mark">AV<span>+</span></div><div className="eyebrow">ENTERPRISE KNOWLEDGE PLATFORM</div><h1>دانش سازمانی،<br/><em>تصمیم بهتر.</em></h1><p>مرکز یکپارچه دانش تخصصی، مستندات و هوشمندی کسب‌وکار صوتی، تصویری و مارکتینگ.</p><div className="auth-tags"><span>دانشنامه تخصصی</span><span>هوشمندی کسب‌وکار</span><span>مرکز اسناد</span></div></div>
  <div className="auth-side"><Glass className="auth-card"><div className="eyebrow">WORKSPACE ACCESS</div><h2>{mode==="recovery"?"تعیین رمز عبور جدید":mode==="forgot"?"بازیابی رمز عبور":"به فضای کاری خوش آمدید"}</h2><p>{mode==="recovery"?"رمز عبور جدید خود را ثبت کنید.":"برای ورود از ایمیل سازمانی و رمز عبور استفاده کنید."}</p>
  <form onSubmit={submit}><label>ایمیل سازمانی</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={mode==="recovery"} placeholder="name@company.com"/>
  {mode!=="forgot"&&<><label>رمز عبور {mode==="recovery"?"جدید":""}</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/></>}
  {mode==="recovery"&&<><label>تکرار رمز عبور</label><input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={8}/></>}
  <Button variant="filled" type="submit" loading={busy}>{mode==="login"?"ورود به پرتال":mode==="forgot"?"ارسال لینک بازیابی":"ثبت رمز جدید"}</Button></form>
  {message&&<p className="auth-message">{message}</p>}
  {mode==="login"?<button className="text-link" onClick={()=>setMode("forgot")}>رمز عبور را فراموش کرده‌اید؟</button>:<button className="text-link" onClick={()=>{setMode("login");setMessage("")}}>بازگشت به ورود</button>}
  <small className="security-note">اتصال امن · دسترسی بر اساس مجوز سازمانی</small></Glass></div></div>
}

function App() {
  const [user,setUser]=useState(null),[profile,setProfile]=useState(null),[active,setActive]=useState("home"),[mobileNavOpen,setMobileNavOpen]=useState(false);
  const [theme,setTheme]=useState(()=>localStorage.getItem("av-theme-preference")||"dark");
  const resolvedTheme=theme==="auto"?(window.matchMedia?.("(prefers-color-scheme: dark)").matches?"dark":"light"):theme;
  const [articles,setArticles]=useState([]),[dashboards,setDashboards]=useState([]),[documents,setDocuments]=useState([]),[users,setUsers]=useState([]);
  const [supplyLines,setSupplyLines]=useState([]),[supplyHistory,setSupplyHistory]=useState([]),[supplyMedia,setSupplyMedia]=useState([]),[supplyLoading,setSupplyLoading]=useState(false),[supplyError,setSupplyError]=useState("");
  const [priceSummary,setPriceSummary]=useState({products:0,brands:0,prices:0,average:null,loading:false,error:""});
  const [query,setQuery]=useState(""),[scope,setScope]=useState("all"),[modal,setModal]=useState(null),[toast,setToast]=useState("");
  const [loading,setLoading]=useState(false),[error,setError]=useState("");
  const role=profile?.role||"learner", isAdmin=role==="admin", isStaff=["admin","instructor"].includes(role);
  const canViewSupplyChain=isAdmin||profile?.can_view_supply_chain===true||profile?.can_manage_supply_chain===true;
  const canManageSupplyChain=isAdmin||profile?.can_manage_supply_chain===true;
  const notify=msg=>{setToast(msg);window.setTimeout(()=>setToast(""),3600)};
  const load=useCallback(async u=>{
    if(!supabase||!u)return;setLoading(true);setError("");
    try{
      const [{data:p,error:pe},{data:a,error:ae},{data:d,error:de},{data:docs,error:de2}]=await Promise.all([
        (async()=>{let result=await supabase.from("profiles").select("display_name,job_title,department,avatar_url,theme_preference,role,can_view_supply_chain,can_manage_supply_chain,can_upload_price_index").eq("id",u.id).maybeSingle();if(result.error)result=await supabase.from("profiles").select("display_name,role,can_view_supply_chain,can_manage_supply_chain,can_upload_price_index").eq("id",u.id).maybeSingle();return result;})(),
        (()=>{let q=supabase.from("articles").select("*");return q.order("created_at",{ascending:false})})(),
        supabase.from("dashboards").select("id,title,description,category,layout_config,is_published,confidentiality,updated_at").order("updated_at",{ascending:false}),
        supabase.from("documents").select("id,title,description,file_name,file_path,mime_type,category,created_at").eq("status","published").order("created_at",{ascending:false})
      ]);
      if(pe)throw pe;if(ae)throw ae;
      setProfile(p||{display_name:u.email?.split("@")[0],role:"learner"});
      if(p?.theme_preference){setTheme(p.theme_preference);localStorage.setItem("av-theme-preference",p.theme_preference);}
      setArticles((a||[]).filter(x=>["admin","instructor"].includes(p?.role)||x.status==="published"));
      if(de){console.warn(de.message);setDashboards([])}else setDashboards((d||[]).filter(x=>(p?.role==="admin"||x.is_published)&&(p?.role==="admin"||x.confidentiality!=="restricted")));
      if(de2)console.warn(de2.message);setDocuments(docs||[]);
    }catch(e){setError(e.message||"بارگذاری اطلاعات ناموفق بود.");}
    finally{setLoading(false)}
  },[]);
  useEffect(()=>{if(user)load(user)},[user,load]);
  useEffect(()=>{const media=window.matchMedia?.("(prefers-color-scheme: dark)");const apply=()=>{const actual=theme==="auto"?(media?.matches?"dark":"light"):theme;document.documentElement.dataset.theme=actual;document.querySelectorAll(".price-intelligence-detail iframe").forEach(frame=>frame.contentWindow?.postMessage({type:"av-theme",theme:actual},location.origin));};apply();media?.addEventListener?.("change",apply);return()=>media?.removeEventListener?.("change",apply);},[theme]);
  const changeTheme=async value=>{setTheme(value);localStorage.setItem("av-theme-preference",value);if(user){const {error}=await supabase.from("profiles").update({theme_preference:value}).eq("id",user.id);if(error)notify("حالت نمایش در این دستگاه اعمال شد؛ برای ذخیره دائمی، ابتدا مهاجرت پایگاه داده را اجرا کنید.");}};
  const uploadMedia=async(file,folder)=>{if(!file)throw new Error("فایلی انتخاب نشده است.");if(!["image/png","image/jpeg","image/webp","image/gif"].includes(file.type))throw new Error("فرمت تصویر باید PNG، JPG، WEBP یا GIF باشد.");if(file.size>5*1024*1024)throw new Error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");const path=user.id+"/"+folder+"/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"-");const {error}=await supabase.storage.from("portal-media").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;return supabase.storage.from("portal-media").getPublicUrl(path).data.publicUrl;};
  const saveProfile=async form=>{const patch={display_name:form.display_name.trim(),job_title:form.job_title.trim(),department:form.department.trim(),avatar_url:form.avatar_url||null,theme_preference:form.theme_preference};const {error}=await supabase.from("profiles").update(patch).eq("id",user.id);if(error)throw error;setProfile(p=>({...p,...patch}));await changeTheme(form.theme_preference);notify("پروفایل و تنظیمات ذخیره شد.");};
  const logout=async()=>{await supabase?.auth.signOut();setUser(null);setProfile(null);setArticles([]);setDashboards([]);setDocuments([]);setActive("home")};
  const refresh=()=>load(user);
  const visibleArticles=useMemo(()=>articles.filter(a=>(scope==="all"||a.category===scope)&&[a.title,a.summary,a.content_md].join(" ").toLowerCase().includes(query.toLowerCase())),[articles,scope,query]);
  const openArticle=a=>setModal({type:"article",item:a});
  const saveArticle=async payload=>{
    const {id,...rest}=payload;let result;
    if(id)result=await supabase.from("articles").update({...rest,updated_at:new Date().toISOString()}).eq("id",id);
    else result=await supabase.from("articles").insert({...rest,slug:slug(rest.title),status:"draft",author_id:user.id});
    if(result.error)throw result.error;setModal(null);await refresh();notify("مقاله ذخیره شد.");
  };
  const statusArticle=async(a,status)=>{
    const patch={status};if(status==="published"){patch.published_at=new Date().toISOString();patch.reviewer_id=user.id;patch.reviewed_at=new Date().toISOString();}
    const {error}=await supabase.from("articles").update(patch).eq("id",a.id);if(error)return notify(error.message);
    setModal(null);await refresh();notify(status==="published"?"مقاله منتشر شد.":"مقاله برای بازبینی ارسال شد.");
  };
  const downloadDoc=async d=>{const {data,error}=await supabase.storage.from("portal-documents").createSignedUrl(d.file_path,60);if(error)return notify(error.message);window.open(data.signedUrl,"_blank","noopener");};
  const uploadDoc=async form=>{
    const file=form.file;if(!file)throw new Error("فایلی انتخاب نشده است.");
    const path=user.id+"/"+crypto.randomUUID()+"-"+file.name;
    const {error:up}=await supabase.storage.from("portal-documents").upload(path,file,{upsert:false});if(up)throw up;
    const {error}=await supabase.from("documents").insert({title:form.title,description:form.description,file_name:file.name,file_path:path,mime_type:file.type,category:form.category||"general",status:"published",owner_id:user.id});
    if(error){await supabase.storage.from("portal-documents").remove([path]);throw error;}
    setModal(null);await refresh();notify("سند بارگذاری شد.");
  };
  const loadUsers=async()=>{
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{action:"list"}});
    if(error)throw error;if(data?.error)throw new Error(data.error);setUsers(data.users||[]);
  };
  const saveRole=async(id,roleValue)=>{
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{action:"set_role",user_id:id,role:roleValue}});
    if(error)throw error;if(data?.error)throw new Error(data.error);await loadUsers();notify("نقش کاربر به‌روزرسانی شد.");
  };
  const deleteUser=async(id,email)=>{
    if(!window.confirm("حذف دائمی حساب کاربری «"+email+"»؟ این عملیات قابل بازگشت نیست."))return;
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{action:"delete",user_id:id}});
    if(error){
      let detail="";
      try{const response=error.context;if(response&&typeof response.json==="function"){const payload=await response.json();detail=payload?.error||payload?.message||"";}}catch{}
      throw new Error(detail||error.message||"حذف کاربر ناموفق بود.");
    }
    if(data?.error)throw new Error(data.error);
    await loadUsers();notify("حساب کاربری حذف شد.");
  };
  const resetUserPassword=async(id,password)=>{
    const {data,error}=await supabase.functions.invoke("admin-users",{
      body:{action:"reset_password",user_id:id,password}
    });
    if(error){
      let detail="";
      try{const response=error.context;if(response&&typeof response.json==="function"){const payload=await response.json();detail=payload?.error||payload?.message||"";}}catch{}
      throw new Error(detail||error.message||"بازنشانی رمز عبور ناموفق بود.");
    }
    if(data?.error)throw new Error(data.error);
    setModal(null);
    notify("رمز عبور کاربر با موفقیت بازنشانی شد. رمز جدید را از مسیر امن به خود کاربر اعلام کنید.");
  };
  const invite=async form=>{
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{
      action:"invite",email:form.email,
      can_view_supply_chain:!!form.can_view_supply_chain,
      can_manage_supply_chain:!!form.can_manage_supply_chain,
      can_upload_price_index:!!form.can_upload_price_index
    }});
    if(error){
      // Edge Function HTTP errors carry the useful JSON response in error.context.
      let detail = "";
      try {
        const response = error.context;
        if(response && typeof response.json === "function") {
          const payload = await response.json();
          detail = payload?.error || payload?.message || "";
        }
      } catch {}
      throw new Error(detail || error.message || "ارسال دعوت‌نامه ناموفق بود.");
    }
    if(data?.error)throw new Error(data.error);
    await loadUsers();setModal(null);notify("دعوت‌نامه ارسال شد.");
  };
  const saveSupplyPermissions=async(id,canView,canManage,canUploadPriceIndex)=>{
    if(canManage&&!canView)throw new Error("مجوز مدیریت پایپ مستلزم مجوز مشاهده است.");
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{
      action:"set_permissions",user_id:id,
      can_view_supply_chain:canView,
      can_manage_supply_chain:canManage,
      can_upload_price_index:canUploadPriceIndex
    }});
    if(error)throw error;if(data?.error)throw new Error(data.error);
    await loadUsers();notify("مجوزهای کاربر ذخیره شد.");
  };
  const loadSupply=useCallback(async()=>{
    if(!supabase||!canViewSupplyChain)return;
    setSupplyLoading(true);setSupplyError("");
    try{
      const [{data:lines,error:le},{data:history,error:he}]=await Promise.all([
        supabase.from("supply_order_lines").select("id,model_code,product_name,brand,supplier_name,order_reference,order_group,order_date,quantity,source_status,stage,shipment_id,shipment_reference,origin_location,current_location,destination_location,created_at,updated_at").order("updated_at",{ascending:false}),
        supabase.from("supply_status_history").select("id,order_line_id,from_stage,to_stage,note,changed_at,changed_by").order("changed_at",{ascending:false}).limit(80)
      ]);
      if(le)throw le;if(he)throw he;
      setSupplyLines(lines||[]);setSupplyHistory(history||[]);const {data:media,error:me}=await supabase.from("supply_chain_media").select("slot,title,file_path,public_url,updated_at");if(me){console.warn("Supply-chain media is not configured yet:",me.message);setSupplyMedia([])}else setSupplyMedia(media||[]);
    }catch(e){setSupplyError(e.message||"دریافت اطلاعات زنجیره تأمین ناموفق بود.");}
    finally{setSupplyLoading(false)}
  },[canViewSupplyChain]);
  useEffect(()=>{if((active==="home"||active==="insights"||active==="supply-chain")&&canViewSupplyChain)loadSupply()},[active,canViewSupplyChain,loadSupply]);
  useEffect(()=>{if(!["home","insights"].includes(active)||!supabase)return;let live=true;setPriceSummary(p=>({...p,loading:true,error:""}));Promise.all([supabase.from("price_products").select("id,brand_id").eq("active",true),supabase.from("price_brands").select("id"),supabase.from("price_entries").select("amount")]).then(([p,b,e])=>{if(!live)return;const err=p.error||b.error||e.error;if(err){setPriceSummary(x=>({...x,loading:false,error:err.message}));return;}const amounts=(e.data||[]).map(x=>Number(x.amount)).filter(Number.isFinite);setPriceSummary({products:(p.data||[]).length,brands:(b.data||[]).length,prices:amounts.length,average:amounts.length?amounts.reduce((a,v)=>a+v,0)/amounts.length:null,loading:false,error:""});}).catch(err=>{if(live)setPriceSummary(x=>({...x,loading:false,error:err.message||"خطا در دریافت خلاصه قیمت‌ها"}))});return()=>{live=false}},[active,user]);
  const addSupplyLine=async form=>{
    if(!canManageSupplyChain)throw new Error("مجوز ثبت اطلاعات ندارید.");
    const payload={model_code:form.model_code.trim(),product_name:form.product_name.trim(),brand:form.brand.trim()||null,supplier_name:form.supplier_name.trim()||null,order_reference:form.order_reference.trim()||null,order_group:form.order_group.trim()||null,order_date:form.order_date||null,quantity:Number(form.quantity),source_status:form.source_status.trim()||form.stage,stage:form.stage,shipment_reference:form.shipment_reference.trim()||null,origin_location:form.origin_location.trim()||null,current_location:form.current_location.trim()||null,destination_location:form.destination_location.trim()||null,created_by:user.id};
    const {error}=await supabase.from("supply_order_lines").insert(payload);
    if(error)throw error;
    await loadSupply();notify("ردیف سفارش ثبت شد.");
  };
  const importSupplyRows=async rows=>{
    if(!canManageSupplyChain)throw new Error("مجوز ورود اطلاعات ندارید.");
    if(!rows.length)throw new Error("هیچ ردیف معتبری در فایل پیدا نشد.");
    for(let i=0;i<rows.length;i+=100){
      const {error}=await supabase.from("supply_order_lines").insert(rows.slice(i,i+100).map(row=>({...row,created_by:user.id})));
      if(error)throw error;
    }
    await loadSupply();notify(rows.length.toLocaleString("fa-IR")+" ردیف از فایل وارد شد.");
  };
  const uploadSupplyImage=async(slot,file)=>{
    if(!canManageSupplyChain)throw new Error("مجوز مدیریت تصاویر زنجیره تأمین ندارید.");
    if(!file)throw new Error("فایلی انتخاب نشده است.");
    if(!["image/webp","image/jpeg","image/png"].includes(file.type))throw new Error("فرمت مجاز تصویر WEBP، JPG یا PNG است.");
    if(file.size>5*1024*1024)throw new Error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");
    const ext=file.type==="image/webp"?"webp":file.type==="image/png"?"png":"jpg";
    const path=user.id+"/supply-chain/"+slot+"-"+crypto.randomUUID()+"."+ext;
    const {error:up}=await supabase.storage.from("portal-media").upload(path,file,{upsert:false,contentType:file.type});if(up)throw up;
    const publicUrl=supabase.storage.from("portal-media").getPublicUrl(path).data.publicUrl;
    const previous=supplyMedia.find(x=>x.slot===slot)?.file_path;
    const {error}=await supabase.from("supply_chain_media").upsert({slot,title:SUPPLY_MEDIA_SLOTS.find(x=>x.id===slot)?.label||slot,file_path:path,public_url:publicUrl,uploaded_by:user.id,updated_at:new Date().toISOString()},{onConflict:"slot"});
    if(error){await supabase.storage.from("portal-media").remove([path]);throw error;}
    if(previous&&previous!==path)await supabase.storage.from("portal-media").remove([previous]);
    await loadSupply();notify("تصویر بخش زنجیره تأمین به‌روزرسانی شد.");
  };
  const changeSupplyStage=async(line,nextStage,note="")=>{
    if(!canManageSupplyChain)throw new Error("مجوز تغییر مرحله ندارید.");
    if(line.stage===nextStage)return;
    const {error}=await supabase.from("supply_order_lines").update({stage:nextStage,updated_at:new Date().toISOString()}).eq("id",line.id);
    if(error)throw error;
    await loadSupply();notify("مرحله سفارش به‌روزرسانی شد.");
  };
  const createDashboard=async f=>{
    const {error}=await supabase.from("dashboards").insert({title:f.title,slug:slug(f.title),description:f.description,category:f.category,confidentiality:f.confidentiality,layout_config:{widgets:f.widgets},is_published:f.published,owner_id:user.id});
    if(error)throw error;setModal(null);await refresh();notify("داشبورد ساخته شد.");
  };

  const syncEmbeddedTheme=e=>e.currentTarget.contentWindow?.postMessage({type:"av-theme",theme:resolvedTheme},location.origin);
  useEffect(()=>{const frame=document.querySelector(".price-intelligence-detail iframe");frame?.contentWindow?.postMessage({type:"av-theme",theme:resolvedTheme},location.origin)},[resolvedTheme,active]);
  if(!user)return <Auth onSignedIn={setUser}/>;
  const navClick=async key=>{if(key==="supply-chain"&&!canViewSupplyChain){notify("دسترسی مشاهده کنترل‌تاور برای حساب شما فعال نیست.");return;}setActive(key);setMobileNavOpen(false);setQuery("");if(key==="admin"&&isAdmin){try{await loadUsers()}catch(e){notify(e.message)}}};
  const editorModal=(article=null)=><ArticleEditor article={article} onSave={saveArticle} onClose={()=>setModal(null)} onUploadImage={file=>uploadMedia(file,"articles")}/>;
  const articleReader=a=><div className="reader"><img className="reader-cover" src={articleCover(a)} alt="" /><span className="topic-tag">{categories[a.category]||a.category}</span><h2>{a.title}</h2><p className="muted">{a.summary}</p><div className="reader-content">{/<[a-z][^>]*>/i.test(a.content_md||"")?<div dangerouslySetInnerHTML={{__html:sanitizeRichHtml(a.content_md)}}/>:<ReactMarkdown remarkPlugins={[remarkGfm]}>{a.content_md||"محتوایی ثبت نشده است."}</ReactMarkdown>}</div><div className="muted">آخرین به‌روزرسانی: {faDate(a.updated_at)}</div><div className="actions">
    {isStaff&&(isAdmin||(a.author_id===user.id&&["draft","review"].includes(a.status)))&&<Button onClick={()=>setModal({type:"edit",item:a})}>ویرایش</Button>}
    {isAdmin&&a.status!=="published"&&<Button variant="filled" onClick={()=>statusArticle(a,"published")}>انتشار</Button>}
    {!isAdmin&&role==="instructor"&&a.author_id===user.id&&a.status==="draft"&&<Button variant="filled" onClick={()=>statusArticle(a,"review")}>ارسال برای بازبینی</Button>}
  </div></div>;
  const section=()=>{
    if(active==="knowledge")return <><div className="section-head"><div><div className="eyebrow">KNOWLEDGE LIBRARY</div><h2>دانشنامه تخصصی</h2><p>مقالات تاییدشده و دانش در حال تدوین</p></div>{isStaff&&<Button variant="filled" onClick={()=>setModal({type:"new"})}>＋ مقاله جدید</Button>}</div><div className="filter-row"><SearchField aria-label="جست‌وجو در مقالات" placeholder="جست‌وجو در عنوان و متن..." value={query} onValueChange={setQuery}/><nav className="category-nav" aria-label="دسته‌بندی مقالات"><button type="button" className={scope==="all"?"active":""} aria-pressed={scope==="all"} onClick={()=>setScope("all")}>همه</button>{Object.entries(categories).map(([key,label])=><button type="button" key={key} className={scope===key?"active":""} aria-pressed={scope===key} onClick={()=>setScope(key)}>{label}</button>)}</nav></div><div className="article-grid">{visibleArticles.map(a=><Glass key={a.id} className="article-card" interactive onClick={()=>openArticle(a)}><img className="article-cover" src={articleCover(a)} alt="" loading="lazy"/><span className="topic-tag">{categories[a.category]||a.category}</span><h3>{a.title}</h3><p>{a.summary||"برای مطالعه مقاله وارد شوید."}</p><div className="card-meta">{a.status!=="published"&&<span className="draft-tag">{a.status==="review"?"در انتظار بازبینی":"پیش‌نویس"}</span>}<span>{faDate(a.updated_at)}</span></div></Glass>)}</div>{!visibleArticles.length&&<Empty text="مقاله‌ای مطابق جست‌وجو پیدا نشد."/ >}</>;
    if(active==="insights")return <><div className="section-head"><div><div className="eyebrow">BUSINESS INTELLIGENCE</div><h2>داشبوردها و گزارش‌ها</h2><p>خلاصه مدیریتی گزارش‌ها؛ برای مشاهده جزئیات وارد هر داشبورد شوید.</p></div>{isAdmin&&<Button variant="filled" onClick={()=>setModal({type:"dashboard"})}>＋ داشبورد جدید</Button>}</div><div className="article-grid"><Glass className="article-card" interactive onClick={()=>setActive("market-intelligence")}><span className="topic-tag">MARKET PRICE MONITORING</span><h3>پایش قیمت بازار</h3><p>رصد قیمت تلویزیون، صوتی، مانیتور و محصولات دیجیتال در بازار؛ مشاهده وضعیت رقبا، تغییرات قیمت و روند بازار در یک نمای تحلیلی.</p><div className="card-meta"><span>پایش بازار و رقبا</span><span>ورود به داشبورد ←</span></div></Glass><Glass className="article-card" interactive onClick={()=>setActive("apple-comparison")}><span className="topic-tag">APPLE-TO-APPLE COMPARISON</span><h3>مقایسه محصولات</h3><p>مقایسه مدل‌به‌مدل محصولات از نظر مشخصات فنی، فناوری، امکانات و قیمت برای ارزیابی جایگاه رقابتی و تصمیم‌گیری محصول.</p><div className="card-meta"><span>مقایسه فنی و قیمتی</span><span>ورود به ابزار مقایسه ←</span></div></Glass><Glass className="price-summary-card" interactive onClick={()=>setActive("price-intelligence")}><div className="price-summary-top"><span>TV MARKET INTELLIGENCE</span><b>↗</b></div><h3>هوشمندی قیمت تلویزیون</h3><p>تحلیل قیمت‌های شرکت و بازار، مقایسه برندها، ترکیب فناوری و تاریخچه تغییرات قیمت.</p><div className="price-summary-kpis"><div><b>{priceSummary.loading?"…":fmtFa(priceSummary.products)}</b><small>مدل فعال</small></div><div><b>{priceSummary.loading?"…":fmtFa(priceSummary.brands)}</b><small>برند</small></div><div><b>{priceSummary.loading?"…":fmtFa(priceSummary.prices)}</b><small>قیمت ثبت‌شده</small></div></div><div className="price-summary-foot">{priceSummary.error?"خطا در دریافت خلاصه":priceSummary.prices?"مشاهده داشبورد کامل و تحلیل‌ها ←":"هنوز داده‌ای وارد نشده؛ برای بارگذاری فایل اکسل وارد داشبورد شوید ←"}</div></Glass>
      {canViewSupplyChain&&<Glass className="supply-report-card" interactive onClick={()=>navClick("supply-chain")}>
        <div className="supply-report-top"><span>OPERATIONAL REPORT · TV & AV</span><b>↗</b></div>
        <h3>گزارش زنجیره تأمین</h3>
        <p>نمای یکپارچه سفارش‌ها، برنامه تولید، بارگیری، حمل، گمرک و تحویل؛ همراه با جزئیات هر ردیف سفارش و تاریخچه تغییر وضعیت.</p>
        <div className="supply-report-kpis">
          <div><b>{supplyLoading?"…":supplyLines.length.toLocaleString("fa-IR")}</b><small>ردیف سفارش</small></div>
          <div><b>{supplyLoading?"…":supplyLines.reduce((n,x)=>n+(Number(x.quantity)||0),0).toLocaleString("fa-IR")}</b><small>تعداد دستگاه</small></div>
          <div><b>{supplyLoading?"…":new Set(supplyLines.map(x=>x.model_code).filter(Boolean)).size.toLocaleString("fa-IR")}</b><small>کد مدل یکتا</small></div>
        </div>
        <span className="supply-report-link">ورود به گزارش کامل و کنترل‌تاور ←</span>
      </Glass>}
      {dashboards.map(d=><Glass key={d.id} className="article-card"><span className="topic-tag">{categories[d.category]||"داشبورد مدیریتی"}</span><h3>{d.title}</h3><p>{d.description}</p><div className="widget-grid">{(d.layout_config?.widgets||[]).map((w,i)=><div className="widget" key={i}><small>{w.title}</small><strong>{w.type==="note"?"یادداشت":w.value||"—"}</strong><p>{w.note}</p></div>)}</div><small className="muted">{faDate(d.updated_at)}</small></Glass>)}
    </div>{!dashboards.length&&!canViewSupplyChain&&<Empty text="هنوز گزارشی برای نمایش در سطح دسترسی این حساب منتشر نشده است."/ >}</>;
    if(active==="price-intelligence")return <section className="price-intelligence-embed price-intelligence-detail"><div className="price-intelligence-overlay-head"><Button onClick={()=>setActive("insights")}>← بازگشت به داشبوردها</Button><span>TV MARKET INTELLIGENCE</span><select className="theme-select embedded-theme-select" aria-label="حالت نمایش" value={theme} onChange={e=>changeTheme(e.target.value)}><option value="dark">تاریک</option><option value="light">روشن</option><option value="auto">خودکار</option></select></div><iframe title="داشبورد کامل هوشمندی قیمت تلویزیون" src={`${import.meta.env.BASE_URL}price-intelligence.html`} loading="eager" referrerPolicy="same-origin" allow="fullscreen" allowFullScreen onLoad={syncEmbeddedTheme}/></section>; 
    if(active==="market-intelligence")return <section className="price-intelligence-embed price-intelligence-detail"><div className="price-intelligence-overlay-head"><Button onClick={()=>setActive("insights")}>← بازگشت به داشبوردها</Button><span>AV MARKET PRICE INTELLIGENCE</span><select className="theme-select embedded-theme-select" aria-label="حالت نمایش" value={theme} onChange={e=>changeTheme(e.target.value)}><option value="dark">تاریک</option><option value="light">روشن</option><option value="auto">خودکار</option></select></div><iframe title="پایش قیمت بازار محصولات صوتی تصویری و دیجیتال" src={`${import.meta.env.BASE_URL}market-intelligence.html`} loading="eager" referrerPolicy="same-origin" onLoad={syncEmbeddedTheme}/></section>;
    if(active==="apple-comparison")return <section className="price-intelligence-embed price-intelligence-detail"><div className="price-intelligence-overlay-head"><Button onClick={()=>setActive("insights")}>← بازگشت به داشبوردها</Button><span>APPLE-TO-APPLE PRODUCT COMPARISON</span><select className="theme-select embedded-theme-select" aria-label="حالت نمایش" value={theme} onChange={e=>changeTheme(e.target.value)}><option value="dark">تاریک</option><option value="light">روشن</option><option value="auto">خودکار</option></select></div><iframe title="مقایسه فنی و قیمتی محصولات" src={`${import.meta.env.BASE_URL}apple-comparison.html`} loading="eager" referrerPolicy="same-origin" onLoad={syncEmbeddedTheme}/></section>; 
    if(active==="supply-chain")return canViewSupplyChain?<SupplyChainDashboard lines={supplyLines} history={supplyHistory} media={supplyMedia} loading={supplyLoading} error={supplyError} canManage={canManageSupplyChain} onRefresh={loadSupply} onAdd={addSupplyLine} onImport={importSupplyRows} onStage={changeSupplyStage} onUploadImage={uploadSupplyImage}/>:<Empty text="دسترسی مشاهده این بخش برای حساب شما فعال نیست."/>;
    if(active==="profile")return <ProfileSettings profile={profile||{}} user={user} theme={theme} onThemeChange={changeTheme} onSave={saveProfile} onUploadAvatar={file=>uploadMedia(file,"avatars")}/>;
    if(active==="documents")return <><div className="section-head"><div><div className="eyebrow">DOCUMENT CENTER</div><h2>مرکز اسناد</h2><p>فایل‌ها و مستندات سازمانی</p></div>{isStaff&&<Button variant="filled" onClick={()=>setModal({type:"upload"})}>＋ بارگذاری سند</Button>}</div><div className="document-list">{documents.map(d=><Glass className="document-row" key={d.id}><div><b>{d.title}</b><small>{d.file_name} · {faDate(d.created_at)}</small></div><Button onClick={()=>downloadDoc(d)}>{d.mime_type==="text/html"||/\\.html?$/i.test(d.file_name)?"مشاهده تعاملی":"دریافت فایل"}</Button></Glass>)}</div>{!documents.length&&<Empty text="سندی برای نمایش وجود ندارد."/ >}</>;
    if(active==="admin"&&isAdmin)return <><div className="section-head"><div><div className="eyebrow">ADMINISTRATION</div><h2>مدیریت کاربران</h2><p>دعوت کاربر و تعیین سطح دسترسی</p></div><Button variant="filled" onClick={()=>setModal({type:"invite"})}>＋ دعوت کاربر</Button></div><div className="table-wrap"><table><thead><tr><th>نام</th><th>ایمیل</th><th>نقش</th><th>وضعیت</th><th>آخرین ورود</th><th>مجوز مشاهده پایپ</th><th>مجوز مدیریت پایپ</th><th>بارگذاری لیست قیمت</th><th>ذخیره نقش</th><th>ذخیره مجوزها</th><th>عملیات</th></tr></thead><tbody>{users.map(u=><UserRow key={u.id} user={u} current={user.id} onSave={saveRole} onPermissionsSave={saveSupplyPermissions} onDelete={deleteUser} onResetPassword={u=>setModal({type:"reset-password",item:u})}/>)}</tbody></table></div>{!users.length&&<Empty text="کاربری برای نمایش وجود ندارد."/ >}</>;
    const stageGroups = [
      {label:"تولید",keys:["production_plan","in_production","production_complete"],icon:"🏭"},
      {label:"بارگیری",keys:["origin_yard"],icon:"📦"},
      {label:"حمل زمینی",keys:["inland_transport"],icon:"🚚"},
      {label:"بندر",keys:["iran_port"],icon:"⚓"},
      {label:"حمل دریایی",keys:["on_board","in_transit"],icon:"🚢"},
      {label:"گمرک",keys:["customs"],icon:"🏗"},
      {label:"آزادسازی",keys:["released"],icon:"🛃"},
      {label:"تحویل نهایی",keys:["delivered"],icon:"🏁"}
    ];
    const qtyFor = keys => supplyLines.filter(x=>keys.includes(x.stage)).reduce((n,x)=>n+(Number(x.quantity)||0),0);
    const countFor = keys => supplyLines.filter(x=>keys.includes(x.stage)).length;
    const inTransit = countFor(["on_board","in_transit"]);
    const activeShipments = supplyLines.length;
    const totalModels = new Set(supplyLines.map(x=>x.model_code).filter(Boolean)).size;
    const statusTotal = stageGroups.reduce((n,g)=>n+countFor(g.keys),0);
    const donutParts = stageGroups.map((g,i)=>({ ...g, value:countFor(g.keys), color:["#3678ff","#ed9844","#19b6a8","#8d78f5","#48c68c","#e56d8e","#46a9d8","#8b9bb1"][i]})).filter(x=>x.value>0);
    let donutCursor=0;
    const donutGradient = donutParts.length ? "conic-gradient("+donutParts.map(x=>{const a=donutCursor;donutCursor+=x.value/statusTotal*100;return x.color+" "+a+"% "+donutCursor+"%"}).join(",")+")" : "conic-gradient(#20374f 0% 100%)";
    return <div className="av-home">
      <header className="av-topbar">
        <div className="av-search"><input className="av-search-input" type="text" aria-label="جست‌وجو در مقالات" placeholder="جست‌وجو در مقالات..." value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){setScope("all");setActive("knowledge");setMobileNavOpen(false)}}}/><button type="button" onClick={()=>{setScope("all");setActive("knowledge");setMobileNavOpen(false)}} aria-label="نمایش نتایج جست‌وجو"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg></button></div>
        <div className="av-user"><button type="button" className="av-notice" aria-label="اعلان‌ها" onClick={()=>notify("در حال حاضر اعلان جدیدی ثبت نشده است.")}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></button><button className="av-user-copy av-profile-link" onClick={()=>navClick("profile")}><b>{profile?.display_name||user.email}</b><small>{profile?.job_title||(isAdmin?"مدیر پرتال":role==="instructor"?"مدرس":"کاربر سازمانی")}</small></button><button type="button" className="av-avatar" aria-label="ورود به پروفایل" title="پروفایل" onClick={()=>navClick("profile")}>{profile?.avatar_url?<img src={profile.avatar_url} alt="تصویر پروفایل"/>:(profile?.display_name||"AV").slice(0,1)}</button><select className="theme-select" aria-label="حالت نمایش" value={theme} onChange={e=>changeTheme(e.target.value)}><option value="dark">حالت تاریک</option><option value="light">حالت روشن</option><option value="auto">خودکار</option></select></div>
      </header>
      <section className="av-hero">
        <div className="av-hero-copy"><span className="av-eyebrow">AV INTELLIGENCE · PRODUCT & BUSINESS</span><h1>مرکز دانش و هوشمندی <em>محصولات</em></h1><p>یک دید، یک کنترل، یک تصمیم بهتر</p><button className="av-primary" onClick={()=>navClick("insights")}>مشاهده داشبوردها <span>←</span></button></div>
        <div className="av-harbor" aria-hidden="true"/>
      </section>
      <section className="av-market-panel">
        <div className="av-market-copy"><span className="av-eyebrow">TV MARKET INTELLIGENCE</span><h2>نبض بازار و رصد قیمت تلویزیون</h2><p>پایش قیمت شرکت و بازار، مقایسه جایگاه برندها و رصد تغییرات رقبا در یک نمای مدیریتی.</p><button onClick={()=>navClick("price-intelligence")}>ورود به داشبورد هوشمندی قیمت <span>←</span></button></div>
        <div className="av-market-metrics">
          <div><b>{priceSummary.loading?"…":fmtFa(priceSummary.products)}</b><small>مدل فعال</small></div>
          <div><b>{priceSummary.loading?"…":fmtFa(priceSummary.brands)}</b><small>برند تحت رصد</small></div>
          <div><b>{priceSummary.loading?"…":fmtFa(priceSummary.prices)}</b><small>قیمت ثبت‌شده</small></div>
          <div><b>{priceSummary.loading?"…":priceSummary.average==null?"—":fmtFa(priceSummary.average)}</b><small>میانگین قیمت (ریال)</small></div>
        </div>
      </section>
      <section className="av-kpis">
        <article className="av-kpi kpi-blue"><span className="kpi-icon">▤</span><div><b>{articles.length.toLocaleString("fa-IR")}</b><small>مقاله و دانش فنی</small></div><span className="kpi-spark">⌁⌁⌁</span></article>
        <article className="av-kpi kpi-purple"><span className="kpi-icon">⬡</span><div><b>{totalModels.toLocaleString("fa-IR")}</b><small>مدل محصول ثبت‌شده</small></div><span className="kpi-spark">⌁⌁⌁</span></article>
        <article className="av-kpi kpi-orange"><span className="kpi-icon">🚢</span><div><b>{inTransit.toLocaleString("fa-IR")}</b><small>محموله در مسیر</small></div><span className="kpi-spark">⌁⌁⌁</span></article>
        <article className="av-kpi kpi-green"><span className="kpi-icon">✓</span><div><b>{documents.length.toLocaleString("fa-IR")}</b><small>سند منتشرشده</small></div><span className="kpi-spark">⌁⌁⌁</span></article>
      </section>
      <section className="av-main-grid">
        <div className="av-route-panel">
          <div className="av-panel-head"><div><h2>زنجیره تأمین در یک نگاه</h2><span className="av-live"><i/> داده ثبت‌شده</span></div><button onClick={()=>navClick("supply-chain")}>مشاهده جزئیات ←</button></div>
          {!canViewSupplyChain ? <div className="av-no-access">برای مشاهده اطلاعات زنجیره تأمین، دسترسی سازمانی لازم است.</div> :
          <div className="av-route">
            {stageGroups.map((g,i)=><div className={"av-route-step "+(countFor(g.keys)>0?"has-data":"")} key={g.label}><span className="av-route-art">{g.icon}</span><b>{g.label}</b><small>{qtyFor(g.keys).toLocaleString("fa-IR")}</small></div>)}
          </div>}
          <div className="av-route-foot"><span>مقادیر بر اساس ردیف‌های ثبت‌شده در سامانه</span><b>{activeShipments.toLocaleString("fa-IR")} ردیف سفارش</b></div>
        </div>
        <aside className="av-status-panel">
          <div className="av-panel-head"><h2>وضعیت محموله‌ها</h2><span className="av-cube">⬡</span></div>
          <div className="av-donut-wrap"><div className="av-donut" style={{background:donutGradient}}><div><b>{activeShipments.toLocaleString("fa-IR")}</b><small>ردیف سفارش</small></div></div></div>
          <div className="av-legend">{donutParts.slice(0,4).map(x=><div key={x.label}><i style={{background:x.color}}/><span>{x.label}</span><b>{x.value.toLocaleString("fa-IR")}</b></div>)}{!donutParts.length&&<small>هنوز داده‌ای ثبت نشده است.</small>}</div>
        </aside>
      </section>
      <section className="av-bottom-grid">
        <div className="av-updates-panel">
          <div className="av-panel-head"><h2>آخرین مقالات ثبت‌شده</h2><button onClick={()=>navClick("knowledge")}>مشاهده همه ←</button></div>
          {articles.filter(a=>a.status!=="archived").slice(0,3).map((a,i)=><button className="av-update" key={a.id} onClick={()=>openArticle(a)}><i className={"update-dot dot-"+i}/><span><b>{a.title}</b><small>{categories[a.category]||"دانش تخصصی"} · ثبت: {faDate(a.created_at||a.updated_at)}</small></span><em>←</em></button>)}
          {!articles.filter(a=>a.status!=="archived").length&&<div className="av-empty">هنوز مقاله‌ای ثبت نشده است.</div>}
        </div>
        <div className="av-analysis-panel">
          <div className="av-panel-head"><h2>ترکیب وضعیت سفارش‌ها</h2><span>بر اساس داده واقعی</span></div>
          <div className="av-bars">{stageGroups.slice(0,6).map((g,i)=>{const v=countFor(g.keys);const pct=statusTotal?Math.round(v/statusTotal*100):0;return <div className="av-bar-row" key={g.label}><span>{g.label}</span><div><i style={{width:pct+"%"}}/></div><b>{v.toLocaleString("fa-IR")}</b></div>})}</div>
          <small className="av-data-note">توزیع ردیف‌های سفارش در مراحل ثبت‌شده</small>
        </div>
        <div className="av-assistant-panel">
          <div className="av-robot" aria-hidden="true"><div className="robot-head"><i/><i/><b/></div><div className="robot-body"><i/></div><span className="robot-arm arm-a"/><span className="robot-arm arm-b"/></div>
          <div><span className="av-eyebrow">PRODUCT ROADMAP · NOT LIVE YET</span><h2>دستیار دانش و کسب‌وکار AV</h2><p>هدف: پاسخ مستند از دانشنامه و اسناد، تحلیل گزارش‌ها و کمک به تصمیم‌گیری. این قابلیت هنوز فعال نشده است.</p><button onClick={()=>setModal({type:"assistant-roadmap"})}>مشاهده نقشه راه <span>←</span></button></div>
        </div>
      </section>
    </div>;
  };
  return <><div className="app-frame" dir="rtl" data-theme={resolvedTheme}><SidebarProvider defaultOpen><Sidebar className="desktop-sidebar" side="start" collapsible="icon"><SidebarHeader><div className="brand"><div className="brand-mark">AV<span>+</span></div><div><strong>AV INTELLIGENCE</strong><small>KNOWLEDGE WORKSPACE</small></div></div></SidebarHeader><SidebarContent>{nav.map(g=><SidebarGroup key={g.title}><SidebarGroupLabel>{g.title}</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>{g.items.filter(([k])=>k!=="admin"||isAdmin).filter(([k])=>k!=="supply-chain"||canViewSupplyChain).map(([k,label,icon])=><SidebarMenuItem key={k}><SidebarMenuButton isActive={active===k} tooltip={label} onClick={()=>navClick(k)}><span className="nav-icon">{icon}</span><span>{label}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></SidebarGroup>)}</SidebarContent><SidebarFooter><div className="sidebar-foot"><span className="status-dot"/> {profile?.display_name||user.email}</div><Button onClick={logout}>خروج از حساب</Button></SidebarFooter></Sidebar><SidebarInset><div className={"workspace "+(active==="home"?"home-workspace":"")}><div className="mobile-nav-bar"><button className="mobile-menu-trigger" onClick={()=>setMobileNavOpen(v=>!v)} aria-expanded={mobileNavOpen}><span>☰</span> فهرست بخش‌ها <b>{mobileNavOpen?"×":"⌄"}</b></button><strong>AV INTELLIGENCE</strong></div>{mobileNavOpen&&<><button className="mobile-nav-backdrop" aria-label="بستن منو" onClick={()=>setMobileNavOpen(false)}/><nav className="mobile-nav-drawer" aria-label="منوی اصلی">{nav.map(g=><section key={g.title}><small>{g.title}</small>{g.items.filter(([k])=>k!=="admin"||isAdmin).filter(([k])=>k!=="supply-chain"||canViewSupplyChain).map(([k,label,icon])=><button key={k} className={active===k?"active":""} onClick={()=>navClick(k)}><span>{icon}</span>{label}</button>)}</section>)}<button className="mobile-logout" onClick={logout}>خروج از حساب</button></nav></>}<Toolbar aria-label="نوار ابزار پرتال" items={[<SidebarTrigger key="sidebar-trigger" aria-label="باز و بسته کردن منوی کناری"/>, <ToolbarTitle key="title" title={active==="home"?"داشبورد من":nav.flatMap(g=>g.items).find(x=>x[0]===active)?.[1]||"فضای کاری"} subtitle={profile?.display_name||user.email}/>, "spacer",<select key="theme" className="theme-select toolbar-theme" aria-label="حالت نمایش" value={theme} onChange={e=>changeTheme(e.target.value)}><option value="dark">تاریک</option><option value="light">روشن</option><option value="auto">خودکار</option></select>,<button type="button" key="profile" className="toolbar-profile" aria-label="پروفایل کاربر" onClick={()=>navClick("profile")}><span className="toolbar-avatar">{profile?.avatar_url?<img src={profile.avatar_url} alt=""/>:(profile?.display_name||"AV").slice(0,1)}</span><span>پروفایل</span></button>,active!=="home"?<div className="toolbar-search" key="search"><SearchField aria-label="جست‌وجو در مقالات" placeholder="جست‌وجو در مقالات..." value={query} onValueChange={setQuery}/></div>:null]}/><main className="main-content">{error&&<div className="error-banner">{error}</div>}{loading&&<div className="loading-line">در حال دریافت اطلاعات…</div>}{section()}<footer className="page-footer">ساخته‌شده با <span aria-label="عشق">❤️</span> توسط محمد صادقی کاجی</footer></main></div></SidebarInset></SidebarProvider></div>
  {toast&&<div className="toast">{toast}</div>}
  {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><Glass className="modal-panel"><div className="modal-head"><h2>{modal.type==="article"?"مطالعه مقاله":modal.type==="new"?"مقاله جدید":modal.type==="edit"?"ویرایش مقاله":modal.type==="upload"?"بارگذاری سند":modal.type==="invite"?"دعوت کاربر":modal.type==="reset-password"?"بازنشانی رمز عبور کاربر":modal.type==="assistant-roadmap"?"نقشه راه دستیار هوشمند AV":"ساخت داشبورد"}</h2><button onClick={()=>setModal(null)}>✕</button></div>
    {modal.type==="article"?articleReader(modal.item):modal.type==="new"||modal.type==="edit"?editorModal(modal.item):modal.type==="upload"?<UploadForm onSave={uploadDoc}/>:modal.type==="invite"?<InviteForm onSave={invite}/>:modal.type==="reset-password"?<ResetPasswordForm user={modal.item} onSave={password=>resetUserPassword(modal.item.id,password)}/>:modal.type==="assistant-roadmap"?<AssistantRoadmap/>:<DashboardForm onSave={createDashboard}/>}
  </Glass></div>}</>;
}


const SUPPLY_STAGES=[
 {id:"awaiting_action",label:"اقدام‌نشده",raw:"No Action"},
 {id:"production_plan",label:"در برنامه تولید",raw:"On Production Plan"},
 {id:"in_production",label:"در حال تولید",raw:""},
 {id:"production_complete",label:"تولید تکمیل‌شده",raw:""},
 {id:"origin_yard",label:"محوطه مبدأ (CY)",raw:"CY"},
 {id:"on_board",label:"بارگیری روی کشتی",raw:""},
 {id:"in_transit",label:"در حال حمل",raw:"In way"},
 {id:"iran_port",label:"بندر ایران",raw:""},
 {id:"customs",label:"گمرک",raw:"Customs"},
 {id:"released",label:"ترخیص‌شده",raw:""},
 {id:"inland_transport",label:"حمل داخلی",raw:""},
 {id:"delivered",label:"تحویل مقصد",raw:""}
];
const SUPPLY_MEDIA_SLOTS=[
 {id:"port",label:"بندر و پایانه کانتینری",hint:"کشتی، جرثقیل و کانتینر"},
 {id:"sea",label:"حمل دریایی",hint:"نمای واقعی کشتی کانتینری در مسیر"},
 {id:"air",label:"حمل هوایی",hint:"هواپیمای باری و عملیات بارگیری"},
 {id:"inland",label:"حمل زمینی",hint:"کامیون و تریلر در مسیر"},
 {id:"warehouse",label:"انبار و تحویل",hint:"انبار مدرن و لیفتراک"},
 {id:"production",label:"تولید و کارخانه",hint:"خط تولید صنعتی و مونتاژ"},
 {id:"customs",label:"گمرک و ترخیص",hint:"پایانه و عملیات ترخیص"}
];
const stageLabel=id=>SUPPLY_STAGES.find(s=>s.id===id)?.label||id||"نامشخص";

function parseSupplyDelimited(text){
 const first=(text.split(/\r?\n/)[0]||"");
 const delimiter=first.includes("\t")?"\t":",";
 const rows=[];let row=[],cell="",quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i],next=text[i+1];
  if(ch==='"'&&quoted&&next==='"'){cell+='"';i++;continue;}
  if(ch==='"'){quoted=!quoted;continue;}
  if(ch===delimiter&&!quoted){row.push(cell.trim());cell="";continue;}
  if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&next==="\n")i++;row.push(cell.trim());if(row.some(v=>v!==""))rows.push(row);row=[];cell="";continue;}
  cell+=ch;
 }
 row.push(cell.trim());if(row.some(v=>v!==""))rows.push(row);
 if(rows.length<2)throw new Error("فایل باید یک سطر عنوان و حداقل یک ردیف داده داشته باشد.");
 const norm=v=>String(v||"").toLowerCase().replace(/[\s_\-\/]+/g,"").replace(/[()]/g,"");
 const headers=rows[0].map(norm);
 const col=terms=>headers.findIndex(h=>terms.some(t=>h.includes(t)));
 const ix={
  model:col(["codemodel","modelcode","model"]),
  product:col(["productfamily","productname","productgroup","product"]),
  group:col(["groupsales","salesgroup","group"]),
  brand:col(["brand"]),
  supplier:col(["supplier","vendor"]),
  date:col(["orderdate","date"]),
  reference:col(["mainorder","orderreference","orderno","orderid"]),
  quantity:col(["requiredquantity","quantity","qty"]),
  status:col(["status","stage"]),
  shipment:col(["shipmentreference","shipmentref","shipment"]),
  origin:col(["originlocation","origin","loadingport","portofloading"]),
  current:col(["currentlocation","current","currentposition"]),
  destination:col(["destinationlocation","destination","dischargeport","portofdischarge"])
 };
 if(ix.model<0||ix.quantity<0||ix.status<0)throw new Error("ستون‌های ضروری Code Model، Required Quantity و Status در فایل پیدا نشد.");
 const digits=v=>String(v||"").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٬,]/g,"").trim();
 const stageFor=v=>{const x=String(v||"").trim().toLowerCase();if(x==="no action")return "awaiting_action";if(x==="on production plan"||x==="production plan")return "production_plan";if(x==="in production")return "in_production";if(x==="production complete"||x==="production completed")return "production_complete";if(x==="cy"||x==="container yard")return "origin_yard";if(x==="on board"||x==="loaded on vessel")return "on_board";if(x==="in way"||x==="in transit")return "in_transit";if(x==="iran port"||x==="port iran")return "iran_port";if(x==="customs")return "customs";if(x==="released"||x==="customs released")return "released";if(x==="inland transport")return "inland_transport";if(x==="delivered")return "delivered";throw new Error("وضعیت منبع در فایل شناخته نشد: "+v);};
 return rows.slice(1).map(r=>{
  const raw=r[ix.status]||"";
  const q=Number(digits(r[ix.quantity]));
  const model=r[ix.model]||"";
  if(!model||!Number.isInteger(q)||q<=0)return null;
  const product=ix.product>=0?r[ix.product]:"";
  return {model_code:model,product_name:product||model,brand:ix.brand>=0?r[ix.brand]||null:null,supplier_name:ix.supplier>=0?r[ix.supplier]||null:null,order_reference:ix.reference>=0?r[ix.reference]||null:null,order_group:ix.group>=0?r[ix.group]||null:product||null,order_date:ix.date>=0&&/^\d{4}-\d{2}-\d{2}$/.test(r[ix.date]||"")?r[ix.date]:null,quantity:q,source_status:raw,stage:stageFor(raw),shipment_reference:ix.shipment>=0?r[ix.shipment]||null:null,origin_location:ix.origin>=0?r[ix.origin]||null:null,current_location:ix.current>=0?r[ix.current]||null:null,destination_location:ix.destination>=0?r[ix.destination]||null:null};
 }).filter(Boolean);
}

const SUPPLY_BASELINE={asOf:"۱۴۰۵/۰۹/۲۳",lines:43,units:202080,stages:[
 {id:"awaiting_action",label:"No Action",lines:17,units:59000,share:"29.2%"},
 {id:"production_plan",label:"On Production Plan",lines:13,units:52000,share:"25.7%"},
 {id:"origin_yard",label:"CY",lines:4,units:31000,share:"15.3%"},
 {id:"in_transit",label:"In way",lines:8,units:59000,share:"29.2%"},
 {id:"customs",label:"Customs",lines:1,units:1080,share:"0.5%"}
]};
function SupplyChainDashboard({lines,history,media,loading,error,canManage,onRefresh,onAdd,onImport,onStage,onUploadImage}){
 const [filter,setFilter]=useState("all"),[query,setQuery]=useState(""),[showForm,setShowForm]=useState(false),[saving,setSaving]=useState(false),[formError,setFormError]=useState("");
 const mediaBySlot=Object.fromEntries((media||[]).map(x=>[x.slot,x]));
 const usingBaseline=lines.length===0;
 const totalLines=usingBaseline?SUPPLY_BASELINE.lines:lines.length;
 const totalQty=usingBaseline?SUPPLY_BASELINE.units:lines.reduce((n,x)=>n+Number(x.quantity||0),0);
 const count=id=>usingBaseline?(SUPPLY_BASELINE.stages.find(x=>x.id===id)?.lines||0):lines.filter(x=>x.stage===id).length;
 const qty=id=>usingBaseline?(SUPPLY_BASELINE.stages.find(x=>x.id===id)?.units||0):lines.filter(x=>x.stage===id).reduce((n,x)=>n+Number(x.quantity||0),0);
 const active=usingBaseline?SUPPLY_BASELINE.lines-(SUPPLY_BASELINE.stages.find(x=>x.id==="awaiting_action")?.lines||0):(lines.filter(x=>!["awaiting_action","delivered"].includes(x.stage)).length);
 const filtered=lines.filter(x=>(filter==="all"||x.stage===filter)&&[x.model_code,x.product_name,x.brand,x.supplier_name,x.order_reference].join(" ").toLowerCase().includes(query.toLowerCase()));
 const submit=async e=>{e.preventDefault();setSaving(true);setFormError("");try{const fd=new FormData(e.currentTarget);await onAdd(Object.fromEntries(fd.entries()));setShowForm(false)}catch(e){setFormError(e.message)}finally{setSaving(false)}};
 return <div className="supply-page">
  <div className="supply-hero" style={mediaBySlot.port?.public_url?{backgroundImage:`linear-gradient(90deg,rgba(5,16,30,.94),rgba(7,22,39,.72) 58%,rgba(7,22,39,.35)),url("${mediaBySlot.port.public_url}")`}:undefined}><div><div className="eyebrow">AV INTELLIGENCE · SUPPLY CHAIN CONTROL TOWER</div><h1>کنترل‌تاور <em>زنجیره تأمین</em></h1><p>دید یکپارچه از سفارش تا تحویل؛ وضعیت‌ها، نقاط توقف و اقدام‌های بعدی در یک نگاه.</p><div className="supply-meta"><span className={usingBaseline?"snapshot-dot":"live-dot"}/>{usingBaseline?"نمایش مبنای اطلاعات ثبت‌شده در ۲۳ آذر ۱۴۰۵":"داده عملیاتی · "+lines.length.toLocaleString("fa-IR")+" ردیف"}</div></div><div className="supply-hero-mark"><span>SC</span><small>CONTROL<br/>TOWER</small></div></div>
  {error&&<div className="error-banner">{error}</div>}
  <div className="supply-toolbar"><div><div className="eyebrow">OPERATIONAL OVERVIEW</div><h2>نمای کلی عملیات</h2></div><div className="supply-actions"><button className="supply-ghost" onClick={onRefresh}>↻ به‌روزرسانی</button>{canManage&&<><label className="supply-import-button">ورود فایل CSV<input type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const rows=parseSupplyDelimited(await file.text());if(window.confirm(rows.length.toLocaleString("fa-IR")+" ردیف شناسایی شد. وارد پایگاه داده شود؟"))await onImport(rows)}catch(err){alert(err.message)}finally{e.target.value=""}}}/></label><button className="supply-primary" onClick={()=>setShowForm(v=>!v)}>＋ ثبت ردیف سفارش</button></>}</div></div>
  {loading&&<div className="loading-line">در حال دریافت داده‌های زنجیره تأمین…</div>}
  {canManage&&<section className="supply-media-manager"><div className="supply-panel-head"><div><div className="eyebrow">VISUAL ASSETS</div><h3>تصاویر واقعی زنجیره تأمین</h3><p className="supply-muted">تصاویر این بخش برای همه کاربران مجاز نمایش داده می‌شوند. بارگذاری جدید، تصویر قبلی همان جایگاه را جایگزین می‌کند.</p></div><span className="supply-media-spec">1920 × 1080 · WEBP / JPG</span></div><div className="supply-media-grid">{SUPPLY_MEDIA_SLOTS.map(slot=><label className="supply-media-slot" key={slot.id}><div><b>{slot.label}</b><small>{slot.hint}</small></div>{mediaBySlot[slot.id]?.public_url?<img src={mediaBySlot[slot.id].public_url} alt={slot.label}/>:<span className="supply-media-placeholder">تصویری بارگذاری نشده</span>}<span className="supply-media-action">{mediaBySlot[slot.id]?"جایگزینی تصویر":"بارگذاری تصویر"}<input type="file" accept=".webp,.jpg,.jpeg,.png,image/webp,image/jpeg,image/png" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{await onUploadImage(slot.id,file)}catch(err){alert(err.message||"بارگذاری تصویر ناموفق بود.")}finally{e.target.value=""}}}/></span></label>)}</div></section>}
  <div className="supply-kpis">
   <div className="supply-kpi"><small>کل ردیف سفارش</small><strong>{totalLines.toLocaleString("fa-IR")}</strong><span>Order lines</span></div>
   <div className="supply-kpi"><small>کل تعداد سفارش</small><strong>{totalQty.toLocaleString("fa-IR")}</strong><span>Units</span></div>
   <div className="supply-kpi"><small>در جریان زنجیره</small><strong>{active.toLocaleString("fa-IR")}</strong><span>ردیف فعال</span></div>
   <div className="supply-kpi"><small>تحویل‌شده</small><strong>{count("delivered").toLocaleString("fa-IR")}</strong><span>Delivered</span></div>
  </div>
  <SupplyRoute lines={lines} baseline={usingBaseline}/>
  <ModelStageFinder lines={lines}/>
  {usingBaseline&&<div className="supply-baseline"><div className="supply-baseline-head"><div><div className="eyebrow">SOURCE DATA</div><h3>مبنای فعلی داشبورد</h3><p>۴۳ ردیف اطلاعات اولیه؛ اعداد تجمیعی بر اساس داده‌ای که قبلاً ارائه شده است.</p></div><div className="baseline-total"><strong>{SUPPLY_BASELINE.units.toLocaleString("fa-IR")}</strong><small>واحد · {SUPPLY_BASELINE.lines.toLocaleString("fa-IR")} ردیف</small></div></div><div className="baseline-grid">{SUPPLY_BASELINE.stages.map(x=><div className="baseline-item" key={x.id}><span>{x.label}</span><b>{x.units.toLocaleString("fa-IR")}</b><small>{x.lines.toLocaleString("fa-IR")} ردیف · {x.share}</small></div>)}</div></div>}
  <div className="supply-panel shipment-overview"><div className="supply-panel-head"><div><div className="eyebrow">SHIPMENT OPERATIONS</div><h3>نمای عملیاتی محموله‌ها</h3><p className="supply-muted">هر کارت یک محموله یا گروه سفارش مرتبط است؛ برای دیدن جزئیات، کارت را باز کنید.</p></div><span className="route-legend"><i/> وضعیت ثبت‌شده</span></div>
   {usingBaseline?<div className="shipment-data-empty"><b>جزئیات محموله‌ها در پایگاه داده ثبت نشده است.</b><p>اطلاعات مبنا فقط جمع‌های کل و وضعیت‌های تجمیعی را دارد؛ از آن نمی‌توان کد مدل، برند، تعداد هر محموله یا محل آن را استخراج کرد. برای نمایش کارت‌های واقعی، ردیف‌های تفکیکی باید وارد شوند.</p></div>:<div className="shipment-grid">{Object.values(lines.reduce((acc,line)=>{const key=line.shipment_reference||line.shipment_id||line.id;const k=String(key);if(!acc[k])acc[k]={key:k,reference:line.shipment_reference||line.order_reference||"بدون شماره محموله",items:[]};acc[k].items.push(line);return acc;},{})).map((ship,i)=><ShipmentCard key={ship.key} shipment={ship} index={i} onStage={onStage} canManage={canManage} media={mediaBySlot}/>)}</div>}
   <div className="route-foot"><span>{usingBaseline?"تجمیع مبنای اولیه · ۴۳ ردیف":"هر کارت بر اساس شناسه محموله؛ ردیف بدون شناسه جداگانه نمایش داده می‌شود"}</span><span>«در حال حمل» فقط وضعیت عملیاتی است؛ موقعیت‌یابی یا رهگیری انجام نمی‌شود.</span></div>
  </div>
  {showForm&&<div className="supply-panel supply-form-panel"><div className="supply-panel-head"><div><div className="eyebrow">NEW ORDER LINE</div><h3>ثبت ردیف سفارش جدید</h3></div><button className="supply-ghost" onClick={()=>setShowForm(false)}>بستن ×</button></div>
   <form className="supply-form" onSubmit={submit}>
    <label>کد مدل<input name="model_code" required placeholder="مثلاً مدل محصول"/></label>
    <label>نام محصول<input name="product_name" required placeholder="نام محصول"/></label>
    <label>برند<input name="brand" placeholder="برند"/></label>
    <label>تأمین‌کننده<input name="supplier_name" placeholder="در صورت نامشخص خالی بگذارید"/></label>
    <label>شماره سفارش<input name="order_reference" placeholder="شماره یا مرجع سفارش"/></label>
    <label>شناسه محموله<input name="shipment_reference" placeholder="شماره محموله / کانتینر"/></label>
    <label>مبدأ / بندر بارگیری<input name="origin_location" placeholder="مثلاً بندر مبدأ"/></label>
    <label>موقعیت فعلی اعلام‌شده<input name="current_location" placeholder="مثلاً بندرعباس / دریا / گمرک"/></label>
    <label>مقصد نهایی<input name="destination_location" placeholder="مثلاً انبار مرکزی"/></label>
    <label>گروه محصول<input name="order_group" placeholder="گروه"/></label>
    <label>تاریخ سفارش<input name="order_date" type="date"/></label>
    <label>تعداد<input name="quantity" type="number" min="1" step="1" required placeholder="تعداد"/></label>
    <label>مرحله فعلی<select name="stage" defaultValue="awaiting_action">{SUPPLY_STAGES.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <label>وضعیت خام منبع<input name="source_status" placeholder="مثلاً CY / In way / Customs"/></label>
    {formError&&<p className="form-error">{formError}</p>}<div className="actions"><button className="supply-primary" disabled={saving}>{saving?"در حال ذخیره…":"ذخیره ردیف سفارش"}</button></div>
   </form>
  </div>}
  <div className="supply-panel"><div className="supply-panel-head"><div><div className="eyebrow">ORDER REGISTER</div><h3>دفتر ثبت سفارش‌ها</h3></div><div className="supply-register-tools"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="جست‌وجوی مدل، برند، تأمین‌کننده…"/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">همه مراحل</option>{SUPPLY_STAGES.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></div></div>
   <div className="table-wrap supply-table-wrap"><table className="supply-table"><thead><tr><th>کد مدل</th><th>محصول</th><th>برند</th><th>تأمین‌کننده</th><th>مرجع سفارش</th><th>تعداد</th><th>مرحله عملیاتی</th><th>وضعیت منبع</th></tr></thead><tbody>{filtered.map(line=><tr key={line.id}><td dir="ltr">{line.model_code}</td><td>{line.product_name}</td><td>{line.brand||"—"}</td><td>{line.supplier_name||<span className="data-warning">نامشخص</span>}</td><td>{line.order_reference||"—"}</td><td className="qty-cell">{Number(line.quantity).toLocaleString("fa-IR")}</td><td>{canManage?<select className="stage-select" value={line.stage} onChange={async e=>{try{await onStage(line,e.target.value)}catch(err){alert(err.message)}}}>{SUPPLY_STAGES.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select>:<span className="stage-pill">{stageLabel(line.stage)}</span>}</td><td><span className="raw-status">{line.source_status||"—"}</span></td></tr>)}</tbody></table>{!filtered.length&&<Empty text={lines.length?"ردیفی با این فیلتر پیدا نشد.":"جزئیات ردیفی در این بخش در دسترس نیست؛ نمای شماتیک و شاخص‌های تجمیعی بر اساس اطلاعات اولیه نمایش داده شده‌اند."}/>}</div>
  </div>
  <div className="supply-panel"><div className="supply-panel-head"><div><div className="eyebrow">RECENT MOVEMENTS</div><h3>آخرین تغییر وضعیت‌ها</h3></div></div>
   <div className="supply-history">{history.slice(0,12).map(h=><div className="history-item" key={h.id}><span className="history-node"/><div><b>{lines.find(l=>l.id===h.order_line_id)?.model_code||"ردیف سفارش"}</b><p>{h.from_stage?stageLabel(h.from_stage)+" ← ":""}{stageLabel(h.to_stage)} {h.note?"· "+h.note:""}</p><small>{new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(h.changed_at))}</small></div></div>)}{!history.length&&<Empty text="تاریخچه تغییرات پس از ثبت و به‌روزرسانی سفارش‌ها نمایش داده می‌شود."/ >}</div>
  </div>
  <div className="supply-disclaimer">نمایش مرحله «در حال حمل» صرفاً بیان وضعیت اعلام‌شده سفارش است و به معنی ردیابی موقعیت محموله یا کشتی نیست.</div>
 </div>;
}


function ModelStageFinder({lines}){
 const [term,setTerm]=useState("");
 const q=term.trim().toLowerCase();
 const matches=q?lines.filter(x=>[x.model_code,x.product_name,x.brand,x.order_reference,x.shipment_reference].filter(Boolean).join(" ").toLowerCase().includes(q)): [];
 return <section className="model-stage-finder">
  <div className="model-finder-head"><div><div className="eyebrow">MODEL-LEVEL OPERATIONAL STATUS</div><h3>وضعیت عملیاتی به تفکیک مدل</h3><p>کد مدل را جست‌وجو کن تا مرحله فعلی آن روی مسیر عملیات مشخص شود.</p></div>
   <div className="model-finder-search"><span>⌕</span><input value={term} onChange={e=>setTerm(e.target.value)} placeholder="مثلاً DM5000 یا کد مدل…" aria-label="جست‌وجوی کد مدل"/></div>
  </div>
  {!q?<div className="model-finder-empty"><b>جست‌وجوی مدل</b><span>برای مشاهده مرحله دقیق هر محصول، کد مدل را وارد کن.</span></div>:
   !matches.length?<div className="model-finder-empty model-not-found"><b>برای «{term}» رکورد تفصیلی پیدا نشد.</b><span>{lines.length?"این کد در ردیف‌های ثبت‌شده وجود ندارد.":"هنوز ردیف تفصیلی محموله‌ها وارد پایگاه داده نشده؛ بنابراین مرحله DM5000 یا هر مدل دیگری قابل تأیید نیست."}</span></div>:
   <div className="model-result-list">{matches.map((line,i)=>{const activeIndex=SUPPLY_STAGES.findIndex(s=>s.id===line.stage);const activeStage=SUPPLY_STAGES[activeIndex];return <article className="model-result" key={line.id||i}>
    <div className="model-result-top"><div><small>{line.brand||"برند ثبت نشده"} · {line.product_name||"محصول"}</small><b dir="ltr">{line.model_code||"بدون کد مدل"}</b></div><div className="model-current"><small>مرحله فعلی</small><strong>{activeStage?.label||"وضعیت نامشخص"}</strong></div></div>
    <div className="model-route" aria-label="مسیر عملیاتی مدل">{SUPPLY_STAGES.map((stage,index)=><div key={stage.id} className={"model-route-step "+(index<activeIndex?"passed":index===activeIndex?"current":"pending")}><span className="model-route-node"><i/></span><small>{stage.label}</small></div>)}</div>
    <div className="model-result-meta"><span>تعداد: <b>{Number(line.quantity||0).toLocaleString("fa-IR")}</b></span><span>مبدأ: <b>{line.origin_location||"ثبت نشده"}</b></span><span>موقعیت اعلام‌شده: <b>{line.current_location||"ثبت نشده"}</b></span><span>مقصد: <b>{line.destination_location||"ثبت نشده"}</b></span></div>
   </article>})}</div>}
 </section>;
}

function SupplyRoute({lines,baseline}){
 const known=baseline?SUPPLY_BASELINE.stages:SUPPLY_STAGES.map(s=>({id:s.id,lines:lines.filter(x=>x.stage===s.id).length,units:lines.filter(x=>x.stage===s.id).reduce((n,x)=>n+Number(x.quantity||0),0)}));
 const stages=SUPPLY_STAGES.map(s=>{const x=known.find(v=>v.id===s.id);return {...s,reported:!!x,count:x?.lines??0,units:x?.units??0}});
 return <section className="supply-route-panel">
  <div className="supply-panel-head"><div><div className="eyebrow">END-TO-END PROCESS</div><h3>نقشه مراحل زنجیره تأمین</h3><p className="supply-muted">نمای شماتیک مسیر سفارش از برنامه‌ریزی تا تحویل</p></div><span className="route-legend"><i/> مرحله دارای داده</span></div>
  <div className="supply-route-scroll"><div className="supply-route">{stages.map((s,i)=><div className={"route-stop "+(s.reported?"has-data":"no-data")} key={s.id}>
   <span className="route-no">{String(i+1).padStart(2,"0")}</span><span className="route-node"><i/></span><b>{s.label}</b>
   <strong>{s.reported?s.count.toLocaleString("fa-IR"):"—"}</strong><small>{s.reported?s.units.toLocaleString("fa-IR")+" واحد":"داده ثبت نشده"}</small>
  </div>)}</div></div>
  <div className="route-foot"><span>{baseline?"مبنای تجمیعی · ۲۳ آذر ۱۴۰۵":"بر اساس ردیف‌های ثبت‌شده در سامانه"}</span><span>انیمیشن مسیر صرفاً شماتیک است و نشان‌دهنده موقعیت یا حرکت واقعی محموله نیست.</span></div>
 </section>;
}

function ShipmentCard({shipment,index,onStage,canManage,media}){
 const [open,setOpen]=useState(false);
 const items=shipment.items||[];
 const stages=[...new Set(items.map(x=>x.stage))];
 const stage=stages.length===1?SUPPLY_STAGES.find(x=>x.id===stages[0]):null;
 const photoSlot=stage?.id==="in_transit"||stage?.id==="on_board"?"sea":stage?.id==="origin_yard"||stage?.id==="iran_port"?"port":stage?.id==="in_production"||stage?.id==="production_complete"?"production":stage?.id==="customs"||stage?.id==="released"?"customs":stage?.id==="inland_transport"?"inland":stage?.id==="delivered"?"warehouse":"port";
 const photo=media?.[photoSlot]?.public_url;
 const total=items.reduce((n,x)=>n+Number(x.quantity||0),0);
 const brands=[...new Set(items.map(x=>x.brand).filter(Boolean))];
 const models=[...new Set(items.map(x=>x.model_code).filter(Boolean))];
 const location=[...new Set(items.map(x=>x.current_location).filter(Boolean))];
 const origins=[...new Set(items.map(x=>x.origin_location).filter(Boolean))];
 const destinations=[...new Set(items.map(x=>x.destination_location).filter(Boolean))];
 return <article className={"shipment-card"+(open?" expanded":"")}>
  <button className="shipment-card-head" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
   <span className="shipment-number">{String(index+1).padStart(2,"0")}</span>
   <span className="shipment-head-copy"><b>{shipment.reference}</b><small>{items.length.toLocaleString("fa-IR")} ردیف کالا · {total.toLocaleString("fa-IR")} دستگاه</small></span>
   <span className="shipment-status">{stage?stage.label:stages.length>1?"دارای چند وضعیت":"وضعیت نامشخص"}</span>
   <span className="shipment-chevron">{open?"−":"＋"}</span>
  </button>
  <div className={"shipment-scene scene-stage-"+(stage?.id||"unknown")}>
   {photo?<img className="shipment-scene-photo" src={photo} alt={SUPPLY_MEDIA_SLOTS.find(x=>x.id===photoSlot)?.label||"تصویر زنجیره تأمین"}/>:<><div className="scene-sky"/><div className="scene-sun"/>{stage?.id==="in_transit"||stage?.id==="on_board"?<><div className="scene-water"/><div className="scene-ship"><span/><i/><b/></div><div className="scene-waves"/><div className="scene-route-glow"/></>:null}{stage?.id==="origin_yard"?<><div className="scene-dock"/><div className="scene-crane crane-a"/><div className="scene-crane crane-b"/><div className="scene-warehouse"><i/><i/><i/></div></>:null}{stage?.id==="in_production"||stage?.id==="production_complete"?<><div className="scene-factory"><i/><i/><i/><b/></div><div className="scene-smoke"/></>:null}{stage?.id==="customs"||stage?.id==="iran_port"||stage?.id==="released"?<><div className="scene-building"><b>گمرک / بندر</b><i/><i/><i/></div><div className="scene-barrier"/></>:null}{stage?.id==="inland_transport"?<><div className="scene-road"/><div className="scene-truck"><b/><i/><i/></div></>:null}{stage?.id==="delivered"?<><div className="scene-warehouse"/><div className="scene-home">⌂</div><div className="scene-check">✓</div></>:null}{stage?.id==="awaiting_action"||stage?.id==="production_plan"?<><div className="scene-factory"><i/><i/><b/></div></>:null}</>}
   <div className="scene-caption"><b>{stage?.label||"وضعیت ترکیبی / نامشخص"}</b><small>{location.join("، ")||"موقعیت ثبت نشده"}</small></div>
  </div>
  <div className="shipment-summary-grid">
   <div><small>برند</small><b>{brands.join("، ")||"ثبت نشده"}</b></div>
   <div><small>کد مدل</small><b dir="ltr">{models.length<=2?models.join("، "):models.length+" مدل"}</b></div>
   <div><small>تعداد کل</small><b>{total.toLocaleString("fa-IR")} دستگاه</b></div>
   <div><small>موقعیت فعلی اعلام‌شده</small><b>{location.join("، ")||"ثبت نشده"}</b></div>
  </div>
  {open&&<div className="shipment-details">
   <div className="shipment-detail-stats">
    <span><small>مبدأ / بندر بارگیری</small><b>{origins.join("، ")||"ثبت نشده"}</b></span>
    <span><small>مقصد نهایی</small><b>{destinations.join("، ")||"ثبت نشده"}</b></span>
    <span><small>تعداد ردیف کالا</small><b>{items.length.toLocaleString("fa-IR")}</b></span>
   </div>
   <div className="shipment-line-list">{items.map(line=><div className="shipment-product-row" key={line.id}>
    <b dir="ltr">{line.model_code}</b><span>{line.brand||"برند نامشخص"} · {line.product_name||"—"}</span><strong>{Number(line.quantity).toLocaleString("fa-IR")} دستگاه</strong>
    <small>مرحله: {stageLabel(line.stage)}</small><small>موقعیت: {line.current_location||"ثبت نشده"}</small><small>مرجع سفارش: {line.order_reference||"—"}</small>
   </div>)}</div>
  </div>}
 </article>
}

function Empty({text}){return <div className="empty-state">{text}</div>}
function AssistantRoadmap(){
 return <div className="assistant-roadmap">
  <p>این دستیار قرار نیست یک چت‌بات عمومی یا یک ویترین نمایشی باشد. باید به‌عنوان همکار دانشی و تحلیلی تیم صوتی‌وتصویری عمل کند و هر پاسخ را به داده یا سند معتبر وصل کند.</p>
  <div className="assistant-roadmap-step"><span>01</span><div><b>پاسخ‌گویی مستند به دانش سازمانی</b><p>جست‌وجوی معنایی در مقالات تأییدشده، مشخصات محصولات، فایل‌ها و دستورالعمل‌ها؛ همراه با لینک منبع و تاریخ آخرین به‌روزرسانی.</p></div><small>فاز اول</small></div>
  <div className="assistant-roadmap-step"><span>02</span><div><b>تحلیل گزارش‌ها و داده‌های کسب‌وکار</b><p>پاسخ به پرسش‌های مدیریتی درباره فروش، موجودی، برنامه تولید، تحقق پلن، مدل‌ها و وضعیت سفارش‌ها؛ با فیلتر، مقایسه و نمودار.</p></div><small>فاز دوم</small></div>
  <div className="assistant-roadmap-step"><span>03</span><div><b>دستیار اقدام و پایش</b><p>تهیه گزارش‌های دوره‌ای، شناسایی مغایرت و هشدار درباره تأخیرها؛ هر اقدام تغییردهنده اطلاعات فقط با مجوز کاربر و تأیید انسانی.</p></div><small>فاز سوم</small></div>
  <div className="assistant-roadmap-notice"><b>وضعیت فعلی:</b> هنوز مدل هوش مصنوعی، اتصال جست‌وجوی معنایی یا موتور تحلیل به پرتال متصل نشده است. دکمه قبلی فقط کاربر را به دانشنامه می‌برد؛ بنابراین آن را قابلیت فعال حساب نمی‌کنیم.</div>
  <p className="assistant-roadmap-principle">اصل طراحی: پاسخ بدون منبع، عدد بدون منشأ و وضعیت لحظه‌ای بدون اتصال واقعی به سیستم‌های مبدأ نمایش داده نمی‌شود.</p>
 </div>;
}
function sanitizeRichHtml(input){
 const doc=new DOMParser().parseFromString(String(input||""),"text/html");
 const allowed=new Set(["P","BR","STRONG","B","EM","I","U","H1","H2","H3","UL","OL","LI","BLOCKQUOTE","A","IMG","TABLE","THEAD","TBODY","TR","TH","TD","SPAN","DIV"]);
 const clean=node=>{[...node.childNodes].forEach(child=>{if(child.nodeType!==1){if(child.nodeType!==3)child.remove();return;}if(!allowed.has(child.tagName)){child.replaceWith(...child.childNodes);return;}[...child.attributes].forEach(attr=>{const n=attr.name.toLowerCase();if((child.tagName==="A"&&n==="href")||(child.tagName==="IMG"&&n==="src")){try{const u=new URL(attr.value,location.href);if(!["http:","https:"].includes(u.protocol))child.removeAttribute(attr.name)}catch{child.removeAttribute(attr.name)}}else if(child.tagName==="IMG"&&["alt","title","width","height"].includes(n)){}else if(n==="style"){const safe=attr.value.split(";").filter(x=>/^(text-align|font-size|font-family|color):/.test(x.trim())).join(";");if(safe)child.setAttribute("style",safe);else child.removeAttribute("style")}else if(n.startsWith("on")||!["title","colspan","rowspan"].includes(n))child.removeAttribute(attr.name);});clean(child);});};
 clean(doc.body);return doc.body.innerHTML;
}
function ProfileSettings({profile,user,theme,onThemeChange,onSave,onUploadAvatar}){
 const [name,setName]=useState(profile.display_name||user.email?.split("@")[0]||""),[job,setJob]=useState(profile.job_title||""),[department,setDepartment]=useState(profile.department||""),[avatar,setAvatar]=useState(profile.avatar_url||""),[source,setSource]=useState(""),[zoom,setZoom]=useState(1),[offsetX,setOffsetX]=useState(50),[offsetY,setOffsetY]=useState(50),[busy,setBusy]=useState(false),[err,setErr]=useState("");
 const [currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[passwordBusy,setPasswordBusy]=useState(false),[passwordMessage,setPasswordMessage]=useState("");
 const imgRef=useRef(null);
 useEffect(()=>()=>{if(source)URL.revokeObjectURL(source)},[source]);
 const chooseImage=e=>{const f=e.target.files?.[0];if(!f)return;if(!["image/png","image/jpeg","image/webp","image/gif"].includes(f.type)){setErr("فرمت تصویر باید PNG، JPG، WEBP یا GIF باشد.");return}if(f.size>10*1024*1024){setErr("حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد.");return}setErr("");setSource(URL.createObjectURL(f));setZoom(1);setOffsetX(50);setOffsetY(50);e.target.value=""};
 const makeCroppedFile=()=>new Promise((resolve,reject)=>{const img=imgRef.current;if(!img||!img.naturalWidth)return reject(new Error("تصویر برای برش آماده نیست."));const side=Math.min(img.naturalWidth,img.naturalHeight)/zoom;const sx=(img.naturalWidth-side)*(offsetX/100),sy=(img.naturalHeight-side)*(offsetY/100);const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;const ctx=canvas.getContext("2d");ctx.drawImage(img,sx,sy,side,side,0,0,512,512);canvas.toBlob(blob=>{if(!blob)return reject(new Error("ساخت تصویر برش‌خورده ناموفق بود."));resolve(new File([blob],"profile-avatar.webp",{type:"image/webp"}))},"image/webp",.9)});
 const save=async e=>{e.preventDefault();setBusy(true);setErr("");try{let url=avatar;if(source){const cropped=await makeCroppedFile();url=await onUploadAvatar(cropped)}await onSave({display_name:name,job_title:job,department,avatar_url:url,theme_preference:theme});setAvatar(url);setSource("")}catch(e){setErr(e.message)}finally{setBusy(false)}};
 const changePassword=async e=>{e.preventDefault();setPasswordBusy(true);setPasswordMessage("");try{
   if(newPassword.length<8)throw new Error("رمز جدید باید حداقل ۸ کاراکتر باشد.");
   if(newPassword!==confirmPassword)throw new Error("تکرار رمز جدید مطابقت ندارد.");
   const {error:verifyError}=await supabase.auth.signInWithPassword({email:user.email,password:currentPassword});
   if(verifyError)throw new Error("رمز فعلی صحیح نیست؛ تغییر رمز انجام نشد.");
   const {error:updateError}=await supabase.auth.updateUser({password:newPassword});
   if(updateError)throw updateError;
   setCurrentPassword("");setNewPassword("");setConfirmPassword("");
   setPasswordMessage("رمز عبور با موفقیت تغییر کرد. از این پس با رمز جدید در مرورگرهای دیگر نیز وارد شوید.");
  }catch(e){setPasswordMessage(e.message||"تغییر رمز عبور ناموفق بود.");}finally{setPasswordBusy(false)}};
 return <section className="profile-page"><div className="section-head"><div><div className="eyebrow">MY ACCOUNT</div><h2>پروفایل و تنظیمات شخصی</h2><p>اطلاعات و ظاهر فضای کاری برای حساب شما ذخیره می‌شود.</p></div></div>
 <form className="profile-card" onSubmit={save}><div className="profile-identity"><div className="profile-avatar">{source?<img src={source} alt="پیش‌نمایش تصویر"/>:avatar?<img src={avatar} alt="تصویر پروفایل"/>:<span>{(name||"AV").slice(0,1)}</span>}</div><div><h3>{name||"کاربر پرتال"}</h3><p>{user.email}</p><label className="upload-avatar">انتخاب تصویر پروفایل<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={chooseImage}/></label></div></div>
 {source&&<div className="avatar-crop-panel"><div className="avatar-crop-layout"><div className="avatar-crop-stage"><img ref={imgRef} src={source} alt="تصویر برای برش" style={{transform:"scale("+zoom+")",objectPosition:offsetX+"% "+offsetY+"%"}}/></div><div className="avatar-crop-controls"><b>تنظیم کادر تصویر</b><label>بزرگ‌نمایی <strong>{zoom.toFixed(1)}×</strong><input type="range" min="1" max="3" step=".05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><label>موقعیت افقی<input type="range" min="0" max="100" value={offsetX} onChange={e=>setOffsetX(Number(e.target.value))}/></label><label>موقعیت عمودی<input type="range" min="0" max="100" value={offsetY} onChange={e=>setOffsetY(Number(e.target.value))}/></label><small>خروجی نهایی به‌صورت مربع ۵۱۲×۵۱۲ ذخیره و در سایت به شکل دایره نمایش داده می‌شود.</small></div></div><img className="avatar-source-hidden" src={source} onLoad={e=>{imgRef.current=e.currentTarget}} alt=""/></div>}
 <div className="profile-fields"><label>نام نمایشی<input value={name} onChange={e=>setName(e.target.value)} required maxLength={80}/></label><label>عنوان شغلی<input value={job} onChange={e=>setJob(e.target.value)} maxLength={100} placeholder="مثلاً مدیر محصول"/></label><label>واحد سازمانی<input value={department} onChange={e=>setDepartment(e.target.value)} maxLength={100} placeholder="مثلاً بازاریابی"/></label><label>ایمیل حساب<input value={user.email||""} disabled/></label><label>حالت نمایش<select value={theme} onChange={e=>onThemeChange(e.target.value)}><option value="dark">تاریک</option><option value="light">روشن</option><option value="auto">خودکار بر اساس سیستم</option></select></label></div>
 {err&&<p className="form-error">{err}</p>}<div className="actions"><Button variant="filled" type="submit" loading={busy}>ذخیره تغییرات پروفایل</Button></div></form>
 <form className="profile-card password-card" onSubmit={changePassword}><div className="section-head"><div><div className="eyebrow">ACCOUNT SECURITY</div><h3>تغییر رمز عبور</h3><p>برای امنیت حساب، ابتدا رمز فعلی را تأیید و سپس رمز جدید را ثبت کنید.</p></div></div>
 <div className="profile-fields"><label>رمز عبور فعلی<input type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required/></label><label>رمز عبور جدید<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} required/></label><label>تکرار رمز عبور جدید<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={8} required/></label></div>
 {passwordMessage&&<p className={passwordMessage.includes("موفقیت")?"form-success":"form-error"}>{passwordMessage}</p>}<div className="actions"><Button variant="filled" type="submit" loading={passwordBusy}>ثبت رمز جدید</Button></div></form>
 </section>
}
function ArticleEditor({article,onSave,onClose,onUploadImage}){
 const editorRef=useRef(null), imageInput=useRef(null);
 const [title,setTitle]=useState(article?.title||""),[category,setCategory]=useState(article?.category||"tv"),[summary,setSummary]=useState(article?.summary||""),[busy,setBusy]=useState(false),[err,setErr]=useState("");
 const initial=article?.content_md||"",isHtml=/<[a-z][^>]*>/i.test(initial);
 const run=command=>{editorRef.current?.focus();document.execCommand("styleWithCSS",false,true);document.execCommand(command,false,null);};
 const format=tag=>{editorRef.current?.focus();document.execCommand("formatBlock",false,tag);};
 const insertImage=async file=>{try{const url=await onUploadImage(file);editorRef.current?.focus();document.execCommand("insertImage",false,url)}catch(e){setErr(e.message)}};
 const submit=async e=>{e.preventDefault();const html=editorRef.current?.innerHTML||"";if(!(editorRef.current?.innerText||"").trim())return setErr("متن مقاله را وارد کنید.");setBusy(true);setErr("");try{await onSave({id:article?.id,title:title.trim(),category,summary,content_md:html})}catch(e){setErr(e.message)}finally{setBusy(false)}};
 return <form className="editor-form rich-editor-form" onSubmit={submit}>
  <label>عنوان مقاله</label><input value={title} onChange={e=>setTitle(e.target.value)} required/>
  <label>حوزه</label><select value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
  <label>خلاصه</label><textarea rows="2" value={summary} onChange={e=>setSummary(e.target.value)}/>
  <label>متن مقاله</label><div className="rich-toolbar">
   <select aria-label="سبک عنوان" onChange={e=>format(e.target.value)} defaultValue="P"><option value="P">متن عادی</option><option value="H1">عنوان اصلی</option><option value="H2">عنوان بخش</option><option value="H3">زیرعنوان</option><option value="BLOCKQUOTE">نقل‌قول</option></select>
   <button type="button" onClick={()=>run("bold")} title="بولد"><b>B</b></button><button type="button" onClick={()=>run("italic")} title="ایتالیک"><i>I</i></button><button type="button" onClick={()=>run("underline")} title="زیرخط"><u>U</u></button>
   <select aria-label="فونت" onChange={e=>{editorRef.current?.focus();document.execCommand("styleWithCSS",false,true);document.execCommand("fontName",false,e.target.value)}} defaultValue="Vazirmatn"><option value="Vazirmatn">وزیرمتن</option><option value="Arial">Arial</option><option value="Tahoma">Tahoma</option><option value="Georgia">Georgia</option></select>
   <select aria-label="اندازه فونت" onChange={e=>{editorRef.current?.focus();document.execCommand("styleWithCSS",false,true);document.execCommand("fontSize",false,e.target.value)}} defaultValue="3"><option value="2">کوچک</option><option value="3">معمولی</option><option value="4">بزرگ</option><option value="5">خیلی بزرگ</option></select>
   <button type="button" onClick={()=>run("justifyRight")}>راست‌چین</button><button type="button" onClick={()=>run("justifyCenter")}>وسط‌چین</button><button type="button" onClick={()=>run("justifyLeft")}>چپ‌چین</button>
   <button type="button" onClick={()=>run("insertUnorderedList")}>• فهرست</button><button type="button" onClick={()=>run("insertOrderedList")}>۱. فهرست</button>
   <button type="button" onClick={()=>imageInput.current?.click()}>▧ درج تصویر</button><input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e=>{if(e.target.files?.[0])insertImage(e.target.files[0]);e.target.value=""}}/>
   <button type="button" onClick={()=>run("removeFormat")}>پاک‌سازی قالب</button>
  </div>
  <div ref={editorRef} className="rich-editor-canvas" contentEditable suppressContentEditableWarning dir="rtl" dangerouslySetInnerHTML={{__html:isHtml?sanitizeRichHtml(initial):initial?("<p>"+esc(initial).replace(/\n/g,"<br/>")+"</p>"):"<p><br/></p>"}}/>
  <p className="muted">ویرایشگر متن غنی: تیتر، بولد، ایتالیک، زیرخط، فونت، اندازه متن، چینش، فهرست و درج تصویر.</p>
  {err&&<p className="form-error">{err}</p>}<div className="actions"><Button variant="filled" type="submit" loading={busy}>ذخیره پیش‌نویس</Button><Button onClick={onClose}>انصراف</Button></div>
 </form>
}
function UploadForm({onSave}){const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[category,setCategory]=useState("general"),[file,setFile]=useState(null),[err,setErr]=useState(""),[busy,setBusy]=useState(false);return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await onSave({title,description,category,file})}catch(e){setErr(e.message)}finally{setBusy(false)}}}><label>عنوان سند</label><input value={title} onChange={e=>setTitle(e.target.value)} required/><label>توضیحات</label><textarea value={description} onChange={e=>setDescription(e.target.value)}/><label>دسته‌بندی</label><select value={category} onChange={e=>setCategory(e.target.value)}><option value="general">عمومی</option><option value="product-catalog">کاتالوگ مشخصات محصول</option><option value="product-codes">کدمدل و کدهای محصول</option><option value="technical">مستند فنی</option></select><label>فایل</label><input type="file" onChange={e=>setFile(e.target.files?.[0])} required accept=".pdf,.xlsx,.xls,.docx,.doc,.pptx,.ppt,.csv,.png,.jpg,.jpeg,.webp,.html,.htm"/><p className="muted">فایل HTML تعاملی پس از بارگذاری با گزینه «مشاهده تعاملی» باز می‌شود.</p>{err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>بارگذاری و ثبت</Button></form>}
function InviteForm({onSave}){
 const [email,setEmail]=useState(""),[canView,setCanView]=useState(false),[canManage,setCanManage]=useState(false),[canUploadPriceIndex,setCanUploadPriceIndex]=useState(false),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
 return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setErr("");try{await onSave({email:email.trim().toLowerCase(),can_view_supply_chain:canView,can_manage_supply_chain:canManage,can_upload_price_index:canUploadPriceIndex})}catch(e){setErr(e.message)}finally{setBusy(false)}}}>
 <p className="muted">دعوت‌نامه برای کاربر ارسال می‌شود و خودش رمز عبورش را تعیین می‌کند. نقش آموزشی کاربر مستقل از مجوزهای پایپ است.</p>
 <label>ایمیل سازمانی</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/>
 <label className="inline-check"><input type="checkbox" checked={canView} onChange={e=>{setCanView(e.target.checked);if(!e.target.checked)setCanManage(false)}}/> اجازه مشاهده داشبورد زنجیره تأمین</label>
 <label className="inline-check"><input type="checkbox" checked={canManage} disabled={!canView} onChange={e=>setCanManage(e.target.checked)}/> اجازه ثبت و ویرایش اطلاعات زنجیره تأمین</label>
 <label className="inline-check"><input type="checkbox" checked={canUploadPriceIndex} onChange={e=>setCanUploadPriceIndex(e.target.checked)}/> اجازه بارگذاری لیست قیمت (Price Index)</label>
 {err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>ارسال دعوت‌نامه</Button></form>
}
function DashboardForm({onSave}){const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[category,setCategory]=useState("tv"),[confidentiality,setConfidentiality]=useState("internal"),[value,setValue]=useState(""),[widgetTitle,setWidgetTitle]=useState("شاخص اصلی"),[note,setNote]=useState(""),[published,setPublished]=useState(false),[err,setErr]=useState(""),[busy,setBusy]=useState(false);return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await onSave({title,description,category,confidentiality,published,widgets:[{type:"metric",title:widgetTitle,value,note}]})}catch(e){setErr(e.message)}finally{setBusy(false)}}}><label>عنوان داشبورد</label><input value={title} onChange={e=>setTitle(e.target.value)} required/><label>توضیحات</label><textarea value={description} onChange={e=>setDescription(e.target.value)}/><label>حوزه</label><select value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><label>سطح دسترسی</label><select value={confidentiality} onChange={e=>setConfidentiality(e.target.value)}><option value="internal">داخلی</option><option value="restricted">محدود</option></select><label>عنوان شاخص</label><input value={widgetTitle} onChange={e=>setWidgetTitle(e.target.value)} required/><label>مقدار شاخص</label><input value={value} onChange={e=>setValue(e.target.value)}/><label>توضیح شاخص</label><input value={note} onChange={e=>setNote(e.target.value)}/><label className="inline-check"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> انتشار پس از ذخیره</label>{err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>ذخیره داشبورد</Button></form>}
function ResetPasswordForm({user,onSave}){
 const [password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <form className="editor-form" onSubmit={async e=>{
   e.preventDefault();setError("");
   if(password.length<8||password.length>128){setError("رمز جدید باید حداقل ۸ و حداکثر ۱۲۸ کاراکتر باشد.");return;}
   if(password!==confirm){setError("تکرار رمز عبور با رمز جدید مطابقت ندارد.");return;}
   setBusy(true);try{await onSave(password);}catch(err){setError(err.message||"بازنشانی رمز ناموفق بود.");}finally{setBusy(false);}
 }}>
  <p className="muted">حساب: <b dir="ltr">{user.email}</b></p>
  <label>رمز عبور جدید<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required/></label>
  <label>تکرار رمز عبور جدید<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={8} maxLength={128} required/></label>
  <p className="muted">رمز جدید برای کاربر ایمیل نمی‌شود؛ آن را فقط از مسیر امن در اختیار خودش قرار دهید.</p>
  {error&&<p className="form-error">{error}</p>}
  <div className="actions"><Button variant="filled" type="submit" loading={busy}>ثبت رمز جدید</Button><Button type="button" onClick={()=>setPassword("")}>پاک‌کردن فیلدها</Button></div>
 </form>;
}
function UserRow({user:u,current,onSave,onPermissionsSave,onDelete,onResetPassword}){
 const [role,setRole]=useState(u.role||"learner"),[canView,setCanView]=useState(!!u.can_view_supply_chain),[canManage,setCanManage]=useState(!!u.can_manage_supply_chain),[canUploadPriceIndex,setCanUploadPriceIndex]=useState(!!u.can_upload_price_index),[roleBusy,setRoleBusy]=useState(false),[permissionBusy,setPermissionBusy]=useState(false),[deleteBusy,setDeleteBusy]=useState(false),[resetBusy,setResetBusy]=useState(false);
 useEffect(()=>{setRole(u.role||"learner");setCanView(!!u.can_view_supply_chain);setCanManage(!!u.can_manage_supply_chain);setCanUploadPriceIndex(!!u.can_upload_price_index)},[u]);
 return <tr>
 <td>{u.display_name||"—"}</td><td dir="ltr">{u.email||"—"}</td>
 <td><select value={role} disabled={u.id===current} onChange={e=>setRole(e.target.value)}><option value="learner">کاربر</option><option value="instructor">نویسنده</option><option value="admin">مدیر</option></select></td>
 <td>{u.email_confirmed_at?"فعال":u.invited_at?"دعوت‌نامه ارسال شده":"در انتظار تأیید"}</td><td>{faDate(u.last_sign_in_at)}</td>
 <td><input aria-label="مجوز مشاهده زنجیره تأمین" type="checkbox" checked={canView} onChange={e=>{setCanView(e.target.checked);if(!e.target.checked)setCanManage(false)}}/></td>
 <td><input aria-label="مجوز مدیریت زنجیره تأمین" type="checkbox" checked={canManage} disabled={!canView} onChange={e=>setCanManage(e.target.checked)}/></td>
 <td><input aria-label="مجوز بارگذاری لیست قیمت" type="checkbox" checked={canUploadPriceIndex} onChange={e=>setCanUploadPriceIndex(e.target.checked)}/></td>
 <td><Button size="sm" disabled={u.id===current||roleBusy||role===u.role} loading={roleBusy} onClick={async()=>{setRoleBusy(true);try{await onSave(u.id,role)}finally{setRoleBusy(false)}}}>ثبت نقش</Button></td>
 <td><Button size="sm" disabled={permissionBusy||(canView===!!u.can_view_supply_chain&&canManage===!!u.can_manage_supply_chain&&canUploadPriceIndex===!!u.can_upload_price_index)} loading={permissionBusy} onClick={async()=>{setPermissionBusy(true);try{await onPermissionsSave(u.id,canView,canManage,canUploadPriceIndex)}finally{setPermissionBusy(false)}}}>ثبت مجوزها</Button></td>
 <td><div className="actions"><Button size="sm" disabled={resetBusy} loading={resetBusy} onClick={async()=>{setResetBusy(true);try{await onResetPassword(u)}catch(e){window.alert(e.message||"بازنشانی رمز ناموفق بود.")}finally{setResetBusy(false)}}}>ریست رمز</Button><Button size="sm" variant="danger" disabled={u.id===current||deleteBusy} loading={deleteBusy} onClick={async()=>{setDeleteBusy(true);try{await onDelete(u.id,u.email)}catch(e){window.alert(e.message||"حذف کاربر ناموفق بود.")}finally{setDeleteBusy(false)}}}>حذف کاربر</Button></div></td>
 </tr>;
}
export default App;
