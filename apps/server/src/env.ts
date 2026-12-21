import 'dotenv/config';

function req(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.warn(`[env] ${name} is not set — Supabase features will be limited.`);
    return '';
  }
  return v;
}

export const ENV = {
  PORT: Number(process.env.PORT || 3000),
  HOST: process.env.HOST || '0.0.0.0',
  SUPABASE_URL: req('SUPABASE_URL') || process.env.VITE_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: req('SUPABASE_ANON_KEY') || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '',
};
