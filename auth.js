
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";

const SUPABASE_URL = "https://niysovvutrbwzufxxopg.supabase.co";

// Clé publique prévue pour le navigateur.
// Ne jamais mettre une clé secret ou service_role ici.
const SUPABASE_KEY = "sb_publishable_prOP5UIg-F4B3WLftH27mA_5b4w949N";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

console.log("DevisFlow : Supabase initialisé !");
