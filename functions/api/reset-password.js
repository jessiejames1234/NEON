const PBKDF2_ITERATIONS = 100_000;
const PASSWORD_HASH_BYTES = 32;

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

function bytesToBase64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: PBKDF2_ITERATIONS,
    },
    passwordKey,
    PASSWORD_HASH_BYTES * 8,
  );
  return bytesToBase64(new Uint8Array(derivedBits));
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

  const token = String(body.token ?? "").trim();
  const password = String(body.password ?? "");

  if (!token || token.length < 20) {
    return json({ error: "Invalid or expired reset link." }, 400);
  }
  if (password.length < 7 || password.length > 16 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    return json({ error: "Password must be 7–16 characters and contain at least 1 letter and 1 number." }, 400);
  }

  try {
    const tokenHash = await sha256Hex(token);
    const now = Math.floor(Date.now() / 1000);

    const record = await env.LEADERBOARD_DB.prepare(`
      SELECT pr.token_hash, pr.user_id, u.status
      FROM password_resets pr
      JOIN users u ON u.id = pr.user_id
      WHERE pr.token_hash = ?1
        AND pr.used_at IS NULL
        AND pr.expires_at > ?2
      LIMIT 1
    `).bind(tokenHash, now).first();

    if (!record || record.status !== "active") {
      return json({ error: "Invalid or expired reset link. Please request a new one." }, 400);
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const passwordHash = await hashPassword(password, salt);

    await env.LEADERBOARD_DB.prepare(`
      UPDATE users
      SET password_hash = ?1,
          password_salt = ?2,
          password_iterations = ?3,
          password_algorithm = 'PBKDF2-SHA256',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?4
    `).bind(passwordHash, bytesToBase64(salt), PBKDF2_ITERATIONS, record.user_id).run();

    await env.LEADERBOARD_DB.prepare(`
      UPDATE password_resets
      SET used_at = CURRENT_TIMESTAMP
      WHERE token_hash = ?1
    `).bind(tokenHash).run();

    await env.LEADERBOARD_DB.prepare(`
      DELETE FROM sessions
      WHERE user_id = ?1
    `).bind(record.user_id).run();

    return json({ success: true, message: "Password updated successfully. You can log in now." });
  } catch (error) {
    console.error("Unable to reset password", error);
    return json({ error: "Password reset is temporarily unavailable." }, 500);
  }
}

export function onRequestGet() {
  return json({ error: "Use POST to reset your password." }, 405);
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
