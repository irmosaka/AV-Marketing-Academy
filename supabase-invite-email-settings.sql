-- Editable Persian invitation email content, managed from the academy admin panel.
create table if not exists public.invite_email_settings (
  id text primary key default 'default' check (id = 'default'),
  subject text not null,
  title text not null,
  body text not null,
  closing text not null,
  signature text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.invite_email_settings enable row level security;
revoke all on public.invite_email_settings from anon, authenticated;
grant select, insert, update on public.invite_email_settings to service_role;
grant usage on schema public to service_role;
insert into public.invite_email_settings(id,subject,title,body,closing,signature)
values (
 'default',
 'دعوت‌نامه عضویت در آکادمی تخصصی صوتی و تصویری',
 'به آکادمی تخصصی صوتی و تصویری خوش آمدید',
 'شما به عضویت در آکادمی تخصصی صوتی و تصویری انتخاب دعوت شده‌اید.\n\nاین آکادمی با هدف توسعه دانش تخصصی، ارتقای مهارت‌های حرفه‌ای و ایجاد بستری یکپارچه برای یادگیری و تبادل دانش در حوزه محصولات صوتی و تصویری، فناوری و بازاریابی راه‌اندازی شده است.\n\nپس از فعال‌سازی، می‌توانید به محتوای آموزشی، منابع تخصصی و دانش‌نامه آکادمی دسترسی داشته باشید.',
 'با آرزوی موفقیت و یادگیری مستمر',
 'آکادمی تخصصی صوتی و تصویری انتخاب'
)
on conflict(id) do nothing;
