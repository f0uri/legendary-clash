import type { D1Database, DurableObjectNamespace, KVNamespace, R2Bucket } from '@cloudflare/workers-types';

export interface Env {
  DB: D1Database;
  CARD_IMAGES: R2Bucket;
  CACHE: KVNamespace;
  BATTLE_ROOMS: DurableObjectNamespace;
  ENVIRONMENT: 'development' | 'production';
  ALLOWED_ORIGINS: string;
  CARD_CACHE_TTL_SECONDS?: string;
  ADMIN_BOOTSTRAP_EMAIL?: string;
  ADMIN_BOOTSTRAP_PASSWORD?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  displayNameAr: string;
  role: 'player' | 'admin';
  status: 'active' | 'suspended';
}

export interface AppVariables {
  user: AuthUser;
  requestId: string;
}

export type AppEnv = { Bindings: Env; Variables: AppVariables };
