const RESET_SECONDS = 60 * 15;
const GENERIC_MESSAGE = "Forgot Password is still under development and does not send real emails yet.";

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS,
  });
}

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function validEmail(email) {
  if (email.length > 254) return false;
  const [local = "", domain = "", ...extra] = email.split("@");
  if (extra.length || !local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain);
}

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function sendResetEmail(env, toEmail, username, resetUrl) {
  const subject = "Neon Outpost — Reset Your Password";
  const html = `
        <div style="font-family:Inter,Arial,sans-serif;background:#071019;color:#eef8f7;padding:24px;border:1px solid #1d4e52;">
          <h2 style="margin:0 0 12px;color:#43f4d0;letter-spacing:0.08em;">NEON OUTPOST</h2>
          <p style="margin:0 0 14px;">Hello <strong>${escapeHtml(username)}</strong>,</p>
          <p style="margin:0 0 20px;">We received a request to reset your password. This link expires in 15 minutes and can only be used once.</p>
          <p style="margin:0 0 22px;">
            <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 20px;background:#43f4d0;color:#041215;text-decoration:none;font-weight:700;letter-spacing:0.08em;">RESET PASSWORD</a>
          </p>
          <p style="margin:0;color:#8aa4a6;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
        </div>
      `;
  const text = `Hello ${username},\n\nReset your Neon Outpost password using this link (expires in 15 minutes):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`;

  // Brevo (free 300 emails/day, works with a verified Gmail sender — no domain required).
  if (env.BREVO_API_KEY && env.BREVO_FROM_EMAIL) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: env.BREVO_FROM_NAME || "Neon Outpost",
          email: env.BREVO_FROM_EMAIL,
        },
        to: [{ email: toEmail, name: username }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error("Failed to send password reset email via Brevo", response.status, errorText);
      return false;
    }
    return true;
  }

  // Resend fallback (requires a verified custom domain to deliver to all addresses).
  const apiKey = env.RESEND_API_KEY;
  const fromEmail = env.RESEND_FROM_EMAIL;
  if (!apiKey || !fromEmail) {
    // Local dev fallback: never return the token in the HTTP response.
    console.info(`[password-reset] Reset link for ${username} <${toEmail}>: ${resetUrl}`);
    return false;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject,
      html,
      text,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    console.error("Failed to send password reset email via Resend", response.status, errorText);
    return false;
  }
  return true;
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  const email = normalizeEmail(body.email);
  if (!validEmail(email)) {
    return json({ error: "Enter a valid email address." }, 400);
  }

  try {
    const user = await env.LEADERBOARD_DB.prepare(`
      SELECT id, username, email, status
      FROM users
      WHERE email = ?1 COLLATE NOCASE
        AND status = 'active'
      LIMIT 1
    `).bind(email).first();

    if (user) {
      const now = Math.floor(Date.now() / 1000);
      const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await sha256Hex(token);

      await env.LEADERBOARD_DB.prepare(`
        DELETE FROM password_resets
        WHERE user_id = ?1 OR expires_at <= ?2 OR used_at IS NOT NULL
      `).bind(user.id, now).run();

      await env.LEADERBOARD_DB.prepare(`
        INSERT INTO password_resets (token_hash, user_id, expires_at, created_at)
        VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
      `).bind(tokenHash, user.id, now + RESET_SECONDS).run();

      const origin = new URL(request.url).origin;
      const resetUrl = `${origin}/?reset=${encodeURIComponent(token)}`;
      await sendResetEmail(env, user.email, user.username, resetUrl);
    }

    return json({ success: true, message: GENERIC_MESSAGE });
  } catch (error) {
    console.error("Unable to start password reset", error);
    return json({ error: "Password reset is temporarily unavailable." }, 500);
  }
}

export function onRequestGet() {
  return json({ error: "Use POST to request a password reset." }, 405);
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: "POST, OPTIONS",
      "Cache-Control": "no-store",
    },
  });
}
