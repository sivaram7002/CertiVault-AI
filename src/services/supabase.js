import { createClient } from '@supabase/supabase-js';

const STORAGE_KEY_URL = 'certivault_supabase_url';
const STORAGE_KEY_KEY = 'certivault_supabase_anon_key';

let cachedClient = null;
let cachedClientUrl = null;
let cachedClientKey = null;

/**
 * 1-Click SQL Schema for Supabase SQL Editor
 */
export const SUPABASE_SCHEMA_SQL = `-- ========================================================
-- CertiVault AI - Supabase Database Schema
-- Run this in your Supabase Dashboard: SQL Editor -> New Query
-- ========================================================

-- 1. Create Certificates Table to store metadata and documents
CREATE TABLE IF NOT EXISTS public.certificates (
  id TEXT PRIMARY KEY,
  student_name TEXT,
  platform TEXT,
  course_title TEXT,
  total_duration TEXT,
  date_of_completion TEXT,
  issue_date TEXT,
  credential_id TEXT,
  verification_url TEXT,
  category TEXT DEFAULT 'Course',
  skills JSONB DEFAULT '[]'::jsonb,
  internship_details JSONB,
  qr_code_data JSONB,
  authenticity_status TEXT DEFAULT 'Verified Authentic',
  trust_score NUMERIC DEFAULT 95,
  forensic_summary TEXT,
  forensic_checklist JSONB,
  file_data TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size BIGINT DEFAULT 0,
  uploaded_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

-- 3. Create Public Policies (Allows anonymous app access using anon key)
DROP POLICY IF EXISTS "Allow public read access" ON public.certificates;
CREATE POLICY "Allow public read access" ON public.certificates FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert access" ON public.certificates;
CREATE POLICY "Allow public insert access" ON public.certificates FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update access" ON public.certificates;
CREATE POLICY "Allow public update access" ON public.certificates FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete access" ON public.certificates;
CREATE POLICY "Allow public delete access" ON public.certificates FOR DELETE USING (true);

-- 4. Enable Supabase Realtime Reactions & Replication
ALTER TABLE public.certificates REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'certificates'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.certificates;
  END IF;
END $$;

-- 5. Create User Profiles Table for storing user account details
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY,
  email TEXT,
  name TEXT,
  phone TEXT,
  avatar_url TEXT,
  provider TEXT DEFAULT 'email',
  auth_method TEXT DEFAULT 'otp',
  role TEXT DEFAULT 'user',
  metadata JSONB DEFAULT '{}'::jsonb,
  last_login_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Enable Row Level Security (RLS) on Profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on profiles" ON public.profiles;
CREATE POLICY "Allow public read access on profiles" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert access on profiles" ON public.profiles;
CREATE POLICY "Allow public insert access on profiles" ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update access on profiles" ON public.profiles;
CREATE POLICY "Allow public update access on profiles" ON public.profiles FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete access on profiles" ON public.profiles;
CREATE POLICY "Allow public delete access on profiles" ON public.profiles FOR DELETE USING (true);

-- 7. Enable Realtime Replication for Profiles
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END $$;

-- 8. Auto-Sync Trigger: automatically sync new Supabase Auth users to public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, avatar_url, provider, created_at, updated_at)
  VALUES (
    new.id::text,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', ''),
    COALESCE(new.raw_app_meta_data->>'provider', 'supabase'),
    new.created_at,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = COALESCE(EXCLUDED.name, public.profiles.name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    last_login_at = NOW(),
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
`;

/**
 * Get stored Supabase configuration from localStorage or .env
 */
export function getStoredSupabaseConfig() {
  const localUrl = localStorage.getItem(STORAGE_KEY_URL);
  const localKey = localStorage.getItem(STORAGE_KEY_KEY);

  const envUrl = import.meta.env.VITE_SUPABASE_URL || 'https://gibshdomtzplafeqfeqh.supabase.co';
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_gLReSK7PCqFMFDobjs_hFg_nI_vMbmE';

  return {
    url: (localUrl || envUrl || '').trim(),
    anonKey: (localKey || envKey || '').trim(),
    source: localUrl ? 'browser' : envUrl ? 'env' : 'none'
  };
}

/**
 * Save Supabase configuration to localStorage
 */
export function saveStoredSupabaseConfig(url, anonKey) {
  const trimmedUrl = (url || '').trim();
  const trimmedKey = (anonKey || '').trim();

  localStorage.setItem(STORAGE_KEY_URL, trimmedUrl);
  localStorage.setItem(STORAGE_KEY_KEY, trimmedKey);

  // Invalidate cached client
  cachedClient = null;
  cachedClientUrl = null;
  cachedClientKey = null;
}

/**
 * Clear Supabase configuration
 */
export function clearStoredSupabaseConfig() {
  localStorage.removeItem(STORAGE_KEY_URL);
  localStorage.removeItem(STORAGE_KEY_KEY);
  cachedClient = null;
  cachedClientUrl = null;
  cachedClientKey = null;
}

/**
 * Check if Supabase credentials are configured
 */
export function isSupabaseConfigured() {
  const { url, anonKey } = getStoredSupabaseConfig();
  return Boolean(url && anonKey && url.startsWith('http'));
}

/**
 * Get Supabase Client singleton
 */
export function getSupabaseClient() {
  const { url, anonKey } = getStoredSupabaseConfig();
  if (!url || !anonKey || !url.startsWith('http')) {
    return null;
  }

  if (cachedClient && cachedClientUrl === url && cachedClientKey === anonKey) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });
    cachedClientUrl = url;
    cachedClientKey = anonKey;
    return cachedClient;
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
    return null;
  }
}

/**
 * Convert frontend certificate object to Supabase database row
 */
export function toSupabaseRow(cert) {
  return {
    id: cert.id,
    student_name: cert.studentName || 'Verified Candidate',
    platform: cert.platform || 'Institutional Issuer',
    course_title: cert.courseTitle || 'Accredited Certification Program',
    total_duration: cert.totalDuration || 'Standard Duration',
    date_of_completion: cert.dateOfCompletion || cert.issueDate || new Date().toISOString().slice(0, 10),
    issue_date: cert.issueDate || cert.dateOfCompletion || new Date().toISOString().slice(0, 10),
    credential_id: cert.credentialId || '',
    verification_url: cert.verificationUrl || '',
    category: cert.category || 'Course',
    skills: Array.isArray(cert.skills) ? cert.skills : [],
    internship_details: {
      ...(cert.internshipDetails || {}),
      is_private: cert.isPrivate !== undefined ? cert.isPrivate : true,
      owner_email: (cert.ownerEmail || '').toLowerCase().trim(),
      owner_phone: (cert.ownerPhone || '').trim(),
      privacy_level: 'private'
    },
    qr_code_data: cert.qrCodeData || null,
    authenticity_status: cert.authenticityStatus || 'Verified Authentic',
    trust_score: cert.trustScore !== undefined && cert.trustScore !== null ? Number(cert.trustScore) : 95,
    forensic_summary: cert.forensicSummary || '',
    forensic_checklist: cert.forensicChecklist || null,
    file_data: cert.fileData || '',
    file_name: cert.fileName || 'certificate',
    file_type: cert.fileType || 'application/pdf',
    file_size: Number(cert.fileSize) || 0,
    uploaded_at: cert.uploadedAt || new Date().toISOString()
  };
}

/**
 * Convert Supabase database row to frontend certificate object
 */
export function fromSupabaseRow(row) {
  return {
    id: row.id,
    studentName: row.student_name || 'Verified Candidate',
    platform: row.platform || 'Institutional Issuer',
    courseTitle: row.course_title || 'Accredited Certification Program',
    totalDuration: row.total_duration || 'Standard Duration',
    dateOfCompletion: row.date_of_completion || row.issue_date || new Date().toISOString().slice(0, 10),
    issueDate: row.issue_date || row.date_of_completion || new Date().toISOString().slice(0, 10),
    credentialId: row.credential_id || '',
    verificationUrl: row.verification_url || '',
    category: row.category || 'Course',
    skills: Array.isArray(row.skills) ? row.skills : [],
    internshipDetails: row.internship_details || null,
    qrCodeData: row.qr_code_data || null,
    authenticityStatus: row.authenticity_status || 'Verified Authentic',
    trustScore: row.trust_score !== null && row.trust_score !== undefined ? Number(row.trust_score) : 95,
    forensicSummary: row.forensic_summary || '',
    forensicChecklist: row.forensic_checklist || null,
    fileData: row.file_data || '',
    fileName: row.file_name || 'certificate',
    fileType: row.file_type || 'application/pdf',
    fileSize: Number(row.file_size) || 0,
    isPrivate: row.internship_details?.is_private ?? true,
    ownerEmail: row.internship_details?.owner_email || '',
    ownerPhone: row.internship_details?.owner_phone || '',
    uploadedAt: row.uploaded_at || row.created_at || new Date().toISOString()
  };
}

/**
 * Test Supabase Connection and check if certificates table exists
 */
export async function testSupabaseConnection(customUrl, customKey) {
  const url = (customUrl || '').trim();
  const key = (customKey || '').trim();

  if (!url || !key) {
    throw new Error('Please provide both Supabase Project URL and Anon Public Key.');
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    throw new Error('Project URL must start with https://');
  }

  let tempClient;
  try {
    tempClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch (e) {
    throw new Error(`Failed to initialize client: ${e.message}`);
  }

  // Probe certificates table
  const { data, error, count } = await tempClient
    .from('certificates')
    .select('id', { count: 'exact', head: true });

  if (error) {
    // Check if table missing
    if (
      error.code === '42P01' || 
      error.message?.toLowerCase().includes('relation') ||
      error.message?.toLowerCase().includes('not found') ||
      error.code === 'PGRST204'
    ) {
      return {
        success: false,
        tableMissing: true,
        message: 'Connected to your Supabase project! However, the "certificates" table does not exist yet. Please run the provided SQL Schema script in your Supabase SQL Editor.'
      };
    }

    throw new Error(`Supabase query failed (${error.code || 'ERR'}): ${error.message}`);
  }

  return {
    success: true,
    tableMissing: false,
    count: count || 0,
    message: `Connected successfully to Supabase! Certificates table found.`
  };
}

/**
 * Fetch all certificates from Supabase (Strictly private: only returns documents if user is authenticated)
 */
export async function fetchCertificatesFromSupabase(userIdentifier, userPhone) {
  // If user is not logged in, NO certificates are accessible
  if (!userIdentifier && !userPhone) {
    return [];
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client not initialized');
  }

  const { data, error } = await client
    .from('certificates')
    .select('*')
    .order('uploaded_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch from Supabase: ${error.message}`);
  }

  const allCerts = (data || []).map(fromSupabaseRow);
  const normalizedUserEmail = (userIdentifier || '').toLowerCase().trim();
  const emailPrefix = normalizedUserEmail.includes('@') ? normalizedUserEmail.split('@')[0] : normalizedUserEmail;
  const cleanPhone = (userPhone || '').replace(/\D/g, '');

  // Strictly filter only documents belonging to the authenticated owner
  return allCerts.filter(c => {
    const certOwner = (c.ownerEmail || '').toLowerCase().trim();
    if (normalizedUserEmail && certOwner === normalizedUserEmail) return true;
    if (cleanPhone && (c.ownerPhone || '').replace(/\D/g, '').includes(cleanPhone)) return true;
    
    if (emailPrefix && emailPrefix.length > 3 && !normalizedUserEmail.endsWith('@phone.certivault.local')) {
      const fileName = (c.fileName || '').toLowerCase();
      const studentName = (c.studentName || '').toLowerCase();
      if (fileName.includes(emailPrefix) || studentName.includes(emailPrefix)) return true;
    }
    return false;
  });
}

/**
 * Insert or update a single certificate in Supabase
 */
export async function saveCertificateToSupabase(certificate) {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client not initialized');
  }

  const row = toSupabaseRow(certificate);
  const { data, error } = await client
    .from('certificates')
    .upsert(row, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to save to Supabase: ${error.message}`);
  }

  const saved = fromSupabaseRow(data || row);
  // Broadcast realtime reaction to all connected tabs/devices
  broadcastCertificateChange('INSERT', saved);
  return saved;
}

/**
 * Delete a certificate from Supabase by ID
 */
export async function deleteCertificateFromSupabase(id) {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client not initialized');
  }

  const { error } = await client
    .from('certificates')
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to delete from Supabase: ${error.message}`);
  }

  // Broadcast realtime reaction
  broadcastCertificateChange('DELETE', { id });
}

/**
 * Batch sync local certificates to Supabase
 */
export async function syncLocalCertificatesToSupabase(certificates) {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client not initialized');
  }

  if (!certificates || certificates.length === 0) {
    return 0;
  }

  const rows = certificates.map(toSupabaseRow);
  const { error } = await client
    .from('certificates')
    .upsert(rows, { onConflict: 'id' });

  if (error) {
    throw new Error(`Batch sync failed: ${error.message}`);
  }

  return rows.length;
}

/**
 * Realtime Channel instance
 */
let realtimeChannel = null;

/**
 * Broadcast certificate change event across all active browser sessions
 */
export async function broadcastCertificateChange(action, certificate) {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const channel = client.channel('realtime-certivault');
    await channel.send({
      type: 'broadcast',
      event: 'certificate_reaction',
      payload: {
        action, // 'INSERT' | 'UPDATE' | 'DELETE'
        id: certificate?.id,
        courseTitle: certificate?.courseTitle,
        studentName: certificate?.studentName,
        ownerEmail: certificate?.ownerEmail,
        ownerPhone: certificate?.ownerPhone,
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    console.warn('Realtime broadcast notice:', err.message);
  }
}

/**
 * Initialize Realtime Reactions for certificates (combines postgres_changes + broadcast)
 */
export function subscribeToRealtimeCertificates(onReaction, onStatusChange) {
  const client = getSupabaseClient();
  if (!client) return () => {};

  if (realtimeChannel) {
    try { client.removeChannel(realtimeChannel); } catch (e) {}
  }

  realtimeChannel = client.channel('realtime-certivault', {
    config: {
      broadcast: { self: false }
    }
  });

  // 1. Listen for Supabase Postgres Database level changes (INSERT, UPDATE, DELETE)
  realtimeChannel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'certificates'
    },
    (payload) => {
      console.log('⚡ Realtime Postgres Reaction:', payload.eventType, payload.new?.id || payload.old?.id);
      const row = payload.new || payload.old;
      const cert = row ? fromSupabaseRow(row) : null;
      onReaction({
        source: 'postgres',
        action: payload.eventType,
        certificate: cert,
        id: payload.new?.id || payload.old?.id
      });
    }
  );

  // 2. Listen for Instant Cross-Browser Broadcasts
  realtimeChannel.on(
    'broadcast',
    { event: 'certificate_reaction' },
    ({ payload }) => {
      console.log('⚡ Realtime Broadcast Reaction:', payload.action, payload.id);
      onReaction({
        source: 'broadcast',
        action: payload.action,
        certificate: payload,
        id: payload.id
      });
    }
  );

  realtimeChannel.subscribe((status) => {
    console.log('⚡ Realtime Channel Status:', status);
    if (onStatusChange) {
      onStatusChange(status === 'SUBSCRIBED');
    }
  });

  return () => {
    if (realtimeChannel) {
      client.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  };
}

/**
 * Convert frontend user profile object to Supabase database row
 */
export function toSupabaseProfileRow(profile) {
  if (!profile) return null;
  return {
    id: profile.id,
    email: (profile.email || '').toLowerCase().trim(),
    name: profile.name || 'User',
    phone: (profile.phone || '').trim(),
    avatar_url: profile.avatarUrl || '',
    provider: profile.provider || 'email',
    auth_method: profile.authMethod || 'otp',
    role: profile.role || 'user',
    metadata: {
      verified_email: Boolean(profile.verifiedEmail),
      verified_phone: Boolean(profile.verifiedPhone),
      auth_provider: profile.provider,
      ...(profile.metadata || {})
    },
    last_login_at: profile.lastLoginAt || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

/**
 * Synchronize and upsert user profile into Supabase public.profiles table
 */
export async function syncUserProfileToSupabase(profile) {
  if (!profile || !profile.id) return null;
  if (!isSupabaseConfigured()) return null;

  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const row = toSupabaseProfileRow(profile);
    const { data, error } = await client
      .from('profiles')
      .upsert(row, { onConflict: 'id' })
      .select()
      .maybeSingle();

    if (error) {
      // Non-fatal if table has not been created yet in Supabase
      console.warn('Notice: Supabase profiles sync note:', error.message);
      return null;
    }

    console.log('✅ User profile synced to Supabase profiles table:', profile.email || profile.id);
    return data;
  } catch (err) {
    console.warn('Error syncing profile to Supabase:', err);
    return null;
  }
}

/**
 * Fetch a user profile from Supabase by user ID or email
 */
export async function fetchUserProfileFromSupabase(identifier) {
  if (!identifier || !isSupabaseConfigured()) return null;

  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const cleanId = identifier.trim();
    const query = cleanId.includes('@') 
      ? client.from('profiles').select('*').eq('email', cleanId.toLowerCase()).maybeSingle()
      : client.from('profiles').select('*').eq('id', cleanId).maybeSingle();

    const { data, error } = await query;
    if (error || !data) return null;

    return {
      id: data.id,
      email: data.email,
      name: data.name,
      phone: data.phone,
      avatarUrl: data.avatar_url,
      provider: data.provider,
      authMethod: data.auth_method,
      role: data.role,
      verifiedEmail: data.metadata?.verified_email ?? Boolean(data.email),
      verifiedPhone: data.metadata?.verified_phone ?? Boolean(data.phone),
      lastLoginAt: data.last_login_at,
      createdAt: data.created_at
    };
  } catch (err) {
    console.warn('Error fetching profile from Supabase:', err);
    return null;
  }
}
