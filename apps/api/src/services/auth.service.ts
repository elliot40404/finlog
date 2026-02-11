import { v7 as uuidv7 } from 'uuid';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { eq, and, gt, lt } from 'drizzle-orm';

export class AuthService {
  constructor(private db: PostgresJsDatabase<typeof schema>) {}

  async startCliLogin(baseUrl: string) {
    // Cleanup expired sessions
    await this.db.delete(schema.cliSessions).where(lt(schema.cliSessions.expiresAt, new Date()));

    const requestId = uuidv7();
    const userCode = this.generateUserCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await this.db.insert(schema.cliSessions).values({
      id: requestId,
      userCode,
      status: 'pending',
      expiresAt,
    });

    return {
      requestId,
      userCode,
      verificationUrl: `${baseUrl}/auth/cli/verify-page?code=${userCode}`,
      expiresAt,
    };
  }

  async verifyCliLogin(userCode: string, clerkUserId: string, email: string, name?: string) {
    const session = await this.db.query.cliSessions.findFirst({
      where: and(
        eq(schema.cliSessions.userCode, userCode),
        eq(schema.cliSessions.status, 'pending'),
        gt(schema.cliSessions.expiresAt, new Date())
      ),
    });

    if (!session) {
      return { success: false, error: 'Invalid or expired code' };
    }

    // Resolve or create user
    let user = await this.db.query.users.findFirst({
      where: eq(schema.users.clerkUserId, clerkUserId),
    });

    if (!user) {
      [user] = await this.db
        .insert(schema.users)
        .values({
          id: uuidv7(),
          clerkUserId,
          email,
          name,
        })
        .returning();
    } else {
      // Sync email/name if changed
      await this.db
        .update(schema.users)
        .set({ email, name, updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
    }

    const deviceToken = `finlog_cli_${uuidv7()}`;
    // Store the token directly for simplified retrieval in status poll
    // In production, we'd store a hash and exchange a one-time code
    await this.db
      .update(schema.cliSessions)
      .set({
        userId: user.id,
        status: 'verified',
        deviceTokenHash: deviceToken,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
      })
      .where(eq(schema.cliSessions.id, session.id));

    return { success: true };
  }

  async checkCliStatus(requestId: string) {
    const session = await this.db.query.cliSessions.findFirst({
      where: eq(schema.cliSessions.id, requestId),
    });

    if (!session) return { status: 'not_found' };

    if (session.status === 'verified') {
      return {
        status: 'approved',
        token: session.deviceTokenHash,
      };
    }

    return { status: session.status };
  }

  private generateUserCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
      if (i === 2) code += '-';
    }
    return code;
  }
}
