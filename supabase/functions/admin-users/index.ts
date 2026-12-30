
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = new Set(["https://irmosaka.github.io"]);

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function jsonResponse(body: unknown, status = 200, origin = "") {
  const headers = new Headers(corsHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

const allowedRoles = new Set(["learner", "instructor", "admin"]);

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  let stage = "request";

  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }
    return new Response("ok", {
      headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin },
    });
  }

  if (!ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: "Origin not allowed." }, 403, origin);
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, origin);
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("admin-users configuration error:", {
      stage: "configuration",
      hasSupabaseUrl: Boolean(SUPABASE_URL),
      hasServiceRoleKey: Boolean(SERVICE_ROLE_KEY),
    });
    return jsonResponse({ error: "Server function is not configured." }, 500, origin);
  }

  try {
    // --------------------------------------------------
    // 1. AUTHENTICATION
    // --------------------------------------------------

    stage = "authentication";

    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();

    if (!token) {
      return jsonResponse({ error: "Authentication required." }, 401, origin);
    }

    const publicApiKey =
      Deno.env.get("SUPABASE_ANON_KEY") ??
      req.headers.get("apikey") ??
      "";

    if (!publicApiKey) {
      console.error("admin-users configuration error:", {
        stage: "public_api_key",
        hasAnonKey: false,
      });
      return jsonResponse({ error: "Public API configuration is missing." }, 500, origin);
    }

    const callerClient = createClient(SUPABASE_URL, publicApiKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: callerData, error: callerError } =
      await callerClient.auth.getUser(token);

    if (callerError || !callerData.user) {
      console.warn("admin-users authentication rejected:", {
        stage,
        code: callerError?.code ?? null,
        message: callerError?.message ?? "No user returned",
      });
      return jsonResponse({ error: "Invalid or expired session." }, 401, origin);
    }

    // --------------------------------------------------
    // 2. PRIVILEGED CLIENT
    // --------------------------------------------------

    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    stage = "admin_profile_lookup";

    const { data: callerProfile, error: profileError } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", callerData.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Admin profile lookup failed:", {
        code: profileError.code,
        message: profileError.message,
        details: profileError.details,
        hint: profileError.hint,
        userId: callerData.user.id,
      });
      return jsonResponse({
        error: "خطا در خواندن سطح دسترسی مدیر؛ جزئیات در لاگ تابع ثبت شده است.",
      }, 500, origin);
    }

    if (callerProfile?.role !== "admin") {
      console.warn("Admin access denied:", {
        userId: callerData.user.id,
        role: callerProfile?.role ?? null,
      });
      return jsonResponse({ error: "Administrator access required." }, 403, origin);
    }

    // --------------------------------------------------
    // 3. REQUEST BODY
    // --------------------------------------------------

    stage = "request_body";

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "Invalid request body." }, 400, origin);
    }

    // --------------------------------------------------
    // 4. TRIGGER MARKET DATA COLLECTION (ADMIN ONLY)
    // --------------------------------------------------
    if (body.action === "refresh_market_data") {
      stage = "refresh_market_data";
      const githubToken = Deno.env.get("MARKET_GITHUB_TOKEN");
      if (!githubToken) {
        return jsonResponse({
          error: "اتصال اجرای جمع‌آوری تنظیم نشده است. مدیر سامانه باید کلید MARKET_GITHUB_TOKEN را در Secrets تابع ثبت کند.",
        }, 503, origin);
      }

      const headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "AV-Marketing-Academy",
      };

      const runsResponse = await fetch(
        "https://api.github.com/repos/irmosaka/AV-Marketing-Academy/actions/runs?branch=main&status=in_progress&per_page=20",
        { headers },
      );
      if (!runsResponse.ok) {
        const detail = await runsResponse.text();
        console.error("Market collection status lookup failed:", runsResponse.status, detail);
        return jsonResponse({ error: "وضعیت اجرای قبلی قابل بررسی نیست؛ کمی بعد دوباره تلاش کنید." }, 502, origin);
      }
      const runsPayload = await runsResponse.json();
      const activeRun = (runsPayload.workflow_runs ?? []).find(
        (run: any) => run.name === "AV Market Intelligence collection",
      );
      if (activeRun) {
        return jsonResponse({
          success: true,
          already_running: true,
          run_url: activeRun.html_url,
          message: "Market data collection is already running.",
        }, 200, origin);
      }

      const dispatchResponse = await fetch(
        "https://api.github.com/repos/irmosaka/AV-Marketing-Academy/actions/workflows/market-intelligence.yml/dispatches",
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ ref: "main", inputs: { collect: "both" } }),
        },
      );
      if (!dispatchResponse.ok) {
        const detail = await dispatchResponse.text();
        console.error("Market collection dispatch failed:", dispatchResponse.status, detail);
        return jsonResponse({ error: "ارسال فرمان جمع‌آوری به GitHub ناموفق بود؛ سطح دسترسی کلید را بررسی کنید." }, 502, origin);
      }
      return jsonResponse({
        success: true,
        already_running: false,
        message: "Market data collection has been queued.",
      }, 202, origin);
    }

    // --------------------------------------------------
    // 4. LIST USERS
    // --------------------------------------------------

    if (body.action === "list") {
      stage = "list_users";

      const allUsers: any[] = [];
      const perPage = 500;

      for (let page = 1; page <= 20; page++) {
        const { data, error } = await adminClient.auth.admin.listUsers({
          page,
          perPage,
        });

        if (error) throw error;

        const batch = data.users ?? [];
        allUsers.push(...batch);

        if (batch.length < perPage) break;
      }

      stage = "list_profiles";

      const { data: profiles, error: profilesError } = await adminClient
        .from("profiles")
        .select(
          "id, display_name, role, can_view_supply_chain, can_manage_supply_chain, can_upload_price_index",
        );

      if (profilesError) throw profilesError;

      const profileMap = new Map(
        (profiles ?? []).map((p) => [p.id, p]),
      );

      const users = allUsers.map((u) => {
        const p = profileMap.get(u.id);

        return {
          id: u.id,
          email: u.email ?? "",
          display_name:
            p?.display_name ??
            (u.user_metadata?.display_name as string | undefined) ??
            "",
          role: p?.role ?? "learner",

          can_view_supply_chain: p?.can_view_supply_chain ?? false,
          can_manage_supply_chain: p?.can_manage_supply_chain ?? false,
          can_upload_price_index: p?.can_upload_price_index ?? false,

          email_confirmed_at: u.email_confirmed_at ?? null,
          invited_at: u.invited_at ?? null,
          last_sign_in_at: u.last_sign_in_at ?? null,
          created_at: u.created_at,
        };
      }).sort((a, b) => String(a.email).localeCompare(String(b.email)));

      return jsonResponse({ users }, 200, origin);
    }

    // --------------------------------------------------
    // 5. GET INVITATION EMAIL TEMPLATE
    // --------------------------------------------------

    if (body.action === "invite_template_get") {
      stage = "invite_template_get";

      const { data, error } = await adminClient
        .from("invite_email_settings")
        .select("subject,title,body,closing,signature")
        .eq("id", "default")
        .maybeSingle();

      if (error) throw error;

      return jsonResponse({ template: data }, 200, origin);
    }

    // --------------------------------------------------
    // 6. SAVE INVITATION EMAIL TEMPLATE
    // --------------------------------------------------

    if (body.action === "invite_template_save") {
      stage = "invite_template_save";

      const t = body.template ?? {};
      const fields = ["subject", "title", "body", "closing", "signature"];

      if (
        fields.some(
          (key) =>
            typeof t[key] !== "string" ||
            !t[key].trim() ||
            t[key].length > (key === "body" ? 5000 : 300),
        )
      ) {
        return jsonResponse({
          error: "همه فیلدها باید تکمیل شوند و طول متن در محدوده مجاز باشد.",
        }, 400, origin);
      }

      const { error } = await adminClient
        .from("invite_email_settings")
        .upsert(
          {
            id: "default",
            subject: t.subject.trim(),
            title: t.title.trim(),
            body: t.body.trim(),
            closing: t.closing.trim(),
            signature: t.signature.trim(),
            updated_at: new Date().toISOString(),
            updated_by: callerData.user.id,
          },
          { onConflict: "id" },
        );

      if (error) throw error;

      return jsonResponse({ success: true }, 200, origin);
    }

    // --------------------------------------------------
    // 7. INVITE USER WITH SUPPLY CHAIN PERMISSIONS
    // --------------------------------------------------

    if (body.action === "invite") {
      stage = "invite_validation";

      const email =
        typeof body.email === "string"
          ? body.email.trim().toLowerCase()
          : "";

      if (!isValidEmail(email)) {
        return jsonResponse({ error: "ایمیل معتبر وارد کنید." }, 400, origin);
      }

      const canViewSupplyChain =
        body.can_view_supply_chain === true;

      const canManageSupplyChain =
        body.can_manage_supply_chain === true;
      const canUploadPriceIndex = body.can_upload_price_index === true;

      if (canManageSupplyChain && !canViewSupplyChain) {
        return jsonResponse({
          error: "برای اعطای مجوز مدیریت پایپ، ابتدا باید مجوز مشاهده فعال باشد.",
        }, 400, origin);
      }

      const displayName =
        email.split("@")[0]
          .replace(/[._-]+/g, " ")
          .trim()
          .slice(0, 120) || "کاربر جدید";

      // Read invitation template
      stage = "invite_template_read";

      const { data: inviteTemplateRow, error: inviteTemplateError } =
        await adminClient
          .from("invite_email_settings")
          .select("subject,title,body,closing,signature")
          .eq("id", "default")
          .maybeSingle();

      if (inviteTemplateError) throw inviteTemplateError;

      const inviteTemplate = inviteTemplateRow ?? {
        subject: "دعوت‌نامه عضویت در آکادمی تخصصی صوتی و تصویری",
        title: "به آکادمی تخصصی صوتی و تصویری خوش آمدید",
        body: "شما به عضویت در آکادمی تخصصی صوتی و تصویری انتخاب دعوت شده‌اید.",
        closing: "با آرزوی موفقیت و یادگیری مستمر",
        signature: "آکادمی تخصصی صوتی و تصویری انتخاب",
      };

      // Send invitation
      stage = "invite_user_by_email";

      const { data: inviteData, error: inviteError } =
        await adminClient.auth.admin.inviteUserByEmail(
          email,
          {
            data: {
              display_name: displayName,
              invite_subject: inviteTemplate.subject,
              invite_title: inviteTemplate.title,
              invite_body: inviteTemplate.body,
              invite_closing: inviteTemplate.closing,
              invite_signature: inviteTemplate.signature,
            },
            redirectTo:
              "https://irmosaka.github.io/AV-Marketing-Academy/",
          },
        );

      if (inviteError) {
        console.error("admin-users invite provider error:", {
          stage,
          name: inviteError.name ?? null,
          message: inviteError.message,
          status: inviteError.status ?? null,
          code: inviteError.code ?? null,
        });

        const providerMessage = inviteError.message || "Unknown invitation provider error";
        const alreadyExists = /already|registered|exists/i.test(providerMessage);
        const rateLimited = /rate.?limit|too many|email.?send|over_email_send_rate_limit/i.test(providerMessage);
        const msg = alreadyExists
          ? "برای این ایمیل قبلاً حساب کاربری ایجاد یا دعوت شده است. ابتدا فهرست کاربران را بررسی کنید."
          : rateLimited
            ? "محدودیت ارسال ایمیل دعوت اعمال شده است. کمی بعد دوباره تلاش کنید یا تنظیمات SMTP و محدودیت ارسال ایمیل Supabase را بررسی کنید."
            : "ارسال دعوت‌نامه از سرویس احراز هویت ناموفق بود: " + providerMessage;

        return jsonResponse({
          error: msg,
          provider_code: inviteError.code ?? null,
          provider_status: inviteError.status ?? null,
        }, alreadyExists ? 409 : rateLimited ? 429 : 502, origin);
      }

      if (!inviteData.user) {
        return jsonResponse({
          error: "حساب کاربر ایجاد شد اما پاسخ دعوت‌نامه کامل نبود؛ فهرست کاربران را بررسی کنید.",
        }, 502, origin);
      }

      // Create/update profile and permissions
      stage = "invite_profile_upsert";

      const { error: upsertError } = await adminClient
        .from("profiles")
        .upsert(
          {
            id: inviteData.user.id,
            display_name: displayName,
            role: "learner",
            can_view_supply_chain: canViewSupplyChain,
            can_manage_supply_chain: canManageSupplyChain,
            can_upload_price_index: canUploadPriceIndex,
          },
          { onConflict: "id" },
        );

      if (upsertError) {
        console.error("admin-users invite profile upsert failed:", {
          stage,
          code: upsertError.code,
          message: upsertError.message,
          details: upsertError.details,
          hint: upsertError.hint,
          userId: inviteData.user.id,
        });

        return jsonResponse({
          error: "دعوت‌نامه ارسال شد، اما ثبت پروفایل کامل نشد. مدیر باید پروفایل را بررسی کند.",
          user_created: true,
          user_id: inviteData.user.id,
        }, 500, origin);
      }

      return jsonResponse({
        success: true,
        user_id: inviteData.user.id,
        email,
        role: "learner",
        can_view_supply_chain: canViewSupplyChain,
        can_manage_supply_chain: canManageSupplyChain,
        can_upload_price_index: canUploadPriceIndex,
      }, 200, origin);
    }

    // --------------------------------------------------
    // RESET USER PASSWORD (ADMIN ONLY)
    // --------------------------------------------------

    if (body.action === "reset_password") {
      stage = "reset_password_validation";

      const targetId =
        typeof body.user_id === "string" ? body.user_id.trim() : "";
      const password =
        typeof body.password === "string" ? body.password : "";

      if (!targetId) {
        return jsonResponse({ error: "شناسه کاربر معتبر نیست." }, 400, origin);
      }
      if (password.length < 8 || password.length > 128) {
        return jsonResponse({ error: "رمز جدید باید حداقل ۸ و حداکثر ۱۲۸ کاراکتر باشد." }, 400, origin);
      }

      stage = "reset_password_target_lookup";
      const { data: targetData, error: targetLookupError } =
        await adminClient.auth.admin.getUserById(targetId);

      if (targetLookupError) throw targetLookupError;
      if (!targetData.user) {
        return jsonResponse({ error: "کاربر موردنظر پیدا نشد." }, 404, origin);
      }

      stage = "reset_password_update";
      const { error: passwordUpdateError } =
        await adminClient.auth.admin.updateUserById(targetId, {
          password,
        });

      if (passwordUpdateError) {
        console.error("admin-users password reset failed:", {
          stage,
          userId: targetId,
          code: passwordUpdateError.code ?? null,
          message: passwordUpdateError.message,
        });
        throw passwordUpdateError;
      }

      console.info("admin-users password reset completed:", {
        userId: targetId,
        performedBy: callerData.user.id,
      });

      return jsonResponse({ success: true, user_id: targetId }, 200, origin);
    }

    // --------------------------------------------------
    // 8. DELETE USER
    // --------------------------------------------------

    if (body.action === "delete") {
      stage = "delete_user_validation";
      const targetId = typeof body.user_id === "string" ? body.user_id.trim() : "";
      if (!targetId) return jsonResponse({ error: "شناسه کاربر معتبر نیست." }, 400, origin);
      if (targetId === callerData.user.id) {
        return jsonResponse({ error: "امکان حذف حساب خودتان وجود ندارد." }, 400, origin);
      }

      stage = "delete_user_profile_lookup";
      const { data: target, error: targetError } = await adminClient
        .from("profiles").select("id, role").eq("id", targetId).maybeSingle();
      if (targetError) throw targetError;

      if (target?.role === "admin") {
        const { count, error: countError } = await adminClient
          .from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
        if (countError) throw countError;
        if ((count ?? 0) <= 1) {
          return jsonResponse({ error: "حذف آخرین مدیر سامانه مجاز نیست. ابتدا مدیر دیگری تعیین کنید." }, 409, origin);
        }
      }

      stage = "delete_auth_user";
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
      if (deleteError) {
        console.error("admin-users delete user failed:", { stage, userId: targetId, code: deleteError.code ?? null, message: deleteError.message });
        throw deleteError;
      }
      return jsonResponse({ success: true, user_id: targetId }, 200, origin);
    }

    // --------------------------------------------------
    // 8. UPDATE USER FEATURE PERMISSIONS
    // --------------------------------------------------

    if (body.action === "set_permissions") {
      stage = "set_permissions_validation";
      const targetId = typeof body.user_id === "string" ? body.user_id.trim() : "";
      const canView = body.can_view_supply_chain === true;
      const canManage = body.can_manage_supply_chain === true;
      const canUploadPriceIndex = body.can_upload_price_index === true;
      if (!targetId) return jsonResponse({ error: "شناسه کاربر معتبر نیست." }, 400, origin);
      if (canManage && !canView) {
        return jsonResponse({ error: "مجوز مدیریت پایپ مستلزم مجوز مشاهده است." }, 400, origin);
      }
      const { data: target, error: targetError } = await adminClient
        .from("profiles").select("id").eq("id", targetId).maybeSingle();
      if (targetError) throw targetError;
      if (!target) return jsonResponse({ error: "پروفایل کاربر پیدا نشد." }, 404, origin);
      const { error: updateError } = await adminClient.from("profiles").update({
        can_view_supply_chain: canView,
        can_manage_supply_chain: canManage,
        can_upload_price_index: canUploadPriceIndex,
      }).eq("id", targetId);
      if (updateError) throw updateError;
      return jsonResponse({ success: true, user_id: targetId }, 200, origin);
    }

    // --------------------------------------------------
    // 9. CHANGE USER ACADEMY ROLE
    // --------------------------------------------------

    if (body.action === "set_role") {
      stage = "set_role_validation";

      const targetId =
        typeof body.user_id === "string" ? body.user_id : "";

      const role =
        typeof body.role === "string" ? body.role : "";

      if (!targetId || !allowedRoles.has(role)) {
        return jsonResponse({
          error: "شناسه کاربر یا نقش معتبر نیست.",
        }, 400, origin);
      }

      if (targetId === callerData.user.id) {
        return jsonResponse({
          error: "برای جلوگیری از قفل‌شدن پنل، تغییر نقش حساب خودتان از این بخش مجاز نیست.",
        }, 400, origin);
      }

      const { data: target, error: targetError } = await adminClient
        .from("profiles")
        .select("id, role")
        .eq("id", targetId)
        .maybeSingle();

      if (targetError) throw targetError;

      if (!target) {
        return jsonResponse({
          error: "پروفایل کاربر پیدا نشد.",
        }, 404, origin);
      }

      if (target.role === "admin" && role !== "admin") {
        const { count, error: countError } = await adminClient
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "admin");

        if (countError) throw countError;

        if ((count ?? 0) <= 1) {
          return jsonResponse({
            error: "نقش آخرین مدیر سامانه قابل تنزل نیست.",
          }, 409, origin);
        }
      }

      const { error: updateError } = await adminClient
        .from("profiles")
        .update({ role })
        .eq("id", targetId);

      if (updateError) throw updateError;

      return jsonResponse({
        success: true,
        user_id: targetId,
        role,
      }, 200, origin);
    }

    // --------------------------------------------------
    // 10. UNKNOWN ACTION
    // --------------------------------------------------

    return jsonResponse({ error: "Unknown action." }, 400, origin);

  } catch (error) {
    console.error("admin-users function error:", {
      stage,
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : null,
    });

    return jsonResponse({
      error: "خطای داخلی در سرویس مدیریت کاربران رخ داد.",
    }, 500, origin);
  }
});
