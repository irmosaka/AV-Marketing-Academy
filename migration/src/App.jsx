import { useState } from "react";
import {
  Button, Glass, SearchField, SidebarProvider, Sidebar, SidebarHeader,
  SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel,
  SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton,
  SidebarInset, Toolbar, ToolbarTitle, SegmentedControl
} from "glisse";

const navGroups = [
  { title: "فضای دانش", items: [
    { value: "home", label: "نمای کلی", icon: "⌂" },
    { value: "knowledge", label: "دانشنامه تخصصی", icon: "▤" },
    { value: "insights", label: "هوشمندی کسب‌وکار", icon: "◫" },
    { value: "documents", label: "مرکز اسناد", icon: "▧" }
  ]},
  { title: "مدیریت", items: [
    { value: "admin", label: "مدیریت پرتال", icon: "⚙" }
  ]}
];

const topics = [
  { title: "تلویزیون و نمایشگر", description: "فناوری پنل، پردازش تصویر، سیستم‌عامل و استانداردها", count: "دانش تخصصی" },
  { title: "صوت و آکوستیک", description: "آکوستیک، اسپیکر، ساندبار و تجربه شنیداری", count: "دانش تخصصی" },
  { title: "اکوسیستم هوشمند", description: "پلتفرم‌ها، اتصال‌پذیری و خانه هوشمند", count: "دانش تخصصی" },
  { title: "مدیریت محصول", description: "چرخه عمر محصول، سبد محصول و توسعه بازار", count: "دانش مدیریتی" },
  { title: "بازاریابی و برند", description: "استراتژی، جایگاه‌یابی، کمپین و ارتباطات", count: "دانش مدیریتی" },
  { title: "فروش و خرده‌فروشی", description: "کانال فروش، تجربه فروشگاهی و سیلزتاک", count: "دانش تجاری" }
];

export default function App() {
  const [active, setActive] = useState("home");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const visibleTopics = topics.filter((topic) =>
    (scope === "all" || topic.count === scope) &&
    (topic.title + topic.description).includes(query)
  );

  return (
    <SidebarProvider defaultOpen>
      <div className="app-frame" dir="rtl">
        <Sidebar side="start" collapsible="icon">
          <SidebarHeader>
            <div className="brand">
              <div className="brand-mark">AV<span>+</span></div>
              <div><strong>AV INTELLIGENCE</strong><small>KNOWLEDGE WORKSPACE</small></div>
            </div>
          </SidebarHeader>
          <SidebarContent>
            {navGroups.map((group) => (
              <SidebarGroup key={group.title}>
                <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <SidebarMenuItem key={item.value}>
                        <SidebarMenuButton
                          isActive={active === item.value}
                          tooltip={item.label}
                          onClick={() => setActive(item.value)}
                        >
                          <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarFooter>
            <div className="sidebar-foot"><span className="status-dot" /> محیط داخلی سازمان</div>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <div className="workspace">
            <Toolbar aria-label="نوار ابزار پرتال" items={[
              <ToolbarTitle key="title" title="مرکز دانش و هوشمندی" subtitle="AV Intelligence" />,
              "spacer",
              <div className="toolbar-search" key="search">
                <SearchField aria-label="جست‌وجو در دانشنامه" placeholder="جست‌وجو در دانش..." value={query} onValueChange={setQuery} />
              </div>,
              <Button key="profile" aria-label="پروفایل کاربر">کاربر</Button>
            ]} />
            <main className="main-content">
              <section className="hero">
                <div className="hero-copy">
                  <span className="eyebrow">ENTERPRISE KNOWLEDGE PLATFORM</span>
                  <h1>دانش سازمانی، <em>تصمیم بهتر.</em></h1>
                  <p>مرکز یکپارچه دانش تخصصی، مستندات و هوشمندی کسب‌وکار صوتی، تصویری و مارکتینگ.</p>
                </div>
                <div className="hero-orbit" aria-hidden="true"><div className="orbit-core">AV<span>+</span></div></div>
              </section>

              <section className="section-head">
                <div><span className="eyebrow">KNOWLEDGE DOMAINS</span><h2>حوزه‌های دانش</h2><p>برای ورود به هر حوزه، موضوع موردنظر را انتخاب کنید.</p></div>
                <SegmentedControl aria-label="فیلتر حوزه‌های دانش" value={scope} onValueChange={setScope} items={[
                  { value: "all", label: "همه" },
                  { value: "دانش تخصصی", label: "تخصصی" },
                  { value: "دانش مدیریتی", label: "مدیریتی" },
                  { value: "دانش تجاری", label: "تجاری" }
                ]} />
              </section>

              <section className="topic-grid">
                {visibleTopics.map((topic, index) => (
                  <Glass key={topic.title} className="topic-card" interactive style={{ borderRadius: 20, padding: 22 }}>
                    <div className="topic-top"><span className="topic-number">{String(index + 1).padStart(2, "0")}</span><span className="topic-tag">{topic.count}</span></div>
                    <h3>{topic.title}</h3>
                    <p>{topic.description}</p>
                    <span className="topic-link">مشاهده حوزه <b>←</b></span>
                  </Glass>
                ))}
              </section>

              <section className="bottom-grid">
                <Glass className="feature-panel" style={{ borderRadius: 20, padding: 22 }}>
                  <span className="eyebrow">LATEST KNOWLEDGE</span><h2>آخرین مطالب دانشنامه</h2>
                  <p>در مرحله بعد، مقالات موجود از پایگاه داده فعلی در این بخش متصل می‌شوند.</p>
                </Glass>
                <Glass className="feature-panel" style={{ borderRadius: 20, padding: 22 }}>
                  <span className="eyebrow">WORKSPACE STATUS</span><h2>زیرساخت دانش سازمانی</h2>
                  <p>این پوسته React فعلاً مستقل است؛ ورود، داده‌ها و مدیریت کاربران تا زمان تکمیل آزمون‌ها به نسخه فعلی متصل نمی‌شوند.</p>
                </Glass>
              </section>
              <footer className="page-footer">AV Intelligence · Internal Knowledge Platform</footer>
            </main>
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
