
"use strict";

(async function initDevisFlow() {
  // =====================================
  // 1. CONNEXION ET AUTHENTIFICATION
  // =====================================

  let supabase;
  let user;

  try {
    const module = await import("./auth.js");
    supabase = module.supabase;

    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      window.location.replace("login.html");
      return;
    }

    user = data.session.user;
  } catch (error) {
    console.error("Erreur d'authentification :", error);
    window.location.replace("login.html");
    return;
  }

  // =====================================
  // 2. ELEMENTS HTML
  // =====================================

  const form = document.getElementById("quoteForm");
  const quotesContainer = document.getElementById("quotes");
  const searchQuote = document.getElementById("searchQuote");
  const itemsContainer = document.getElementById("itemsContainer");
  const addItemButton = document.getElementById("addItemButton");
  const quoteTotal = document.getElementById("quoteTotal");
  const clientForm = document.getElementById("clientForm");
  const searchClient = document.getElementById("searchClient");

  if (
    !form ||
    !quotesContainer ||
    !itemsContainer ||
    !addItemButton ||
    !quoteTotal ||
    !clientForm
  ) {
    console.error("DevisFlow : certains éléments HTML sont manquants.");
    return;
  }

  let quotes = [];
  let clients = [];
  let isLoading = false;

  // =====================================
  // 3. OUTILS GENERAUX
  // =====================================

  function money(value) {
    const number = Number(value);

    return (Number.isFinite(number) ? number : 0).toLocaleString("fr-FR", {
      style: "currency",
      currency: "EUR"
    });
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function calculateTotal(items) {
    return items.reduce((total, item) => {
      return total +
        Number(item.quantity || 0) *
        Number(item.unitPrice || 0);
    }, 0);
  }

  function formatDate(value) {
    if (!value) return "Date inconnue";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    });
  }

  function getLocalDate(value) {
    if (!value) return null;

    const parts = String(value).slice(0, 10).split("-");

    if (parts.length !== 3) return null;

    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function getDayDifference(date) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const target = new Date(date);
    target.setHours(0, 0, 0, 0);

    return Math.round((target - today) / 86400000);
  }

  function getCompanySettings() {
    try {
      return JSON.parse(
        localStorage.getItem("devisflow_company")
      ) || {};
    } catch {
      return {};
    }
  }

  function showError(error) {
    console.error("DevisFlow :", error);

    notify(
      "Une erreur est survenue. Vérifie ta connexion et réessaie.",
      "error"
    );
  }

  // =====================================
  // 4. NOTIFICATIONS
  // =====================================

  function installNotificationStyles() {
    if (document.getElementById("devisflow-notification-styles")) return;

    const style = document.createElement("style");
    style.id = "devisflow-notification-styles";

    style.textContent = `
      .df-toast-container {
        position: fixed;
        top: 22px;
        right: 22px;
        z-index: 100000;
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: min(370px, calc(100vw - 32px));
        pointer-events: none;
      }

      .df-toast {
        display: flex;
        gap: 13px;
        padding: 17px 18px;
        background: #172338;
        border: 1px solid #334b6d;
        border-radius: 14px;
        color: #f8fafc;
        box-shadow: 0 15px 40px rgba(0,0,0,.35);
        animation: dfToastIn .3s ease;
        pointer-events: auto;
      }

      .df-toast-icon {
        font-size: 20px;
      }

      .df-toast-content {
        flex: 1;
        min-width: 0;
      }

      .df-toast-title {
        font-weight: bold;
        margin-bottom: 3px;
      }

      .df-toast-message {
        font-size: 13px;
        color: #cbd5e1;
        overflow-wrap: anywhere;
      }

      .df-toast.success { border-left: 4px solid #22c55e; }
      .df-toast.error { border-left: 4px solid #ef4444; }
      .df-toast.info { border-left: 4px solid #3b82f6; }
      .df-toast.warning { border-left: 4px solid #f59e0b; }

      .df-dialog-overlay {
        position: fixed;
        inset: 0;
        z-index: 100001;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        background: rgba(2, 6, 23, .78);
        backdrop-filter: blur(7px);
      }

      .df-dialog {
        width: min(440px, 100%);
        max-height: 90vh;
        overflow-y: auto;
        padding: 27px;
        background: #172338;
        color: #f8fafc;
        border: 1px solid #334b6d;
        border-radius: 18px;
        box-shadow: 0 25px 70px rgba(0,0,0,.45);
      }

      .df-dialog-icon {
        width: 45px;
        height: 45px;
        display: grid;
        place-items: center;
        margin-bottom: 17px;
        border-radius: 13px;
        background: #263b5d;
        font-size: 22px;
      }

      .df-dialog h3 {
        margin: 0 0 9px;
        font-size: 21px;
      }

      .df-dialog-message {
        margin-bottom: 20px;
        color: #94a3b8;
        font-size: 14px;
        line-height: 1.6;
      }

      .df-dialog-fields {
        display: flex;
        flex-direction: column;
        gap: 13px;
        margin: 18px 0;
      }

      .df-dialog-fields label {
        display: block;
        margin-bottom: 6px;
        color: #cbd5e1;
        font-size: 13px;
      }

      .df-dialog-fields input {
        box-sizing: border-box;
        width: 100%;
        padding: 12px;
        background: #101a2d;
        color: white;
        border: 1px solid #40516c;
        border-radius: 9px;
        font-size: 14px;
      }

      .df-dialog-fields input:focus {
        outline: none;
        border-color: #3b82f6;
      }

      .df-dialog-actions {
        display: flex;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 22px;
      }

      .df-dialog-actions button {
        min-width: 105px;
        padding: 11px 16px;
        border: 0;
        border-radius: 9px;
        font-weight: bold;
        cursor: pointer;
      }

      .df-dialog-cancel {
        background: #334155;
        color: #e2e8f0;
      }

      .df-dialog-confirm {
        background: #2563eb;
        color: white;
      }

      .df-dialog-danger {
        background: #dc2626;
        color: white;
      }

      @keyframes dfToastIn {
        from { opacity: 0; transform: translateX(25px); }
        to { opacity: 1; transform: translateX(0); }
      }

      @media (max-width: 500px) {
        .df-toast-container {
          top: 12px;
          right: 12px;
          width: calc(100vw - 24px);
        }

        .df-dialog {
          padding: 22px;
        }

        .df-dialog-actions {
          flex-direction: column-reverse;
        }

        .df-dialog-actions button {
          width: 100%;
        }
      }
    `;

    document.head.appendChild(style);
  }

  installNotificationStyles();

  function notify(message, type = "success", title = "") {
    let container = document.querySelector(".df-toast-container");

    if (!container) {
      container = document.createElement("div");
      container.className = "df-toast-container";
      document.body.appendChild(container);
    }

    const settings = {
      success: { icon: "✓", title: "Succès" },
      error: { icon: "✕", title: "Erreur" },
      info: { icon: "ℹ", title: "Information" },
      warning: { icon: "⚠", title: "Attention" }
    };

    const config = settings[type] || settings.info;

    const toast = document.createElement("div");
    toast.className = `df-toast ${type}`;

    const icon = document.createElement("span");
    icon.className = "df-toast-icon";
    icon.textContent = config.icon;

    const content = document.createElement("div");
    content.className = "df-toast-content";

    const heading = document.createElement("div");
    heading.className = "df-toast-title";
    heading.textContent = title || config.title;

    const text = document.createElement("div");
    text.className = "df-toast-message";
    text.textContent = message;

    content.append(heading, text);
    toast.append(icon, content);
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(20px)";
      toast.style.transition = ".25s ease";

      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // =====================================
  // 5. FENETRES DE DIALOGUE
  // =====================================

  function customDialog({
    title,
    message,
    icon = "💬",
    confirmText = "Confirmer",
    cancelText = "Annuler",
    danger = false,
    fields = []
  }) {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "df-dialog-overlay";

      const dialog = document.createElement("div");
      dialog.className = "df-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");

      const fieldsHTML = fields.map((field, index) => `
        <div>
          <label for="df-dialog-field-${index}">
            ${escapeHTML(field.label)}
          </label>
          <input
            id="df-dialog-field-${index}"
            type="${escapeHTML(field.type || "text")}"
            value="${escapeHTML(field.value || "")}"
            placeholder="${escapeHTML(field.placeholder || "")}"
            ${field.required ? "required" : ""}
          >
        </div>
      `).join("");

      dialog.innerHTML = `
        <div class="df-dialog-icon">${escapeHTML(icon)}</div>
        <h3>${escapeHTML(title)}</h3>
        <div class="df-dialog-message">${escapeHTML(message)}</div>
        ${fields.length
          ? `<div class="df-dialog-fields">${fieldsHTML}</div>`
          : ""}
        <div class="df-dialog-actions">
          <button type="button" class="df-dialog-cancel">
            ${escapeHTML(cancelText)}
          </button>
          <button type="button"
            class="${danger ? "df-dialog-danger" : "df-dialog-confirm"}">
            ${escapeHTML(confirmText)}
          </button>
        </div>
      `;

      overlay.appendChild(dialog);
      document.body.appendChild(overlay);

      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      let finished = false;

      function close(result) {
        if (finished) return;
        finished = true;

        overlay.remove();
        document.body.style.overflow = previousOverflow;
        document.removeEventListener("keydown", handleKeydown);
        resolve(result);
      }

      const cancelButton = dialog.querySelector(".df-dialog-cancel");
      const confirmButton = dialog.querySelector(
        ".df-dialog-confirm, .df-dialog-danger"
      );

      function handleKeydown(event) {
        if (event.key === "Escape") {
          close(null);
        }

        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          confirmButton.click();
        }
      }

      cancelButton.addEventListener("click", () => close(null));

      confirmButton.addEventListener("click", () => {
        if (fields.length) {
          const values = fields.map((field, index) => {
            const input = dialog.querySelector(
              `#df-dialog-field-${index}`
            );

            return input.value.trim();
          });

          if (fields.some((field, index) =>
            field.required && !values[index]
          )) {
            notify(
              "Merci de remplir les champs obligatoires.",
              "warning"
            );
            return;
          }

          close(values);
        } else {
          close(true);
        }
      });

      overlay.addEventListener("click", event => {
        if (event.target === overlay) close(null);
      });

      document.addEventListener("keydown", handleKeydown);

      const firstInput = dialog.querySelector("input");

      if (firstInput) firstInput.focus();
      else confirmButton.focus();
    });
  }

  async function askConfirm(message, title = "Confirmation", danger = false) {
    const result = await customDialog({
      title,
      message,
      icon: danger ? "🗑️" : "❓",
      confirmText: danger ? "Supprimer" : "Confirmer",
      danger
    });

    return result === true;
  }

  // =====================================
  // 6. CHARGEMENT DES DONNEES SUPABASE
  // =====================================

  async function loadCloudData() {
    if (isLoading) return;

    isLoading = true;

    try {
      const clientResult = await supabase
        .from("clients")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (clientResult.error) throw clientResult.error;

      clients = clientResult.data || [];

      const quoteResult = await supabase
        .from("quotes")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (quoteResult.error) throw quoteResult.error;

      quotes = (quoteResult.data || []).map(row => {
        const client = clients.find(c => c.id === row.client_id);

        return {
          id: row.id,
          clientId: row.client_id,
          client: client ? client.name : "Client supprimé",
          number: row.quote_number || "Sans numéro",
          date: row.issue_date,
          validUntil: row.valid_until,
          createdAt: row.created_at,
          items: Array.isArray(row.items) ? row.items : [],
          total: Number(row.total || 0),
          status: row.status || "En attente"
        };
      });

      displayQuotes();
      displayClients();
      updateStats();
      updateReminders();

      console.log("DevisFlow : données cloud chargées.");
    } finally {
      isLoading = false;
    }
  }

  // =====================================
  // 7. PRESTATIONS ET CALCUL DU DEVIS
  // =====================================

  function getItems() {
    return [...itemsContainer.querySelectorAll(".item-row")].map(row => ({
      description: row.querySelector(".item-name").value.trim(),
      quantity: Number(row.querySelector(".item-quantity").value),
      unitPrice: Number(row.querySelector(".item-price").value)
    }));
  }

  function updateQuoteTotal() {
    const subtotal = calculateTotal(getItems());

    const discount = Number(
      document.getElementById("discount")?.value || 0
    );

    const total = subtotal * (1 - discount / 100);

    quoteTotal.textContent = money(total);
  }

  function addItem() {
    const row = document.createElement("div");
    row.className = "item-row";

    row.innerHTML = `
      <div class="item-field description-field">
        <label>Description</label>
        <input class="item-name" type="text"
          placeholder="Ex : Création de logo" required>
      </div>

      <div class="item-field">
        <label>Quantité</label>
        <input class="item-quantity" type="number"
          min="0.01" step="0.01" value="1" required>
      </div>

      <div class="item-field">
        <label>Prix unitaire (€)</label>
        <input class="item-price" type="number"
          min="0" step="0.01" placeholder="40" required>
      </div>

      <button type="button" class="remove-item">
        Supprimer
      </button>
    `;

    row.querySelectorAll("input").forEach(input => {
      input.addEventListener("input", updateQuoteTotal);
    });

    row.querySelector(".remove-item").addEventListener("click", () => {
      if (itemsContainer.children.length <= 1) {
        notify(
          "Un devis doit contenir au moins une prestation.",
          "warning"
        );
        return;
      }

      row.remove();
      updateQuoteTotal();
    });

    itemsContainer.appendChild(row);
    updateQuoteTotal();
  }

  addItemButton.addEventListener("click", addItem);

  document.getElementById("discount")?.addEventListener(
    "input",
    updateQuoteTotal
  );

  addItem();

  // =====================================
  // 8. TABLEAU DE BORD ET STATISTIQUES
  // =====================================

  function updateStats() {
    const totalElement = document.getElementById("totalQuotes");
    const amountElement = document.getElementById("totalAmount");
    const acceptedElement = document.getElementById("acceptedQuotes");
    const pendingElement = document.getElementById("pendingQuotes");
    const acceptedAmountElement = document.getElementById("acceptedAmount");
    const acceptanceRateElement = document.getElementById("acceptanceRate");
    const recentActivity = document.getElementById("recentActivity");
    const dashboardDate = document.getElementById("dashboardDate");

    const totalCount = quotes.length;

    const totalAmount = quotes.reduce(
      (sum, quote) => sum + Number(quote.total || 0),
      0
    );

    const acceptedQuotes = quotes.filter(
      quote => quote.status === "Accepté"
    );

    const acceptedCount = acceptedQuotes.length;

    const acceptedAmount = acceptedQuotes.reduce(
      (sum, quote) => sum + Number(quote.total || 0),
      0
    );

    const pendingCount = quotes.filter(
      quote => quote.status === "En attente"
    ).length;

    const acceptanceRate = totalCount
      ? Math.round((acceptedCount / totalCount) * 100)
      : 0;

    if (totalElement) totalElement.textContent = totalCount;
    if (amountElement) amountElement.textContent = money(totalAmount);
    if (acceptedElement) acceptedElement.textContent = acceptedCount;
    if (pendingElement) pendingElement.textContent = pendingCount;

    if (acceptedAmountElement) {
      acceptedAmountElement.textContent = money(acceptedAmount);
    }

    if (acceptanceRateElement) {
      acceptanceRateElement.textContent = acceptanceRate + " %";
    }

    if (dashboardDate) {
      dashboardDate.textContent = new Date().toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    }

    if (!recentActivity) return;

    recentActivity.innerHTML = "";

    const latestQuotes = [...quotes]
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || a.date || 0).getTime();
        const dateB = new Date(b.createdAt || b.date || 0).getTime();

        return dateB - dateA;
      })
      .slice(0, 5);

    if (!latestQuotes.length) {
      const empty = document.createElement("div");
      empty.className = "activity-empty";
      empty.textContent =
        "Aucune activité pour le moment. Ton premier devis apparaîtra ici !";

      recentActivity.appendChild(empty);
      return;
    }

    latestQuotes.forEach(quote => {
      let statusClass = "pending";

      if (quote.status === "Accepté") statusClass = "accepted";
      if (quote.status === "Refusé") statusClass = "refused";

      const item = document.createElement("div");
      item.className = "activity-item";

      item.innerHTML = `
        <div class="activity-main">
          <span class="activity-number">
            ${escapeHTML(quote.number)} · ${escapeHTML(quote.client)}
          </span>
          <span class="activity-meta">
            Créé le ${escapeHTML(formatDate(quote.createdAt || quote.date))}
          </span>
          <span class="activity-status ${statusClass}">
            ${escapeHTML(quote.status)}
          </span>
        </div>
        <span class="activity-amount">
          ${escapeHTML(money(quote.total))}
        </span>
      `;

      recentActivity.appendChild(item);
    });
  }

  // =====================================
  // 9. RELANCES DE DEVIS
  // =====================================

  function installReminderStyles() {
    if (document.getElementById("df-reminder-styles")) return;

    const style = document.createElement("style");
    style.id = "df-reminder-styles";

    style.textContent = `
      .df-reminders {
        margin: 25px 0;
        padding: 22px;
        background: #172338;
        border: 1px solid #334b6d;
        border-radius: 16px;
        color: #f8fafc;
      }

      .df-reminders h2 { margin-top: 0; }

      .df-reminder-subtitle {
        color: #94a3b8;
        font-size: 14px;
      }

      .df-reminder-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 15px;
        margin-top: 18px;
      }

      .df-reminder-card {
        padding: 16px;
        background: #101a2d;
        border: 1px solid #334b6d;
        border-radius: 12px;
      }

      .df-reminder-card h3 {
        margin-top: 0;
        font-size: 15px;
      }

      .df-reminder-item {
        padding: 12px 0;
        border-top: 1px solid #334155;
      }

      .df-reminder-item p {
        margin: 5px 0;
        color: #cbd5e1;
        font-size: 13px;
      }

      .df-reminder-item button,
      .df-reminder-copy {
        margin-top: 8px;
        padding: 9px 13px;
        border: 0;
        border-radius: 8px;
        background: #2563eb;
        color: white;
        cursor: pointer;
        font-weight: bold;
      }

      .df-reminder-empty {
        color: #94a3b8;
        font-size: 13px;
      }

      .df-reminder-overlay {
        position: fixed;
        inset: 0;
        z-index: 100002;
        display: grid;
        place-items: center;
        padding: 18px;
        background: rgba(2, 6, 23, .8);
      }

      .df-reminder-modal {
        width: min(520px, 100%);
        padding: 24px;
        background: #172338;
        color: white;
        border: 1px solid #334b6d;
        border-radius: 16px;
      }

      .df-reminder-modal textarea {
        box-sizing: border-box;
        width: 100%;
        min-height: 190px;
        padding: 13px;
        background: #101a2d;
        color: white;
        border: 1px solid #40516c;
        border-radius: 9px;
        font: inherit;
        line-height: 1.5;
        resize: vertical;
      }

      .df-reminder-close {
        margin-left: 8px;
        padding: 9px 13px;
        background: #334155;
        color: white;
        border: 0;
        border-radius: 8px;
        cursor: pointer;
      }

      @media (max-width: 500px) {
        .df-reminders { padding: 16px; }
        .df-reminder-grid { grid-template-columns: 1fr; }
        .df-reminder-modal { padding: 18px; }
      }
    `;

    document.head.appendChild(style);
  }

  function showReminderMessage(quote) {
    const client = clients.find(c => c.id === quote.clientId);
    const clientName = client?.name || quote.client;

    const message =
`Bonjour ${clientName},

Je me permets de revenir vers vous concernant le devis ${quote.number} d'un montant de ${money(quote.total)}.

Avez-vous eu le temps d'en prendre connaissance ?

Je reste à votre disposition si vous avez des questions.

Bien cordialement,
${getCompanySettings().name || "Votre entreprise"}`;

    const overlay = document.createElement("div");
    overlay.className = "df-reminder-overlay";

    const modal = document.createElement("div");
    modal.className = "df-reminder-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const title = document.createElement("h2");
    title.textContent = "Préparer une relance";

    const description = document.createElement("p");
    description.textContent =
      "Tu peux modifier le message avant de le copier.";

    const textarea = document.createElement("textarea");
    textarea.value = message;

    const copyButton = document.createElement("button");
    copyButton.className = "df-reminder-copy";
    copyButton.textContent = "📋 Copier le message";

    const closeButton = document.createElement("button");
    closeButton.className = "df-reminder-close";
    closeButton.textContent = "Fermer";

    async function copyMessage() {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(textarea.value);
          notify("Message copié ! Tu peux le coller dans ton e-mail.");
        } else {
          textarea.focus();
          textarea.select();

          const copied = document.execCommand("copy");

          notify(
            copied ? "Message copié !" : "Copie le texte manuellement.",
            copied ? "success" : "info"
          );
        }
      } catch {
        textarea.focus();
        textarea.select();
        notify("Copie le texte manuellement.", "info");
      }
    }

    function close() {
      overlay.remove();
    }

    copyButton.addEventListener("click", copyMessage);
    closeButton.addEventListener("click", close);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) close();
    });

    modal.append(
      title,
      description,
      textarea,
      copyButton,
      closeButton
    );

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    textarea.focus();
  }

  function updateReminders() {
    installReminderStyles();

    const parent = quotesContainer.parentElement;
    if (!parent) return;

    let panel = document.getElementById("df-reminders");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "df-reminders";
      panel.className = "df-reminders";

      panel.innerHTML = `
        <h2>📨 Relances de devis</h2>
        <p class="df-reminder-subtitle">
          Repère les devis à relancer et prépare tes messages en un clic.
        </p>

        <div class="df-reminder-grid">
          <div class="df-reminder-card">
            <h3>⏳ Devis en attente</h3>
            <div class="df-reminder-pending"></div>
          </div>

          <div class="df-reminder-card">
            <h3>📅 Bientôt expirés</h3>
            <div class="df-reminder-expiring"></div>
          </div>
        </div>
      `;

      parent.insertBefore(panel, quotesContainer);
    }

    const pendingContainer =
      panel.querySelector(".df-reminder-pending");

    const expiringContainer =
      panel.querySelector(".df-reminder-expiring");

    const pendingQuotes = quotes.filter(quote => {
      if (quote.status !== "En attente") return false;

      const date = getLocalDate(quote.createdAt || quote.date);

      return date && -getDayDifference(date) >= 7;
    });

    const expiringQuotes = quotes.filter(quote => {
      if (quote.status !== "En attente" || !quote.validUntil) {
        return false;
      }

      const date = getLocalDate(quote.validUntil);
      if (!date) return false;

      const difference = getDayDifference(date);

      return difference >= 0 && difference <= 7;
    });

    function renderReminderList(container, list, type) {
      container.innerHTML = "";

      if (!list.length) {
        const empty = document.createElement("p");
        empty.className = "df-reminder-empty";
        empty.textContent = "Aucun devis à signaler.";
        container.appendChild(empty);
        return;
      }

      list.forEach(quote => {
        const item = document.createElement("div");
        item.className = "df-reminder-item";

        const name = document.createElement("strong");
        name.textContent = quote.client;

        const details = document.createElement("p");
        details.textContent =
          `${quote.number} · ${money(quote.total)}`;

        const date = document.createElement("p");

        if (type === "pending") {
          const created = getLocalDate(
            quote.createdAt || quote.date
          );

          date.textContent =
            `En attente depuis ${-getDayDifference(created)} jours`;
        } else {
          const expiry = getLocalDate(quote.validUntil);
          const days = getDayDifference(expiry);

          date.textContent = days === 0
            ? "Expire aujourd'hui"
            : `Expire dans ${days} jour(s)`;
        }

        const button = document.createElement("button");
        button.textContent = "✉️ Préparer une relance";

        button.addEventListener("click", () => {
          showReminderMessage(quote);
        });

        item.append(name, details, date, button);
        container.appendChild(item);
      });
    }

    renderReminderList(pendingContainer, pendingQuotes, "pending");
    renderReminderList(expiringContainer, expiringQuotes, "expiring");
  }

  // =====================================
  // 10. GENERATION DU PDF
  // =====================================

  function generatePDF(quote) {
    const company = getCompanySettings();
    const client = clients.find(c => c.id === quote.clientId);

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      notify(
        "Autorise les fenêtres pop-up pour générer le PDF.",
        "warning"
      );
      return;
    }

    const items = Array.isArray(quote.items) ? quote.items : [];
    const subtotal = calculateTotal(items);
    const total = Number(quote.total || 0);
    const discountAmount = Math.max(0, subtotal - total);

    const discount = subtotal > 0
      ? (discountAmount / subtotal * 100).toFixed(2)
      : "0";

    const rows = items.map(item => `
      <tr>
        <td>${escapeHTML(item.description)}</td>
        <td>${escapeHTML(item.quantity)}</td>
        <td>${money(item.unitPrice)}</td>
        <td>${money(item.quantity * item.unitPrice)}</td>
      </tr>
    `).join("");

    const documentHTML = `
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Devis ${escapeHTML(quote.number)}</title>

        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 35px;
            color: #202938;
            max-width: 900px;
            margin: auto;
          }

          h1 { color: #2563eb; }

          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 25px;
          }

          th, td {
            padding: 13px;
            border-bottom: 1px solid #ddd;
            text-align: left;
          }

          th { background: #eff6ff; }

          .total {
            text-align: right;
            margin-top: 30px;
            font-size: 18px;
            line-height: 1.8;
          }

          .section { margin-top: 30px; }

          @media print {
            body { padding: 0; }
          }
        </style>
      </head>

      <body>
        <h1>DEVIS ${escapeHTML(quote.number)}</h1>

        <h2>${escapeHTML(company.name || "Votre entreprise")}</h2>
        <p>${escapeHTML(company.address || "")}</p>
        <p>${escapeHTML(company.email || "")}</p>
        <p>${escapeHTML(company.phone || "")}</p>

        <div class="section">
          <h2>Informations client</h2>
          <p>Nom : ${escapeHTML(client?.name || quote.client)}</p>
          <p>E-mail : ${escapeHTML(client?.email || "")}</p>
          <p>Téléphone : ${escapeHTML(client?.phone || "")}</p>
          <p>Adresse : ${escapeHTML(client?.address || "")}</p>
        </div>

        <div class="section">
          <h2>Informations du devis</h2>
          <p>Date : ${escapeHTML(formatDate(quote.date))}</p>
          <p>Valable jusqu'au : ${escapeHTML(formatDate(quote.validUntil))}</p>
          <p>Statut : ${escapeHTML(quote.status)}</p>
        </div>

        <h2>Prestations</h2>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Quantité</th>
              <th>Prix unitaire</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div class="total">
          Sous-total : ${money(subtotal)}<br>
          Remise : ${money(discountAmount)} (${discount} %)<br>
          <strong>Total : ${money(total)}</strong>
        </div>

        <p style="margin-top:40px;">
          Document de démonstration à vérifier avant toute utilisation commerciale.
        </p>

        <script>
          window.onload = () => window.print();
        <\/script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(documentHTML);
    printWindow.document.close();
  }

  // =====================================
  // 11. AFFICHAGE DES DEVIS
  // =====================================

  function displayQuotes() {
    quotesContainer.innerHTML = "";

    const search = searchQuote
      ? searchQuote.value.toLowerCase().trim()
      : "";

    const filtered = quotes.filter(quote => {
      return (
        String(quote.client || "").toLowerCase().includes(search) ||
        String(quote.number || "").toLowerCase().includes(search)
      );
    });

    if (!filtered.length) {
      quotesContainer.textContent = "Aucun devis trouvé.";
      updateStats();
      updateReminders();
      return;
    }

    filtered.forEach(quote => {
      const card = document.createElement("div");
      card.className = "quote-card";

      const title = document.createElement("h3");
      title.textContent = quote.client;

      const number = document.createElement("p");
      number.textContent = "Numéro : " + quote.number;

      const total = document.createElement("p");
      total.textContent = "Total : " + money(quote.total);

      const date = document.createElement("p");
      date.textContent = "Date : " + formatDate(quote.date);

      const validity = document.createElement("p");
      validity.textContent =
        "Valable jusqu'au : " + formatDate(quote.validUntil);

      const description = document.createElement("p");
      description.style.whiteSpace = "pre-line";
      description.textContent = quote.items.map(item => {
        return `${item.description} — ${item.quantity} × ${money(item.unitPrice)}`;
      }).join("\n");

      const status = document.createElement("select");
      status.setAttribute("aria-label", "Statut du devis");

      ["En attente", "Accepté", "Refusé"].forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = quote.status === value;
        status.appendChild(option);
      });

      status.addEventListener("change", async () => {
        const previousStatus = quote.status;
        status.disabled = true;

        try {
          const { error } = await supabase
            .from("quotes")
            .update({ status: status.value })
            .eq("id", quote.id)
            .eq("user_id", user.id);

          if (error) throw error;

          quote.status = status.value;

          updateStats();
          updateReminders();
          displayClients();

          notify("Le statut du devis a été mis à jour.");
        } catch (error) {
          status.value = previousStatus;
          showError(error);
        } finally {
          status.disabled = false;
        }
      });

      const pdfButton = document.createElement("button");
      pdfButton.type = "button";
      pdfButton.textContent = "📄 Télécharger / imprimer PDF";
      pdfButton.addEventListener("click", () => generatePDF(quote));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "🗑️ Supprimer";

      deleteButton.addEventListener("click", async () => {
        const confirmed = await askConfirm(
          "Cette action est définitive. Veux-tu vraiment supprimer ce devis ?",
          "Supprimer le devis",
          true
        );

        if (!confirmed) return;

        deleteButton.disabled = true;

        try {
          const { error } = await supabase
            .from("quotes")
            .delete()
            .eq("id", quote.id)
            .eq("user_id", user.id);

          if (error) throw error;

          await loadCloudData();
          notify("Le devis a été supprimé.");
        } catch (error) {
          showError(error);
        } finally {
          deleteButton.disabled = false;
        }
      });

      card.append(
        title,
        number,
        total,
        date,
        validity,
        description,
        status,
        pdfButton,
        deleteButton
      );

      quotesContainer.appendChild(card);
    });

    updateStats();
    updateReminders();
  }

  searchQuote?.addEventListener("input", displayQuotes);

  // =====================================
  // 12. CREATION D'UN DEVIS
  // =====================================

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const submitButton = form.querySelector(
      'button[type="submit"], input[type="submit"]'
    );

    if (submitButton?.disabled) return;

    const clientName =
      document.getElementById("client").value.trim();

    const date = document.getElementById("date").value;
    const validUntil = document.getElementById("validUntil").value;

    const discount = Number(
      document.getElementById("discount").value || 0
    );

    const items = getItems();

    if (!clientName || !date || !validUntil || !items.length) {
      notify("Remplis toutes les informations du devis.", "warning");
      return;
    }

    if (
      validUntil < date ||
      !Number.isFinite(discount) ||
      discount < 0 ||
      discount > 100
    ) {
      notify("Vérifie les dates et le montant de la remise.", "warning");
      return;
    }

    if (items.some(item =>
      !item.description ||
      !Number.isFinite(item.quantity) ||
      !Number.isFinite(item.unitPrice) ||
      item.quantity <= 0 ||
      item.unitPrice < 0
    )) {
      notify(
        "Vérifie les prestations, les quantités et les prix.",
        "warning"
      );
      return;
    }

    if (items.some(item =>
      item.description.length > 300 ||
      item.quantity > 1000000 ||
      item.unitPrice > 100000000
    )) {
      notify("Une prestation contient une valeur trop élevée.", "warning");
      return;
    }

    if (submitButton) submitButton.disabled = true;

    try {
      let client = clients.find(c =>
        c.name.toLowerCase() === clientName.toLowerCase()
      );

      if (!client) {
        const { data, error } = await supabase
          .from("clients")
          .insert({
            user_id: user.id,
            name: clientName
          })
          .select()
          .single();

        if (error) throw error;

        client = data;
      }

      const subtotal = calculateTotal(items);
      const total = Math.round(
        subtotal * (1 - discount / 100) * 100
      ) / 100;

      const nextNumber = quotes.reduce((max, quote) => {
        const match = String(quote.number).match(/^DF-(\d+)$/);

        return match
          ? Math.max(max, Number(match[1]))
          : max;
      }, 0) + 1;

      const quoteNumber =
        "DF-" + String(nextNumber).padStart(4, "0");

      const { error } = await supabase
        .from("quotes")
        .insert({
          user_id: user.id,
          client_id: client.id,
          quote_number: quoteNumber,
          status: "En attente",
          issue_date: date,
          valid_until: validUntil,
          total,
          items
        });

      if (error) throw error;

      form.reset();

      const discountField = document.getElementById("discount");
      if (discountField) discountField.value = "0";

      itemsContainer.innerHTML = "";
      addItem();

      await loadCloudData();

      notify("Devis " + quoteNumber + " enregistré dans le cloud !");
    } catch (error) {
      showError(error);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  // =====================================
  // 13. MODIFICATION D'UN CLIENT
  // =====================================

  async function editClient(client) {
    const result = await customDialog({
      title: "Modifier le client",
      message: "Mets à jour les informations de ce client.",
      icon: "✏️",
      confirmText: "Enregistrer",
      fields: [
        {
          label: "Nom du client",
          value: client.name,
          required: true
        },
        {
          label: "Adresse e-mail",
          value: client.email || "",
          type: "email"
        },
        {
          label: "Téléphone",
          value: client.phone || ""
        },
        {
          label: "Adresse",
          value: client.address || ""
        }
      ]
    });

    if (!result) return;

    const [newName, newEmail, newPhone, newAddress] = result;

    if (!newName.trim()) {
      notify("Le nom est obligatoire.", "warning");
      return;
    }

    try {
      const { error } = await supabase
        .from("clients")
        .update({
          name: newName,
          email: newEmail || null,
          phone: newPhone || null,
          address: newAddress || null
        })
        .eq("id", client.id)
        .eq("user_id", user.id);

      if (error) throw error;

      await loadCloudData();
      notify("Client modifié avec succès !");
    } catch (error) {
      showError(error);
    }
  }

  // =====================================
  // 14. FICHE CLIENT
  // =====================================

  function closeClientProfile() {
    const overlay = document.querySelector(".client-modal-overlay");

    if (overlay) {
      overlay.remove();
      document.body.style.overflow = "";
    }

    document.removeEventListener(
      "keydown",
      handleClientModalKeydown
    );
  }

  function handleClientModalKeydown(event) {
    if (event.key === "Escape") {
      closeClientProfile();
    }
  }

  function showClientProfile(client) {
    closeClientProfile();

    const clientQuotes = quotes.filter(
      quote => quote.clientId === client.id
    );

    const totalQuotes = clientQuotes.reduce(
      (total, quote) => total + Number(quote.total || 0),
      0
    );

    const acceptedQuotes = clientQuotes.filter(
      quote => quote.status === "Accepté"
    ).length;

    const overlay = document.createElement("div");
    overlay.className = "client-modal-overlay";

    const modal = document.createElement("div");
    modal.className = "client-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "clientModalTitle");

    const quoteRows = clientQuotes.length
      ? clientQuotes.map(quote => {
          let statusClass = "";

          if (quote.status === "Accepté") statusClass = "accepted";
          if (quote.status === "Refusé") statusClass = "refused";

          return `
            <tr>
              <td>${escapeHTML(quote.number)}</td>
              <td>${escapeHTML(formatDate(quote.date))}</td>
              <td>${escapeHTML(money(quote.total))}</td>
              <td>
                <span class="client-status ${statusClass}">
                  ${escapeHTML(quote.status)}
                </span>
              </td>
            </tr>
          `;
        }).join("")
      : "";

    modal.innerHTML = `
      <button type="button" class="client-modal-close"
        aria-label="Fermer la fiche client">×</button>

      <div class="client-modal-header">
        <span class="client-modal-eyebrow">Espace client</span>
        <h2 id="clientModalTitle">${escapeHTML(client.name)}</h2>
        <p>Retrouve ici toutes les informations de ce client.</p>
      </div>

      <div class="client-modal-contact">
        <div class="client-contact-item">
          <span class="client-contact-label">Adresse e-mail</span>
          <span class="client-contact-value">
            ${escapeHTML(client.email || "Non renseignée")}
          </span>
        </div>

        <div class="client-contact-item">
          <span class="client-contact-label">Téléphone</span>
          <span class="client-contact-value">
            ${escapeHTML(client.phone || "Non renseigné")}
          </span>
        </div>

        <div class="client-contact-item" style="grid-column: 1 / -1;">
          <span class="client-contact-label">Adresse</span>
          <span class="client-contact-value">
            ${escapeHTML(client.address || "Non renseignée")}
          </span>
        </div>
      </div>

      <div class="client-modal-stats">
        <div class="client-modal-stat">
          <span>Nombre de devis</span>
          <strong>${clientQuotes.length}</strong>
        </div>

        <div class="client-modal-stat">
          <span>Montant cumulé</span>
          <strong>${escapeHTML(money(totalQuotes))}</strong>
        </div>

        <div class="client-modal-stat accepted">
          <span>Devis acceptés</span>
          <strong>${acceptedQuotes}</strong>
        </div>
      </div>

      <h3 class="client-modal-section-title">Historique des devis</h3>

      ${
        clientQuotes.length
          ? `
            <div class="client-modal-table-wrap">
              <table class="client-modal-table">
                <thead>
                  <tr>
                    <th>Numéro</th>
                    <th>Date</th>
                    <th>Montant</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>${quoteRows}</tbody>
              </table>
            </div>
          `
          : `
            <div class="client-modal-empty">
              Aucun devis n'a encore été créé pour ce client.
            </div>
          `
      }

      <div class="client-modal-actions">
        <button type="button" class="client-modal-edit">
          ✏️ Modifier le client
        </button>
        <button type="button" class="client-modal-close-action">
          Fermer
        </button>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";

    modal.querySelector(".client-modal-close")
      .addEventListener("click", closeClientProfile);

    modal.querySelector(".client-modal-close-action")
      .addEventListener("click", closeClientProfile);

    modal.querySelector(".client-modal-edit")
      .addEventListener("click", async () => {
        closeClientProfile();
        await editClient(client);
      });

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeClientProfile();
    });

    document.addEventListener(
      "keydown",
      handleClientModalKeydown
    );

    modal.querySelector(".client-modal-close").focus();
  }

  // =====================================
  // 15. AFFICHAGE DES CLIENTS
  // =====================================

  function displayClients() {
    const container = document.getElementById("clients");
    if (!container) return;

    container.innerHTML = "";

    const search = searchClient
      ? searchClient.value.toLowerCase().trim()
      : "";

    const filteredClients = clients.filter(client => {
      return [
        client.name,
        client.email,
        client.phone,
        client.address
      ].some(value =>
        String(value || "").toLowerCase().includes(search)
      );
    });

    if (!filteredClients.length) {
      container.textContent = "Aucun client trouvé.";
      return;
    }

    filteredClients.forEach(client => {
      const card = document.createElement("div");
      card.className = "client-card";

      const name = document.createElement("h3");
      name.textContent = client.name;

      const details = document.createElement("div");
      details.className = "client-details";

      if (client.email) {
        const email = document.createElement("p");
        email.textContent = "✉️ " + client.email;
        details.appendChild(email);
      }

      if (client.phone) {
        const phone = document.createElement("p");
        phone.textContent = "📞 " + client.phone;
        details.appendChild(phone);
      }

      if (client.address) {
        const address = document.createElement("p");
        address.textContent = "📍 " + client.address;
        details.appendChild(address);
      }

      const historyTitle = document.createElement("h4");
      historyTitle.textContent = "Historique des devis";

      const history = document.createElement("div");
      history.className = "client-history";

      const clientQuotes = quotes.filter(
        quote => quote.clientId === client.id
      );

      if (!clientQuotes.length) {
        history.textContent = "Aucun devis pour ce client.";
      } else {
        clientQuotes.forEach(quote => {
          const line = document.createElement("p");

          line.textContent =
            `${quote.number} — ${formatDate(quote.date)} — ${money(quote.total)} — ${quote.status}`;

          history.appendChild(line);
        });
      }

      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.textContent = "👁️ Voir la fiche";

      viewButton.addEventListener("click", () => {
        showClientProfile(client);
      });

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "✏️ Modifier";

      editButton.addEventListener("click", async () => {
        await editClient(client);
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "🗑️ Supprimer";

      deleteButton.addEventListener("click", async () => {
        const hasQuotes = quotes.some(
          quote => quote.clientId === client.id
        );

        if (hasQuotes) {
          notify(
            "Ce client possède des devis. Supprime d'abord ses devis.",
            "warning"
          );
          return;
        }

        const confirmed = await askConfirm(
          "Veux-tu vraiment supprimer ce client ? Cette action est définitive.",
          "Supprimer le client",
          true
        );

        if (!confirmed) return;

        deleteButton.disabled = true;

        try {
          const { error } = await supabase
            .from("clients")
            .delete()
            .eq("id", client.id)
            .eq("user_id", user.id);

          if (error) throw error;

          await loadCloudData();
          notify("Le client a été supprimé.");
        } catch (error) {
          showError(error);
        } finally {
          deleteButton.disabled = false;
        }
      });

      card.append(
        name,
        details,
        historyTitle,
        history,
        viewButton,
        editButton,
        deleteButton
      );

      container.appendChild(card);
    });
  }

  // =====================================
  // 16. AJOUT D'UN CLIENT
  // =====================================

  clientForm.addEventListener("submit", async event => {
    event.preventDefault();

    const name =
      document.getElementById("newClient").value.trim();

    const email =
      document.getElementById("clientEmail").value.trim();

    const phone =
      document.getElementById("clientPhone").value.trim();

    const address =
      document.getElementById("clientAddress").value.trim();

    if (!name) {
      notify("Le nom du client est obligatoire.", "warning");
      return;
    }

    if (clients.some(c =>
      c.name.toLowerCase() === name.toLowerCase()
    )) {
      notify("Ce client existe déjà.", "warning");
      return;
    }

    const submitButton = clientForm.querySelector(
      'button[type="submit"], input[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;

    try {
      const { error } = await supabase
        .from("clients")
        .insert({
          user_id: user.id,
          name,
          email: email || null,
          phone: phone || null,
          address: address || null
        });

      if (error) throw error;

      clientForm.reset();

      await loadCloudData();

      notify("Client enregistré dans le cloud !");
    } catch (error) {
      showError(error);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  searchClient?.addEventListener("input", displayClients);

  // =====================================
  // 17. PARAMETRES DE L'ENTREPRISE
  // =====================================

  const companyForm = document.getElementById("companyForm");

  if (companyForm) {
    const fields = {
      name: document.getElementById("companyName"),
      address: document.getElementById("companyAddress"),
      email: document.getElementById("companyEmail"),
      phone: document.getElementById("companyPhone")
    };

    const company = getCompanySettings();

    Object.keys(fields).forEach(key => {
      if (fields[key]) {
        fields[key].value = company[key] || "";
      }
    });

    companyForm.addEventListener("submit", event => {
      event.preventDefault();

      const updatedCompany = {};

      Object.keys(fields).forEach(key => {
        updatedCompany[key] = fields[key]
          ? fields[key].value.trim()
          : "";
      });

      try {
        localStorage.setItem(
          "devisflow_company",
          JSON.stringify(updatedCompany)
        );

        const message = document.getElementById("companyMessage");

        if (message) {
          message.textContent =
            "Paramètres enregistrés sur cet appareil.";
        }

        notify("Les paramètres de l'entreprise ont été enregistrés.");
      } catch (error) {
        console.error("Erreur paramètres :", error);

        notify(
          "Impossible d'enregistrer les paramètres sur cet appareil.",
          "error"
        );
      }
    });
  }

  // =====================================
  // 18. DEMARRAGE DE L'APPLICATION
  // =====================================

  try {
    await loadCloudData();
  } catch (error) {
    console.error("Erreur de chargement Supabase :", error);

    notify(
      "Impossible de charger les données. Vérifie Supabase et les règles RLS.",
      "error"
    );
  }

})();
