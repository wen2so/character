import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { getDb } from "../../config/database.js";
import { getEnv } from "../../config/env.js";
import { users } from "../../db/schema/users.js";
import { generateId } from "../../utils/id.js";
import type { LoginResponse } from "@character/shared";

export interface WechatSession {
  openid: string;
  session_key: string;
  unionid?: string;
}

export async function loginWithWechat(code: string): Promise<LoginResponse> {
  const env = getEnv();

  // Resolve openid from WeChat code
  let openid: string;
  if (env.WECHAT_APPID && env.WECHAT_APPID !== "your-appid" && env.WECHAT_SECRET && env.WECHAT_SECRET !== "your-secret") {
    openid = await exchangeWechatCode(code, env.WECHAT_APPID, env.WECHAT_SECRET);
  } else {
    // Dev mode: use code directly as openid
    openid = code;
    console.log(`[DEV] Using code as openid: ${openid}`);
  }

  const db = getDb();
  const existing = await db.select().from(users).where(eq(users.openid, openid)).limit(1);

  let userId: string;
  if (existing.length > 0 && existing[0]) {
    userId = existing[0].id;
    // Update last login
    await db.update(users).set({ updatedAt: new Date() }).where(eq(users.id, userId));
  } else {
    userId = generateId();
    await db.insert(users).values({
      id: userId,
      openid,
    });
  }

  const token = jwt.sign({ userId, openid }, env.JWT_SECRET, { expiresIn: "30d" });

  const user = existing[0];
  return {
    token,
    user: {
      id: userId,
      nickname: user?.nickname ?? "玩家",
      avatarUrl: user?.avatarUrl ?? undefined,
      isCreator: user?.isCreator ?? false,
    },
  };
}

export async function getUserProfile(userId: string) {
  const db = getDb();
  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = result[0];
  if (!user) return null;
  return {
    id: user.id,
    nickname: user.nickname ?? "玩家",
    avatarUrl: user.avatarUrl ?? undefined,
    isCreator: user.isCreator,
    preferences: user.preferences ?? {},
  };
}

async function exchangeWechatCode(code: string, appId: string, secret: string): Promise<string> {
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${appId}&secret=${secret}&js_code=${code}&grant_type=authorization_code`;
  const res = await fetch(url);
  const data = await res.json() as { openid?: string; errcode?: number; errmsg?: string };
  if (data.errcode) {
    throw new Error(`WeChat login failed: ${data.errmsg} (code: ${data.errcode})`);
  }
  return data.openid!;
}
