import { useCallback, useEffect, useMemo, useState } from "react";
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
const articleCover = a => {
  const palettes = {
    tv:["#075985","#0ea5e9","#67e8f9"], audio:["#5b21b6","#8b5cf6","#f0abfc"],
    smart:["#065f46","#10b981","#a7f3d0"], product:["#4338ca","#818cf8","#c4b5fd"],
    marketing:["#9d174d","#ec4899","#fbcfe8"], sales:["#155e75","#06b6d4","#a5f3fc"],
    market:["#1e40af","#3b82f6","#bfdbfe"], competitor:["#334155","#64748b","#cbd5e1"]
  };
  const [c1,c2,c3]=palettes[a.category]||palettes.market;
  const seed=String(a.slug||a.title||a.id||"article").split("").reduce((n,ch)=>(n*31+ch.charCodeAt(0))>>>0,7);
  const x1=140+(seed%760), y1=100+((seed>>>4)%330), x2=120+((seed>>>8)%800), y2=90+((seed>>>12)%350);
  const angle=seed%360, variant=seed%5;
  const art=variant===0
    ? `<g transform="translate(520 292) rotate(${angle})"><rect x="-205" y="-120" width="410" height="240" rx="30" fill="#071426" fill-opacity=".72" stroke="${c3}" stroke-width="7"/><rect x="-175" y="-90" width="350" height="180" rx="18" fill="url(#accent)"/><path d="M-115 35L-25 -45 35 15 115 -55" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></g>`
    : variant===1
    ? `<g fill="none" stroke="${c3}" stroke-width="7"><circle cx="520" cy="292" r="165"/><circle cx="520" cy="292" r="112" opacity=".8"/><circle cx="520" cy="292" r="58" opacity=".65"/><path d="M520 292L${x1} ${y1}M520 292L${x2} ${y2}" stroke="#fff" stroke-width="10"/><circle cx="${x1}" cy="${y1}" r="13" fill="#fff"/><circle cx="${x2}" cy="${y2}" r="13" fill="${c3}"/></g>`
    : variant===2
    ? `<g transform="rotate(${angle} 520 292)"><rect x="260" y="115" width="160" height="355" rx="24" fill="${c2}" opacity=".95"/><rect x="440" y="175" width="160" height="295" rx="24" fill="${c3}" opacity=".85"/><rect x="620" y="225" width="160" height="245" rx="24" fill="#fff" opacity=".85"/><path d="M280 90L500 40 735 145" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round"/></g>`
    : variant===3
    ? `<g fill="none" stroke-width="8" stroke-linecap="round"><path d="M250 160L520 90 790 160 790 405 520 485 250 405Z" stroke="${c3}"/><path d="M250 160L520 245 790 160M520 245V485" stroke="#fff" opacity=".9"/><circle cx="520" cy="245" r="48" fill="${c2}" stroke="#fff"/></g>`
    : `<g transform="rotate(${angle} 520 292)"><path d="M520 95L720 210 720 380 520 495 320 380 320 210Z" fill="${c2}" fill-opacity=".65" stroke="${c3}" stroke-width="8"/><path d="M520 155L655 235V355L520 435 385 355V235Z" fill="none" stroke="#fff" stroke-width="8"/><circle cx="520" cy="295" r="62" fill="${c3}"/></g>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 585"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="#071426"/></linearGradient><linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="glow"><stop stop-color="${c3}" stop-opacity=".55"/><stop offset="1" stop-color="${c3}" stop-opacity="0"/></radialGradient></defs><rect width="1040" height="585" fill="url(#bg)"/><circle cx="${x1}" cy="${y1}" r="270" fill="url(#glow)"/><circle cx="${x2}" cy="${y2}" r="190" fill="url(#glow)" opacity=".7"/><path d="M0 470Q260 360 520 470T1040 450V585H0Z" fill="#061326" opacity=".32"/>${art}<g fill="none" stroke="#fff" stroke-opacity=".14"><circle cx="520" cy="292" r="245"/><circle cx="520" cy="292" r="225"/></g></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};
const categories = {
  tv:"تلویزیون و نمایشگر", audio:"صوت و آکوستیک", smart:"اکوسیستم هوشمند",
  product:"مدیریت محصول", marketing:"بازاریابی و برند", sales:"فروش و خرده‌فروشی",
  market:"هوشمندی بازار", competitor:"دانشنامه رقبا"
};
const nav = [
  { title:"فضای دانش", items:[["home","نمای کلی","⌂"],["knowledge","دانشنامه تخصصی","▤"],["insights","هوشمندی کسب‌وکار","◫"],["documents","مرکز اسناد","▧"]] },
  { title:"مدیریت", items:[["admin","مدیریت پرتال","⚙"]] }
];
const faDate = v => v ? new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium"}).format(new Date(v)) : "—";
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"")+"-"+Date.now().toString(36);

function Auth({ onSignedIn }) {
  const [mode,setMode]=useState("login"), [email,setEmail]=useState(""), [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState(""), [message,setMessage]=useState(""), [busy,setBusy]=useState(false);
  useEffect(()=>{ if(!supabase){setMessage("تنظیمات اتصال پایگاه داده در دسترس نیست.");return;}
    const recovering=location.hash.includes("type=recovery") || new URLSearchParams(location.search).has("code");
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
  const [user,setUser]=useState(null),[profile,setProfile]=useState(null),[active,setActive]=useState("home");
  const [articles,setArticles]=useState([]),[dashboards,setDashboards]=useState([]),[documents,setDocuments]=useState([]),[users,setUsers]=useState([]);
  const [query,setQuery]=useState(""),[scope,setScope]=useState("all"),[modal,setModal]=useState(null),[toast,setToast]=useState("");
  const [loading,setLoading]=useState(false),[error,setError]=useState("");
  const role=profile?.role||"learner", isAdmin=role==="admin", isStaff=["admin","instructor"].includes(role);
  const notify=msg=>{setToast(msg);window.setTimeout(()=>setToast(""),3600)};
  const load=useCallback(async u=>{
    if(!supabase||!u)return;setLoading(true);setError("");
    try{
      const [{data:p,error:pe},{data:a,error:ae},{data:d,error:de},{data:docs,error:de2}]=await Promise.all([
        supabase.from("profiles").select("display_name,role").eq("id",u.id).maybeSingle(),
        (()=>{let q=supabase.from("articles").select("*");return q.order("updated_at",{ascending:false})})(),
        supabase.from("dashboards").select("id,title,description,category,layout_config,is_published,confidentiality,updated_at").order("updated_at",{ascending:false}),
        supabase.from("documents").select("id,title,description,file_name,file_path,mime_type,category,created_at").eq("status","published").order("created_at",{ascending:false})
      ]);
      if(pe)throw pe;if(ae)throw ae;
      setProfile(p||{display_name:u.email?.split("@")[0],role:"learner"});
      setArticles((a||[]).filter(x=>["admin","instructor"].includes(p?.role)||x.status==="published"));
      if(de){console.warn(de.message);setDashboards([])}else setDashboards((d||[]).filter(x=>(p?.role==="admin"||x.is_published)&&(p?.role==="admin"||x.confidentiality!=="restricted")));
      if(de2)console.warn(de2.message);setDocuments(docs||[]);
    }catch(e){setError(e.message||"بارگذاری اطلاعات ناموفق بود.");}
    finally{setLoading(false)}
  },[]);
  useEffect(()=>{if(user)load(user)},[user,load]);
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
    const {error}=await supabase.from("documents").insert({title:form.title,description:form.description,file_name:file.name,file_path:path,mime_type:file.type,status:"published",owner_id:user.id});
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
  const invite=async email=>{
    const {data,error}=await supabase.functions.invoke("admin-users",{body:{action:"invite",email}});
    if(error)throw error;if(data?.error)throw new Error(data.error);await loadUsers();notify("دعوت‌نامه ارسال شد.");
  };
  const createDashboard=async f=>{
    const {error}=await supabase.from("dashboards").insert({title:f.title,slug:slug(f.title),description:f.description,category:f.category,confidentiality:f.confidentiality,layout_config:{widgets:f.widgets},is_published:f.published,owner_id:user.id});
    if(error)throw error;setModal(null);await refresh();notify("داشبورد ساخته شد.");
  };

  if(!user)return <Auth onSignedIn={setUser}/>;
  const navClick=async key=>{setActive(key);setQuery("");if(key==="admin"&&isAdmin){try{await loadUsers()}catch(e){notify(e.message)}}};
  const editorModal=(article=null)=><ArticleEditor article={article} onSave={saveArticle} onClose={()=>setModal(null)}/>;
  const articleReader=a=><div className="reader"><img className="reader-cover" src={articleCover(a)} alt="" /><span className="topic-tag">{categories[a.category]||a.category}</span><h2>{a.title}</h2><p className="muted">{a.summary}</p><div className="reader-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{a.content_md||"محتوایی ثبت نشده است."}</ReactMarkdown></div><div className="muted">آخرین به‌روزرسانی: {faDate(a.updated_at)}</div><div className="actions">
    {isStaff&&(isAdmin||(a.author_id===user.id&&["draft","review"].includes(a.status)))&&<Button onClick={()=>setModal({type:"edit",item:a})}>ویرایش</Button>}
    {isAdmin&&a.status!=="published"&&<Button variant="filled" onClick={()=>statusArticle(a,"published")}>انتشار</Button>}
    {!isAdmin&&role==="instructor"&&a.author_id===user.id&&a.status==="draft"&&<Button variant="filled" onClick={()=>statusArticle(a,"review")}>ارسال برای بازبینی</Button>}
  </div></div>;
  const section=()=>{
    if(active==="knowledge")return <><div className="section-head"><div><div className="eyebrow">KNOWLEDGE LIBRARY</div><h2>دانشنامه تخصصی</h2><p>مقالات تاییدشده و دانش در حال تدوین</p></div>{isStaff&&<Button variant="filled" onClick={()=>setModal({type:"new"})}>＋ مقاله جدید</Button>}</div><div className="filter-row"><SearchField aria-label="جست‌وجو در مقالات" placeholder="جست‌وجو در عنوان و متن..." value={query} onValueChange={setQuery}/><nav className="category-nav" aria-label="دسته‌بندی مقالات"><button type="button" className={scope==="all"?"active":""} aria-pressed={scope==="all"} onClick={()=>setScope("all")}>همه</button>{Object.entries(categories).filter(([k])=>k!=="general").map(([key,label])=><button type="button" key={key} className={scope===key?"active":""} aria-pressed={scope===key} onClick={()=>setScope(key)}>{label}</button>)}</nav></div><div className="article-grid">{visibleArticles.map(a=><Glass key={a.id} className="article-card" interactive onClick={()=>openArticle(a)}><img className="article-cover" src={articleCover(a)} alt="" loading="lazy"/><span className="topic-tag">{categories[a.category]||a.category}</span><h3>{a.title}</h3><p>{a.summary||"برای مطالعه مقاله وارد شوید."}</p><div className="card-meta">{a.status!=="published"&&<span className="draft-tag">{a.status==="review"?"در انتظار بازبینی":"پیش‌نویس"}</span>}<span>{faDate(a.updated_at)}</span></div></Glass>)}</div>{!visibleArticles.length&&<Empty text="مقاله‌ای مطابق جست‌وجو پیدا نشد."/ >}</>;
    if(active==="insights")return <><div className="section-head"><div><div className="eyebrow">BUSINESS INTELLIGENCE</div><h2>هوشمندی کسب‌وکار</h2><p>داشبوردهای تحلیلی منتشرشده</p></div>{isAdmin&&<Button variant="filled" onClick={()=>setModal({type:"dashboard"})}>＋ داشبورد جدید</Button>}</div><div className="article-grid">{dashboards.map(d=><Glass key={d.id} className="article-card"><span className="topic-tag">{categories[d.category]||"داشبورد مدیریتی"}</span><h3>{d.title}</h3><p>{d.description}</p><div className="widget-grid">{(d.layout_config?.widgets||[]).map((w,i)=><div className="widget" key={i}><small>{w.title}</small><strong>{w.type==="note"?"یادداشت":w.value||"—"}</strong><p>{w.note}</p></div>)}</div><small className="muted">{faDate(d.updated_at)}</small></Glass>)}</div>{!dashboards.length&&<Empty text="هنوز داشبوردی برای نمایش منتشر نشده است."/ >}</>;
    if(active==="documents")return <><div className="section-head"><div><div className="eyebrow">DOCUMENT CENTER</div><h2>مرکز اسناد</h2><p>فایل‌ها و مستندات سازمانی</p></div>{isStaff&&<Button variant="filled" onClick={()=>setModal({type:"upload"})}>＋ بارگذاری سند</Button>}</div><div className="document-list">{documents.map(d=><Glass className="document-row" key={d.id}><div><b>{d.title}</b><small>{d.file_name} · {faDate(d.created_at)}</small></div><Button onClick={()=>downloadDoc(d)}>دریافت فایل</Button></Glass>)}</div>{!documents.length&&<Empty text="سندی برای نمایش وجود ندارد."/ >}</>;
    if(active==="admin"&&isAdmin)return <><div className="section-head"><div><div className="eyebrow">ADMINISTRATION</div><h2>مدیریت کاربران</h2><p>دعوت کاربر و تعیین سطح دسترسی</p></div><Button variant="filled" onClick={()=>setModal({type:"invite"})}>＋ دعوت کاربر</Button></div><div className="table-wrap"><table><thead><tr><th>نام</th><th>ایمیل</th><th>نقش</th><th>وضعیت</th><th>آخرین ورود</th><th>ذخیره نقش</th></tr></thead><tbody>{users.map(u=><UserRow key={u.id} user={u} current={user.id} onSave={saveRole}/>)}</tbody></table></div>{!users.length&&<Empty text="کاربری برای نمایش وجود ندارد."/ >}</>;
    return <><section className="hero"><div><div className="eyebrow">AV INTELLIGENCE · KNOWLEDGE WORKSPACE</div><h1>دانش سازمانی، <em>تصمیم بهتر.</em></h1><p>مرکز یکپارچه دانش تخصصی، مستندات و هوشمندی کسب‌وکار صوتی، تصویری و مارکتینگ.</p><Button variant="filled" onClick={()=>navClick("knowledge")}>کاوش در دانشنامه ←</Button></div><div className="hero-orbit"><div className="orbit-core">AV<span>+</span></div></div></section>
    <div className="section-head"><div><div className="eyebrow">KNOWLEDGE DOMAINS</div><h2>حوزه‌های دانش</h2></div></div><div className="topic-grid">{Object.entries(categories).filter(([k])=>k!=="general").map(([key,title],i)=><Glass key={key} interactive className="topic-card" onClick={()=>{setScope(key);navClick("knowledge")}}><span className="topic-number">{String(i+1).padStart(2,"0")}</span><h3>{title}</h3><p>مقالات، مستندات و دانش کاربردی این حوزه</p><span className="topic-link">مشاهده حوزه ←</span></Glass>)}</div>
    <div className="stats-row"><Glass><small>مقالات قابل مشاهده</small><strong>{articles.length.toLocaleString("fa-IR")}</strong></Glass><Glass><small>داشبوردها</small><strong>{dashboards.length.toLocaleString("fa-IR")}</strong></Glass><Glass><small>اسناد</small><strong>{documents.length.toLocaleString("fa-IR")}</strong></Glass></div>
    <div className="section-head"><div><div className="eyebrow">LATEST KNOWLEDGE</div><h2>آخرین مطالب</h2></div><Button onClick={()=>navClick("knowledge")}>همه مقالات</Button></div><div className="article-grid">{articles.slice(0,3).map(a=><Glass key={a.id} className="article-card" interactive onClick={()=>openArticle(a)}><img className="article-cover" src={articleCover(a)} alt="" loading="lazy"/><span className="topic-tag">{categories[a.category]||a.category}</span><h3>{a.title}</h3><p>{a.summary}</p></Glass>)}</div></>;
  };
  return <><div className="app-frame" dir="rtl"><SidebarProvider defaultOpen><Sidebar side="start" collapsible="icon"><SidebarHeader><div className="brand"><div className="brand-mark">AV<span>+</span></div><div><strong>AV INTELLIGENCE</strong><small>KNOWLEDGE WORKSPACE</small></div></div></SidebarHeader><SidebarContent>{nav.map(g=><SidebarGroup key={g.title}><SidebarGroupLabel>{g.title}</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>{g.items.filter(([k])=>k!=="admin"||isAdmin).map(([k,label,icon])=><SidebarMenuItem key={k}><SidebarMenuButton isActive={active===k} tooltip={label} onClick={()=>navClick(k)}><span className="nav-icon">{icon}</span><span>{label}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></SidebarGroup>)}</SidebarContent><SidebarFooter><div className="sidebar-foot"><span className="status-dot"/> {profile?.display_name||user.email}</div><Button onClick={logout}>خروج از حساب</Button></SidebarFooter></Sidebar><SidebarInset><div className="workspace"><Toolbar aria-label="نوار ابزار پرتال" items={[<SidebarTrigger key="sidebar-trigger" aria-label="باز و بسته کردن منوی کناری"/>, <ToolbarTitle key="title" title={nav.flatMap(g=>g.items).find(x=>x[0]===active)?.[1]||"مرکز دانش"} subtitle={profile?.display_name||user.email}/>, "spacer",<div className="toolbar-search" key="search"><SearchField aria-label="جست‌وجوی سریع" placeholder="جست‌وجو..." value={query} onValueChange={setQuery}/></div>]}/><main className="main-content">{error&&<div className="error-banner">{error}</div>}{loading&&<div className="loading-line">در حال دریافت اطلاعات…</div>}{section()}<footer className="page-footer">AV Intelligence · Internal Knowledge Platform</footer></main></div></SidebarInset></SidebarProvider></div>
  {toast&&<div className="toast">{toast}</div>}
  {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><Glass className="modal-panel"><div className="modal-head"><h2>{modal.type==="article"?"مطالعه مقاله":modal.type==="new"?"مقاله جدید":modal.type==="edit"?"ویرایش مقاله":modal.type==="upload"?"بارگذاری سند":modal.type==="invite"?"دعوت کاربر":"ساخت داشبورد"}</h2><button onClick={()=>setModal(null)}>✕</button></div>
    {modal.type==="article"?articleReader(modal.item):modal.type==="new"||modal.type==="edit"?editorModal(modal.item):modal.type==="upload"?<UploadForm onSave={uploadDoc}/>:modal.type==="invite"?<InviteForm onSave={invite}/>:<DashboardForm onSave={createDashboard}/>}
  </Glass></div>}</>;
}

function Empty({text}){return <div className="empty-state">{text}</div>}
function ArticleEditor({article,onSave,onClose}){
 const [title,setTitle]=useState(article?.title||""),[category,setCategory]=useState(article?.category||"tv"),[summary,setSummary]=useState(article?.summary||""),[content,setContent]=useState(article?.content_md||""),[busy,setBusy]=useState(false),[err,setErr]=useState("");
 const submit=async e=>{e.preventDefault();setBusy(true);setErr("");try{await onSave({id:article?.id,title:title.trim(),category,summary,content_md:content})}catch(e){setErr(e.message)}finally{setBusy(false)}};
 return <form className="editor-form" onSubmit={submit}><label>عنوان مقاله</label><input value={title} onChange={e=>setTitle(e.target.value)} required/><label>حوزه</label><select value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select><label>خلاصه</label><textarea rows="2" value={summary} onChange={e=>setSummary(e.target.value)}/><label>متن مقاله (Markdown)</label><textarea rows="16" value={content} onChange={e=>setContent(e.target.value)} required/><p className="muted">برای تیتر از ##، فهرست از - و جدول از قالب Markdown استفاده کنید.</p>{err&&<p className="form-error">{err}</p>}<div className="actions"><Button variant="filled" type="submit" loading={busy}>ذخیره پیش‌نویس</Button><Button onClick={onClose}>انصراف</Button></div></form>
}
function UploadForm({onSave}){const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[file,setFile]=useState(null),[err,setErr]=useState(""),[busy,setBusy]=useState(false);return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await onSave({title,description,file})}catch(e){setErr(e.message)}finally{setBusy(false)}}}><label>عنوان سند</label><input value={title} onChange={e=>setTitle(e.target.value)} required/><label>توضیحات</label><textarea value={description} onChange={e=>setDescription(e.target.value)}/><label>فایل</label><input type="file" onChange={e=>setFile(e.target.files?.[0])} required accept=".pdf,.xlsx,.xls,.docx,.doc,.pptx,.ppt,.csv,.png,.jpg,.jpeg,.webp"/>{err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>بارگذاری و ثبت</Button></form>}
function InviteForm({onSave}){const [email,setEmail]=useState(""),[err,setErr]=useState(""),[busy,setBusy]=useState(false);return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await onSave(email.trim().toLowerCase())}catch(e){setErr(e.message)}finally{setBusy(false)}}}><p className="muted">دعوت‌نامه برای کاربر ارسال می‌شود و خودش رمز عبورش را تعیین می‌کند. دسترسی اولیه کاربر عادی است.</p><label>ایمیل سازمانی</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/>{err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>ارسال دعوت‌نامه</Button></form>}
function DashboardForm({onSave}){const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[category,setCategory]=useState("tv"),[confidentiality,setConfidentiality]=useState("internal"),[value,setValue]=useState(""),[widgetTitle,setWidgetTitle]=useState("شاخص اصلی"),[note,setNote]=useState(""),[published,setPublished]=useState(false),[err,setErr]=useState(""),[busy,setBusy]=useState(false);return <form className="editor-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await onSave({title,description,category,confidentiality,published,widgets:[{type:"metric",title:widgetTitle,value,note}]})}catch(e){setErr(e.message)}finally{setBusy(false)}}}><label>عنوان داشبورد</label><input value={title} onChange={e=>setTitle(e.target.value)} required/><label>توضیحات</label><textarea value={description} onChange={e=>setDescription(e.target.value)}/><label>حوزه</label><select value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}<option value="general">عمومی</option></select><label>سطح دسترسی</label><select value={confidentiality} onChange={e=>setConfidentiality(e.target.value)}><option value="internal">داخلی</option><option value="restricted">محدود</option></select><label>عنوان شاخص</label><input value={widgetTitle} onChange={e=>setWidgetTitle(e.target.value)} required/><label>مقدار شاخص</label><input value={value} onChange={e=>setValue(e.target.value)}/><label>توضیح شاخص</label><input value={note} onChange={e=>setNote(e.target.value)}/><label className="inline-check"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> انتشار پس از ذخیره</label>{err&&<p className="form-error">{err}</p>}<Button variant="filled" type="submit" loading={busy}>ذخیره داشبورد</Button></form>}
function UserRow({user:u,current,onSave}){const [role,setRole]=useState(u.role||"learner"),[busy,setBusy]=useState(false);return <tr><td>{u.display_name||"—"}</td><td dir="ltr">{u.email||"—"}</td><td><select value={role} disabled={u.id===current} onChange={e=>setRole(e.target.value)}><option value="learner">کاربر</option><option value="instructor">نویسنده</option><option value="admin">مدیر</option></select></td><td>{u.email_confirmed_at?"فعال":u.invited_at?"دعوت‌نامه ارسال شده":"در انتظار تأیید"}</td><td>{faDate(u.last_sign_in_at)}</td><td><Button size="sm" disabled={u.id===current||busy||role===u.role} loading={busy} onClick={async()=>{setBusy(true);try{await onSave(u.id,role)}finally{setBusy(false)}}}>ثبت</Button></td></tr>}
export default App;
