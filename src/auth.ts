import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { consume, ipFrom, isOverLimit, LIMITS, recordHit } from "@/lib/rate-limit";
import { emailBlockReason } from "@/lib/account-access";
import { randomUUID } from "crypto";
import { isValidProof, needsTwoStep } from "@/lib/two-step";
import type { Session } from "next-auth";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  trustHost: true,
  pages: {
    signIn: "/login",
    verifyRequest: "/login/check-email",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const email = credentials?.email;
        const password = credentials?.password;
        if (typeof email !== "string" || typeof password !== "string") {
          return null;
        }

        // Password guessing: failed attempts are counted per account and
        // per network address, and once either is over its limit every
        // attempt fails — even a correct password — until the window
        // passes. Checked here, not just in the login form, because this
        // endpoint can be called directly.
        const emailKey = `login:email:${email.trim().toLowerCase()}`;
        const ipKey = `login:ip:${ipFrom(request?.headers?.get("x-forwarded-for"))}`;
        if ((await isOverLimit(emailKey, LIMITS.loginEmail)) || (await isOverLimit(ipKey, LIMITS.loginIp))) {
          return null;
        }
        const fail = async () => {
          await recordHit(emailKey);
          await recordHit(ipKey);
          return null;
        };

        const user = await prisma.user.findUnique({ where: { email }, include: { institution: { select: { isActive: true } } } });
        if (!user || !user.passwordHash || !user.isActive) return fail();
        // A suspended school's users can't sign in; Praxxt staff aren't tied to one.
        if (user.role !== "SUPER_ADMIN" && !user.institution.isActive) return fail();

        const passwordMatches = await bcrypt.compare(password, user.passwordHash);
        if (!passwordMatches) return fail();

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM,
    }),
  ],
  callbacks: {
    // Called before a sign-in link is emailed: caps how many links one
    // address can be sent, so the endpoint can't be used to flood an inbox.
    // Also refuses deactivated accounts and suspended schools for the
    // emailed link, which (unlike the password) has no check of its own.
    async signIn({ user, email }) {
      if (user?.email && (await emailBlockReason(user.email))) return false;
      if (email?.verificationRequest) {
        const address = user?.email ?? "";
        if (address && !(await consume(`magic:email:${address.toLowerCase()}`, LIMITS.magicLinkEmail))) {
          return false;
        }
      }
      return true;
    },
    // Every sign-in gets a random id, and starts unchecked until the person
    // enters a code from their authenticator app (src/app/two-step). The
    // page that checks the code hands back a proof only the server can make
    // for this sign-in id, which is what marks the session as checked.
    jwt({ token, user, trigger, session }) {
      if (user?.id) {
        token.id = user.id;
        token.role = user.role;
        token.sid = randomUUID();
        token.twoStep = !needsTwoStep(user.role);
      }
      if (trigger === "update" && token.sid && isValidProof(token.id, token.sid, session?.twoStepProof)) {
        token.twoStep = true;
      }
      return token;
    },
    // Until the second step is done the session has no user, so every page,
    // action and route that checks for a signed-in user treats the person
    // as signed out; src/proxy.ts sends them to /two-step instead. Sessions
    // from before two-step sign-in existed have no sign-in id and are
    // simply signed out. ("user: undefined" must be explicit: next-auth
    // fills in a missing user from the token on the server.)
    session({ session, token }) {
      if (!token.sid) return { expires: session.expires, user: undefined } as unknown as Session;
      if (token.twoStep !== true) {
        return {
          expires: session.expires,
          user: undefined,
          twoStepPending: { id: token.id, role: token.role, sid: token.sid },
        } as unknown as Session;
      }
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
  events: {
    // Flips IMPORTED/INVITED to ACTIVE the moment an account is actually
    // used for the first time — fires for every provider (Credentials and
    // the Resend magic link alike), since both count as a real sign-in.
    // The `status: { not: "ACTIVE" }` filter makes this a no-op write for
    // every already-active login, not just semantically idempotent.
    async signIn({ user }) {
      if (!user?.id) return;
      await prisma.user.updateMany({
        where: { id: user.id, status: { not: "ACTIVE" } },
        data: { status: "ACTIVE" },
      });
    },
  },
});
