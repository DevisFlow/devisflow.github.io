
"use strict";

(async function initDevisFlow() {
  // =====================================
  // CONNEXION ET AUTHENTIFICATION
  // =====================================

  const { supabase } = await import("./auth.js");

  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();

  if (sessionError || !sessionData.session) {
    window.location.href = "login.html";
    return;
  }

  const user = sessionData.session.user;

  // =====================================
  // ELEMENTS HTML
  // =====================================

  const form = document.getElementById("quoteForm");
  const quotesContainer = document.getElementById("quotes");
  const searchQuote = document.getElementById("searchQuote");
  const itemsContainer = document.getElementById("itemsContainer");
  const addItemButton = document.getElementById("addItemButton");
  const quoteTotal = document.getElementById("quoteTotal");

  const clientForm = document.getElementById("clientForm");
  const searchClient = document.getElementById("searchClient");

  if (!form || !quotesContainer || !itemsContainer ||
      !addItemButton || !quoteTotal || !clientForm) {
    console.error("DevisFlow : élément HTML manquant.");
    return;
  }

  let quotes = [];
  let clients = [];

  // =====================================
  // OUTILS
  // =====================================

  function money(value) {
    return Number(value || 0).toLocaleString("fr-FR", {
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
        Number(item.quantity) * Number(item.unitPrice);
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

  function showError(error) {
    console.error("DevisFlow :", error);
    alert(
      "Une erreur est survenue. Vérifie ta connexion et réessaie."
    );
  }

  // =====================================
  // CHARGEMENT DES DONNEES CLOUD
  // =====================================

  async function loadCloudData() {
    const clientResult = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });

    if (clientResult.error) throw clientResult.error;

    clients = clientResult.data || [];

    const quoteResult = await supabase
      .from("quotes")
      .select("*")
      .order("created_at", { ascending: false });

    if (quoteResult.error) throw quoteResult.error;

    quotes = (quoteResult.data || []).map(row => {
      const client = clients.find(c => c.id === row.client_id);

      return {
        id: row.id,
        clientId: row.client_id,
        client: client ? client.name : "Client",
        number: row.quote_number,
        date: row.issue_date,
        validUntil: row.valid_until,
        createdAt: row.created_at,
        items: row.items || [],
        total: Number(row.total || 0),
        status: row.status
      };
    });

    displayQuotes();
    displayClients();
    updateStats();
  }

  // =====================================
  // PRESTATIONS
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

    quoteTotal.textContent = money(
      subtotal * (1 - discount / 100)
    );
  }

  function addItem() {
    const row = document.createElement("div");
    row.className = "item-row";

    row.innerHTML = `
      <div class="item-field description-field">
        <label>Description</label>
        <input class="item-name"
          type="text"
          placeholder="Ex : Création de logo"
          required>
      </div>

      <div class="item-field">
        <label>Quantité</label>
        <input class="item-quantity"
          type="number"
          min="0.01"
          step="0.01"
          value="1"
          required>
      </div>

      <div class="item-field">
        <label>Prix unitaire (€)</label>
        <input class="item-price"
          type="number"
          min="0"
          step="0.01"
          placeholder="40"
          required>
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
        alert("Un devis doit contenir au moins une prestation.");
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
  // TABLEAU DE BORD ET STATISTIQUES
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

    // Nombre total de devis
    const totalCount = quotes.length;

    // Montant de tous les devis
    const totalAmount = quotes.reduce(
      (sum, quote) => sum + Number(quote.total || 0),
      0
    );

    // Devis acceptés
    const acceptedQuotes = quotes.filter(
      quote => quote.status === "Accepté"
    );

    const acceptedCount = acceptedQuotes.length;

    // Montant des devis acceptés
    const acceptedAmount = acceptedQuotes.reduce(
      (sum, quote) => sum + Number(quote.total || 0),
      0
    );

    // Devis en attente
    const pendingCount = quotes.filter(
      quote => quote.status === "En attente"
    ).length;

    // Taux d'acceptation
    const acceptanceRate = totalCount > 0
      ? Math.round((acceptedCount / totalCount) * 100)
      : 0;

    // Mise à jour des statistiques
    if (totalElement) {
      totalElement.textContent = totalCount;
    }

    if (amountElement) {
      amountElement.textContent = money(totalAmount);
    }

    if (acceptedElement) {
      acceptedElement.textContent = acceptedCount;
    }

    if (pendingElement) {
      pendingElement.textContent = pendingCount;
    }

    if (acceptedAmountElement) {
      acceptedAmountElement.textContent = money(acceptedAmount);
    }

    if (acceptanceRateElement) {
      acceptanceRateElement.textContent = acceptanceRate + " %";
    }

    // Date du tableau de bord
    if (dashboardDate) {
      dashboardDate.textContent = new Date().toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    }

    // Activité récente
    if (recentActivity) {
      recentActivity.innerHTML = "";

      const latestQuotes = [...quotes]
        .sort((a, b) => {
          const dateA = new Date(a.createdAt || a.date || 0).getTime();
          const dateB = new Date(b.createdAt || b.date || 0).getTime();

          return dateB - dateA;
        })
        .slice(0, 5);

      if (latestQuotes.length === 0) {
        recentActivity.innerHTML = `
          <div class="activity-empty">
            Aucune activité pour le moment. Ton premier devis apparaîtra ici !
          </div>
        `;
      } else {
        latestQuotes.forEach(quote => {
          let statusClass = "pending";

          if (quote.status === "Accepté") {
            statusClass = "accepted";
          } else if (quote.status === "Refusé") {
            statusClass = "refused";
          }

          const activityDate = formatDate(
            quote.createdAt || quote.date
          );

          const item = document.createElement("div");
          item.className = "activity-item";

          item.innerHTML = `
            <div class="activity-main">
              <span class="activity-number">
                ${escapeHTML(quote.number)} · ${escapeHTML(quote.client)}
              </span>

              <span class="activity-meta">
                Créé le ${escapeHTML(activityDate)}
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
    }
  }

  // =====================================
  // PARAMETRES ENTREPRISE
  // =====================================

  function getCompanySettings() {
    try {
      return JSON.parse(
        localStorage.getItem("devisflow_company")
      ) || {};
    } catch {
      return {};
    }
  }

  // =====================================
  // GENERATION PDF
  // =====================================

  function generatePDF(quote) {
    const company = getCompanySettings();

    const client = clients.find(
      c => c.id === quote.clientId
    );

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Autorise les fenêtres pop-up pour générer le PDF.");
      return;
    }

    const items = quote.items || [];
    const subtotal = calculateTotal(items);
    const total = Number(quote.total || 0);
    const discountAmount = subtotal - total;

    const discount = subtotal > 0
      ? (discountAmount / subtotal * 100).toFixed(2)
      : 0;

    const rows = items.map(item => `
      <tr>
        <td>${escapeHTML(item.description)}</td>
        <td>${escapeHTML(item.quantity)}</td>
        <td>${money(item.unitPrice)}</td>
        <td>${money(item.quantity * item.unitPrice)}</td>
      </tr>
    `).join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="fr">
      <head>
        <meta charset="UTF-8">
        <title>Devis ${escapeHTML(quote.number)}</title>

        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 35px;
            color: #202938;
          }

          h1 {
            color: #2563eb;
          }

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

          th {
            background: #eff6ff;
          }

          .total {
            text-align: right;
            margin-top: 30px;
            font-size: 20px;
          }

          .section {
            margin-top: 30px;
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
          <p>Date : ${escapeHTML(quote.date)}</p>
          <p>Valable jusqu'au : ${escapeHTML(quote.validUntil || "")}</p>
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
    `);

    printWindow.document.close();
  }

  // =====================================
  // AFFICHAGE DES DEVIS
  // =====================================

  function displayQuotes() {
    quotesContainer.innerHTML = "";

    const search = searchQuote
      ? searchQuote.value.toLowerCase().trim()
      : "";

    const filtered = quotes.filter(quote =>
      quote.client.toLowerCase().includes(search) ||
      quote.number.toLowerCase().includes(search)
    );

    if (!filtered.length) {
      quotesContainer.textContent = "Aucun devis trouvé.";
      updateStats();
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
      date.textContent = "Date : " + quote.date;

      const validity = document.createElement("p");
      validity.textContent =
        "Valable jusqu'au : " + (quote.validUntil || "");

      const description = document.createElement("p");
      description.textContent = quote.items.map(item =>
        `${item.description} — ${item.quantity} × ${money(item.unitPrice)}`
      ).join("\n");

      const status = document.createElement("select");

      ["En attente", "Accepté", "Refusé"].forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = quote.status === value;
        status.appendChild(option);
      });

      status.addEventListener("change", async () => {
        const { error } = await supabase
          .from("quotes")
          .update({ status: status.value })
          .eq("id", quote.id);

        if (error) {
          showError(error);
          status.value = quote.status;
          return;
        }

        quote.status = status.value;
        updateStats();
        displayClients();
      });

      const pdfButton = document.createElement("button");
      pdfButton.textContent = "📄 Télécharger / imprimer PDF";
      pdfButton.addEventListener("click", () => generatePDF(quote));

      const deleteButton = document.createElement("button");
      deleteButton.textContent = "🗑️ Supprimer";

      deleteButton.addEventListener("click", async () => {
        if (!confirm("Supprimer ce devis ?")) return;

        try {
          const { error } = await supabase
            .from("quotes")
            .delete()
            .eq("id", quote.id);

          if (error) throw error;

          await loadCloudData();
        } catch (error) {
          showError(error);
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
  }

  searchQuote?.addEventListener("input", displayQuotes);

  // =====================================
  // CREATION D'UN DEVIS
  // =====================================

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const clientName = document.getElementById("client").value.trim();
    const date = document.getElementById("date").value;
    const validUntil = document.getElementById("validUntil").value;

    const discount = Number(
      document.getElementById("discount").value || 0
    );

    const items = getItems();

    if (!clientName || !date || !validUntil || !items.length) {
      alert("Remplis toutes les informations du devis.");
      return;
    }

    if (validUntil < date || discount < 0 || discount > 100) {
      alert("Vérifie les dates et la remise.");
      return;
    }

    if (items.some(item =>
      !item.description ||
      !Number.isFinite(item.quantity) ||
      !Number.isFinite(item.unitPrice) ||
      item.quantity <= 0 ||
      item.unitPrice < 0
    )) {
      alert("Vérifie les prestations, quantités et prix.");
      return;
    }

    try {
      let client = clients.find(
        c => c.name.toLowerCase() === clientName.toLowerCase()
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
      const total = subtotal * (1 - discount / 100);

      const nextNumber = quotes.reduce((max, quote) => {
        const match = quote.number.match(/^DF-(\d+)$/);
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
          total: total,
          items: items
        });

      if (error) throw error;

      form.reset();
      document.getElementById("discount").value = "0";

      itemsContainer.innerHTML = "";
      addItem();

      await loadCloudData();

      alert("Devis " + quoteNumber + " enregistré dans le cloud !");

    } catch (error) {
      showError(error);
    }
  });

  // =====================================
  // MODIFICATION D'UN CLIENT
  // =====================================

  async function editClient(client) {
    const newName = prompt("Nom du client :", client.name);
    if (newName === null) return;

    const newEmail = prompt("Email :", client.email || "");
    if (newEmail === null) return;

    const newPhone = prompt("Téléphone :", client.phone || "");
    if (newPhone === null) return;

    const newAddress = prompt("Adresse :", client.address || "");
    if (newAddress === null) return;

    if (!newName.trim()) {
      alert("Le nom est obligatoire.");
      return;
    }

    try {
      const { error } = await supabase
        .from("clients")
        .update({
          name: newName.trim(),
          email: newEmail.trim() || null,
          phone: newPhone.trim() || null,
          address: newAddress.trim() || null
        })
        .eq("id", client.id)
        .eq("user_id", user.id);

      if (error) throw error;

      await loadCloudData();
      alert("Client modifié avec succès !");
    } catch (error) {
      showError(error);
    }
  }

  // =====================================
  // FERMETURE DE LA FICHE CLIENT
  // =====================================

  function closeClientProfile() {
    const overlay = document.querySelector(".client-modal-overlay");

    if (overlay) {
      overlay.remove();
      document.body.style.overflow = "";
    }

    document.removeEventListener("keydown", handleClientModalKeydown);
  }

  function handleClientModalKeydown(event) {
    if (event.key === "Escape") {
      closeClientProfile();
    }
  }

  // =====================================
  // FICHE CLIENT DESIGN
  // =====================================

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

          if (quote.status === "Accepté") {
            statusClass = "accepted";
          } else if (quote.status === "Refusé") {
            statusClass = "refused";
          }

          return `
            <tr>
              <td>${escapeHTML(quote.number)}</td>
              <td>${escapeHTML(quote.date)}</td>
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
      <button
        type="button"
        class="client-modal-close"
        aria-label="Fermer la fiche client"
      >×</button>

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

      <h3 class="client-modal-section-title">
        Historique des devis
      </h3>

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
      if (event.target === overlay) {
        closeClientProfile();
      }
    });

    document.addEventListener("keydown", handleClientModalKeydown);

    modal.querySelector(".client-modal-close").focus();
  }

  // =====================================
  // AFFICHAGE DES CLIENTS
  // =====================================

  function displayClients() {
    const container = document.getElementById("clients");
    if (!container) return;

    container.innerHTML = "";

    const search = searchClient
      ? searchClient.value.toLowerCase().trim()
      : "";

    const filteredClients = clients.filter(client =>
      [
        client.name,
        client.email,
        client.phone,
        client.address
      ].some(value =>
        String(value || "").toLowerCase().includes(search)
      )
    );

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
            `${quote.number} — ${quote.date} — ${money(quote.total)} — ${quote.status}`;

          history.appendChild(line);
        });
      }

      const viewButton = document.createElement("button");
      viewButton.textContent = "👁️ Voir la fiche";

      viewButton.addEventListener("click", () => {
        showClientProfile(client);
      });

      const editButton = document.createElement("button");
      editButton.textContent = "✏️ Modifier";

      editButton.addEventListener("click", async () => {
        await editClient(client);
      });

      const deleteButton = document.createElement("button");
      deleteButton.textContent = "🗑️ Supprimer";

      deleteButton.addEventListener("click", async () => {
        const hasQuotes = quotes.some(
          quote => quote.clientId === client.id
        );

        if (hasQuotes) {
          alert(
            "Ce client possède des devis. Supprime d'abord ses devis."
          );
          return;
        }

        if (!confirm("Supprimer ce client ?")) return;

        try {
          const { error } = await supabase
            .from("clients")
            .delete()
            .eq("id", client.id)
            .eq("user_id", user.id);

          if (error) throw error;

          await loadCloudData();
        } catch (error) {
          showError(error);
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
  // AJOUT D'UN CLIENT
  // =====================================

  clientForm.addEventListener("submit", async event => {
    event.preventDefault();

    const name = document.getElementById("newClient").value.trim();
    const email = document.getElementById("clientEmail").value.trim();
    const phone = document.getElementById("clientPhone").value.trim();
    const address = document.getElementById("clientAddress").value.trim();

    if (!name) return;

    if (clients.some(c =>
      c.name.toLowerCase() === name.toLowerCase()
    )) {
      alert("Ce client existe déjà.");
      return;
    }

    try {
      const { error } = await supabase
        .from("clients")
        .insert({
          user_id: user.id,
          name: name,
          email: email || null,
          phone: phone || null,
          address: address || null
        });

      if (error) throw error;

      clientForm.reset();

      await loadCloudData();

      alert("Client enregistré dans le cloud !");

    } catch (error) {
      showError(error);
    }
  });

  searchClient?.addEventListener("input", displayClients);

  // =====================================
  // PARAMETRES DE L'ENTREPRISE
  // =====================================

  const companyForm = document.getElementById("companyForm");

  if (companyForm) {
    const fields = {
      name: document.getElementById("companyName"),
      address: document.getElementById("companyAddress"),
      email: document.getElementById("companyEmail"),
      phone: document.getElementById("companyPhone")
    };

    let company = getCompanySettings();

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

      localStorage.setItem(
        "devisflow_company",
        JSON.stringify(updatedCompany)
      );

      const message = document.getElementById("companyMessage");

      if (message) {
        message.textContent =
          "Paramètres enregistrés sur cet appareil.";
      }
    });
  }

  // =====================================
  // DEMARRAGE
  // =====================================

  try {
    await loadCloudData();

    console.log("DevisFlow : données cloud chargées !");

  } catch (error) {
    console.error("Erreur de chargement Supabase :", error);

    alert(
      "Impossible de charger les données. Vérifie Supabase et les règles RLS."
    );
  }

})();
