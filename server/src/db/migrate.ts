import "dotenv/config";
import { getDb, closeDb } from "../config/database.js";
import { ensureDatabase } from "../config/ensure-db.js";
import { sql } from "drizzle-orm";
import * as schema from "../db/schema/index.js";
import { migrate } from "drizzle-orm/node-postgres/migrator";

async function runMigrations() {
  await ensureDatabase();
  const db = getDb();

  // First create the drizzle migrations table if needed, then apply
  // Since we might not have drizzle-kit installed yet, let's do a direct schema push
  console.log("📦 Creating database tables...");

  // Create tables via raw SQL if they don't exist
  const createTablesSQL = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      openid VARCHAR(64) NOT NULL UNIQUE,
      nickname TEXT,
      avatar_url TEXT,
      is_creator BOOLEAN NOT NULL DEFAULT false,
      preferences JSONB DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS world_templates (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      slug TEXT UNIQUE,
      creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      era TEXT NOT NULL,
      tags TEXT[] NOT NULL DEFAULT '{}',
      cover_image TEXT,
      is_preset BOOLEAN NOT NULL DEFAULT false,
      is_published BOOLEAN NOT NULL DEFAULT false,
      version INTEGER NOT NULL DEFAULT 1,
      config JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS world_instances (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      template_id UUID NOT NULL REFERENCES world_templates(id) ON DELETE CASCADE,
      template_version INTEGER NOT NULL,
      pc_name TEXT NOT NULL,
      pc_gender TEXT,
      pc_background TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
      chapter_reached TEXT,
      ending_reached TEXT,
      total_turns INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS saves (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      instance_id UUID NOT NULL REFERENCES world_instances(id) ON DELETE CASCADE,
      slot INTEGER NOT NULL,
      label TEXT,
      thumbnail TEXT,
      snapshot JSONB NOT NULL,
      turn_number INTEGER NOT NULL,
      chapter_at_save TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS slot_per_instance ON saves(instance_id, slot);

    CREATE TABLE IF NOT EXISTS npcs (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      world_template_id UUID NOT NULL REFERENCES world_templates(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      portrait TEXT,
      definition JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      instance_id UUID NOT NULL REFERENCES world_instances(id) ON DELETE CASCADE,
      turn INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('system', 'player', 'narrator', 'npc')),
      speaker_name TEXT,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS model_routes (
      id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
      stage TEXT NOT NULL UNIQUE CHECK (stage IN ('narrative', 'options', 'state_extraction', 'summary', 'free_input')),
      provider TEXT NOT NULL,
      model_id TEXT NOT NULL,
      temperature DOUBLE PRECISION NOT NULL DEFAULT 0.7,
      max_tokens INTEGER NOT NULL DEFAULT 4096,
      api_key_env TEXT NOT NULL,
      base_url TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `;

  await db.execute(sql.raw(createTablesSQL));
  console.log("✅ Tables created/verified");

  // Idempotent column additions for existing tables (CREATE TABLE IF NOT EXISTS won't add columns)
  await db.execute(sql.raw(`
    ALTER TABLE world_templates ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;
  `));

  // Also create drizzle migrations table
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id SERIAL PRIMARY KEY,
      hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `));
}

runMigrations()
  .catch(console.error)
  .finally(() => closeDb());
