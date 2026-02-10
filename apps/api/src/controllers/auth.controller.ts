import { Context } from 'hono';
import { AuthService } from '../services/auth.service';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { getAuth } from '@hono/clerk-auth';
import { verifyToken, createClerkClient } from '@clerk/backend';
import { logger } from '../logger';

import { ClerkAuth } from '../types';

export class AuthController {
  static async renderVerifyPage(c: Context) {
    const code = c.req.query('code') || '';
    const publishableKey = c.env.CLERK_PUBLISHABLE_KEY;

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Finlog CLI Verification</title>
        <script
          async
          crossorigin="anonymous"
          data-clerk-publishable-key="${publishableKey}"
          src="https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js"
          type="text/javascript"
        ></script>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; background-color: #f5f5f5; }
          .card { background: white; padding: 2rem; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 100%; max-width: 400px; text-align: center; }
          h1 { margin-top: 0; color: #333; }
          input { width: 100%; padding: 10px; margin: 10px 0; border: 1px solid #ddd; border-radius: 4px; font-size: 16px; box-sizing: border-box; text-align: center; letter-spacing: 2px; text-transform: uppercase; }
          button { background-color: #000; color: white; border: none; padding: 10px 20px; border-radius: 4px; font-size: 16px; cursor: pointer; width: 100%; }
          button:hover { opacity: 0.9; }
          button:disabled { background-color: #ccc; cursor: not-allowed; }
          .error { color: #d32f2f; margin-top: 10px; font-size: 14px; }
          .success { color: #2e7d32; margin-top: 10px; font-size: 14px; }
          #user-info { margin-bottom: 20px; font-size: 14px; color: #666; }
        </style>
      </head>
      <body>
        <div class="card">
          <h1>Finlog CLI</h1>
          <div id="app-content">
            <p>Loading...</p>
          </div>
        </div>

        <script>
          window.addEventListener("load", async function () {
            await Clerk.load();

            if (!Clerk.user) {
              document.getElementById("app-content").innerHTML = "<p>Redirecting to sign in...</p>";
              Clerk.openSignIn();
            } else {
              const userEmail = Clerk.user.primaryEmailAddress.emailAddress;
              const prefilledCode = "${code}";
              
              const content = \`
                <div id="user-info">Signed in as: <strong>\${userEmail}</strong></div>
                <p>Enter the code displayed in your terminal to log in.</p>
                <input type="text" id="code-input" placeholder="ABC-123" value="\${prefilledCode}" maxlength="7">
                <button id="verify-btn">Verify Device</button>
                <div id="message"></div>
              \`;
              document.getElementById("app-content").innerHTML = content;

              document.getElementById("verify-btn").addEventListener("click", async () => {
                const btn = document.getElementById("verify-btn");
                const msg = document.getElementById("message");
                const code = document.getElementById("code-input").value;
                
                btn.disabled = true;
                btn.innerText = "Verifying...";
                msg.innerText = "";
                msg.className = "";

                try {
                  const token = await Clerk.session.getToken();
                  const res = await fetch('/auth/cli/verify', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': \`Bearer \${token}\`
                    },
                    body: JSON.stringify({ user_code: code })
                  });

                  const data = await res.json();
                  
                  if (res.ok) {
                    msg.innerText = "Success! You can close this window.";
                    msg.className = "success";
                    btn.innerText = "Verified";
                  } else {
                    throw new Error(data.error || "Verification failed");
                  }
                } catch (err) {
                  msg.innerText = err.message;
                  msg.className = "error";
                  btn.disabled = false;
                  btn.innerText = "Verify Device";
                }
              });
            }
          });
        </script>
      </body>
      </html>
    `;

    return c.html(html);
  }

  static async start(c: Context) {
    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });
    const baseUrl = new URL(c.req.url).origin;

    try {
      const service = new AuthService(db);
      const result = await service.startCliLogin(baseUrl);
      return c.json(result);
    } finally {
      await queryClient.end();
    }
  }

  static async verify(c: Context) {
    let userId: string | undefined;

    // 1. Try standard Hono/Clerk way
    const auth = (c.get('clerkAuth') || getAuth(c)) as ClerkAuth;
    if (auth?.userId) {
      userId = auth.userId;
    }

    // 2. Fallback to manual verification
    if (!userId) {
      const authHeader = c.req.header('Authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
          const verified = await verifyToken(token, {
            secretKey: c.env.CLERK_SECRET_KEY,
            jwtKey: c.env.CLERK_JWT_KEY,
          });
          userId = verified.sub;
        } catch (err) {
          logger.warn({ err }, 'Manual token verification failed');
        }
      }
    }

    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    // Fetch user details from Clerk
    const clerk = createClerkClient({ secretKey: c.env.CLERK_SECRET_KEY });
    const clerkUser = await clerk.users.getUser(userId);
    const email = clerkUser.emailAddresses.find(
      (e) => e.id === clerkUser.primaryEmailAddressId
    )?.emailAddress;
    const name = clerkUser.fullName || `${clerkUser.firstName} ${clerkUser.lastName}`.trim();

    if (!email) {
      return c.json({ error: 'User has no primary email address' }, 400);
    }

    const { user_code } = await c.req.json<{ user_code: string }>();
    if (!user_code) {
      return c.json({ error: 'user_code is required' }, 400);
    }

    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const service = new AuthService(db);
      const result = await service.verifyCliLogin(user_code, userId, email, name);
      if (!result.success) {
        return c.json({ error: result.error }, 400);
      }
      return c.json({ status: 'verified' });
    } finally {
      await queryClient.end();
    }
  }

  static async status(c: Context) {
    const requestId = c.req.query('request_id');
    if (!requestId) {
      return c.json({ error: 'request_id is required' }, 400);
    }

    const queryClient = postgres(c.env.DATABASE_URL);
    const db = drizzle(queryClient, { schema });

    try {
      const service = new AuthService(db);
      const result = await service.checkCliStatus(requestId);
      return c.json(result);
    } finally {
      await queryClient.end();
    }
  }
}
