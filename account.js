
"use strict";

import { supabase } from "./auth.js";

async function initAccount() {
  const header = document.querySelector(".header");
  if (!header) return;

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    window.location.href = "login.html";
    return;
  }

  const account = document.createElement("div");
  account.className = "df-account";

  const email = document.createElement("span");
  email.className = "df-account-email";
  email.textContent = data.session.user.email || "Compte connecté";

  const logout = document.createElement("button");
  logout.type = "button";
  logout.className = "df-logout";
  logout.textContent = "Se déconnecter";

  logout.addEventListener("click", async () => {
    logout.disabled = true;
    logout.textContent = "Déconnexion...";

    const { error: logoutError } = await supabase.auth.signOut();

    if (logoutError) {
      logout.disabled = false;
      logout.textContent = "Se déconnecter";
      alert("Impossible de se déconnecter. Réessaie.");
      console.error(logoutError);
      return;
    }

    window.location.href = "login.html";
  });

  account.append(email, logout);
  header.appendChild(account);

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" || !session) {
      window.location.href = "login.html";
    }
  });
}

initAccount();
