
import { supabase } from "./auth.js";

async function initAccountMenu() {
  const header = document.querySelector(".header");
  if (!header) return;

  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    window.location.replace("login.html");
    return;
  }

  const user = data.session.user;
  const email = user.email || "Compte connecté";
  const initial = email.charAt(0).toUpperCase();

  const wrapper = document.createElement("div");
  wrapper.className = "account-menu";

  wrapper.innerHTML = `
    <button class="account-trigger" type="button"
      aria-expanded="false" aria-label="Ouvrir le menu du compte">
      <span class="account-avatar">${initial}</span>
      <span class="account-trigger-text">
        <strong>Mon compte</strong>
        <small>${escapeText(email)}</small>
      </span>
      <span class="account-chevron">⌄</span>
    </button>

    <div class="account-dropdown" hidden>
      <div class="account-dropdown-header">
        <span class="account-avatar">${initial}</span>
        <div>
          <strong>Mon compte</strong>
          <small>${escapeText(email)}</small>
        </div>
      </div>

      <button type="button" class="account-action password-action">
        <span>🔐</span> Changer le mot de passe
      </button>

      <button type="button" class="account-action logout-action">
        <span>↪</span> Se déconnecter
      </button>
    </div>
  `;

  header.appendChild(wrapper);

  const trigger = wrapper.querySelector(".account-trigger");
  const dropdown = wrapper.querySelector(".account-dropdown");

  function closeMenu() {
    dropdown.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }

  trigger.addEventListener("click", () => {
    const isOpen = !dropdown.hidden;
    dropdown.hidden = isOpen;
    trigger.setAttribute("aria-expanded", String(!isOpen));
  });

  document.addEventListener("click", (event) => {
    if (!wrapper.contains(event.target)) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  wrapper.querySelector(".logout-action").addEventListener("click", async () => {
    if (!window.confirm("Veux-tu vraiment te déconnecter ?")) return;

    const button = wrapper.querySelector(".logout-action");
    button.disabled = true;
    button.textContent = "Déconnexion...";

    const { error } = await supabase.auth.signOut();

    if (error) {
      button.disabled = false;
      button.innerHTML = "<span>↪</span> Se déconnecter";
      showAccountMessage("La déconnexion a échoué. Réessaie.");
      return;
    }

    window.location.replace("login.html");
  });

  wrapper.querySelector(".password-action").addEventListener("click", () => {
    closeMenu();
    showPasswordDialog();
  });

  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      window.location.replace("login.html");
    }
  });
}

function escapeText(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function showAccountMessage(message) {
  let toast = document.querySelector(".account-toast");

  if (!toast) {
    toast = document.createElement("div");
    toast.className = "account-toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add("visible");
  setTimeout(() => toast.classList.remove("visible"), 3500);
}

function showPasswordDialog() {
  const overlay = document.createElement("div");
  overlay.className = "account-dialog-overlay";

  overlay.innerHTML = `
    <form class="account-dialog">
      <button type="button" class="dialog-close" aria-label="Fermer">×</button>
      <h2>Changer le mot de passe</h2>
      <p>Choisis un nouveau mot de passe d'au moins 8 caractères.</p>

      <label for="newPassword">Nouveau mot de passe</label>
      <input id="newPassword" type="password" minlength="8"
        autocomplete="new-password" required>

      <label for="confirmPassword">Confirmer le mot de passe</label>
      <input id="confirmPassword" type="password" minlength="8"
        autocomplete="new-password" required>

      <p class="dialog-error" role="alert"></p>
      <button class="dialog-submit" type="submit">Enregistrer</button>
    </form>
  `;

  document.body.appendChild(overlay);

  const form = overlay.querySelector("form");
  const close = () => overlay.remove();

  overlay.querySelector(".dialog-close").addEventListener("click", close);

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const password = form.querySelector("#newPassword").value;
    const confirmation = form.querySelector("#confirmPassword").value;
    const errorBox = form.querySelector(".dialog-error");
    const submit = form.querySelector(".dialog-submit");

    if (password.length < 8) {
      errorBox.textContent = "Le mot de passe doit contenir au moins 8 caractères.";
      return;
    }

    if (password !== confirmation) {
      errorBox.textContent = "Les deux mots de passe ne correspondent pas.";
      return;
    }

    submit.disabled = true;
    submit.textContent = "Enregistrement...";
    errorBox.textContent = "";

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      errorBox.textContent = error.message;
      submit.disabled = false;
      submit.textContent = "Enregistrer";
      return;
    }

    close();
    showAccountMessage("Mot de passe modifié avec succès !");
  });

  form.querySelector("#newPassword").focus();
}

initAccountMenu();
