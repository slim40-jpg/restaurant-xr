/**
 * @file    src/core/supabase-client.mjs
 * @brief   Client Supabase (URL + clé publishable).
 * @author  Wassim Hajji
 * @date    2026-12-19
 * @role    Expose une instance unique du client Supabase. Clé publishable : faite pour le navigateur,
 *          les données sont protégées par la RLS (supabase/migrations/). Jamais de clé secrète ici.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const supabase = createClient(
  'https://gwnkgwvhcetewntierib.supabase.co',
  'sb_publishable_bEp59t7H6fj1OruNXMfewA_R2YN44Fm'
);
