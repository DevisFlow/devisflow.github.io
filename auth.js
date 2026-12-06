
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";

const SUPABASE_URL = "https://niysovvutrbwzufxxopg.supabase.co";

// Remplace cette valeur par ta Publishable key
const SUPABASE_KEY = "sb_publishable_prOP5UIg-F4B3WLftH27mA_5b4w949N";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);
console.log("DevisFlow : connexion Supabase initialisée !");
supabase.auth.getSession().then(({ data, error }) => {
  if (error) {
    console.error("Erreur Supabase :", error.message);
    return;
  }

  console.log("Supabase fonctionne !");
  console.log("Session actuelle :", data.session);
});