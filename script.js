
"use strict";

// =====================================
// DEVlSFLOW - VERSION SUPABASE
// =====================================

(async function initDevisFlow() {
  const { supabase } = await import("./auth.js");

  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();

  if (sessionError || !sessionData.session) {
    window.location.href = "login.html";
    return;
  }

  const user = sessionData.session.user;

  const form = document.getElementById("quoteForm");
  const quotesContainer = document.getElementById("quotes");
  const searchQuote = document.getElementById("searchQuote");
  const itemsContainer = document.getElementById("itemsContainer");
  const addItemButton = document.getElementById("addItemButton");
  const quoteTotal = document.getElementById("quoteTotal");
  const clientForm = document.getElementById("clientForm");

  if (!form || !quotesContainer || !itemsContainer ||
      !addItemButton || !quoteTotal) {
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
    return items.reduce(
      (total, item) =>
        total + Number(item.quantity) * Number(item.unitPrice),
      0
    );
  }

  function showError(error) {
    console.error("DevisFlow :", error);
    alert("Une erreur est survenue. Vérifie ta connexion et réessaie.");
  }

  // =====================================
  // CHARGEMENT SUPABASE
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
        items: row.items || [],
        total: Number(row.total),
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

      <button type="button" class="remove-item">Supprimer</button>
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
  // STATISTIQUES
  // =====================================

  function updateStats() {
    const totalElement = document.getElementById("totalQuotes");
    const amountElement = document.getElementById("totalAmount");
    const acceptedElement = document.getElementById("acceptedQuotes");

    if (totalElement) totalElement.textContent = quotes.length;

    if (amountElement) {
      amountElement.textContent = money(
        quotes.reduce((sum, quote) => sum + quote.total, 0)
      );
    }

    if (acceptedElement) {
      acceptedElement.textContent = quotes.filter(
        quote => quote.status === "Accepté"
      ).length;
    }
  }

  // =====================================
  // PDF
  // =====================================

  function generatePDF(quote) {
    let company = {};

    try {
      company = JSON.parse(
        localStorage.getItem("devisflow_company")
      ) || {};
    } catch {
      company = {};
    }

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
          body { font-family: Arial; padding: 35px; color: #202938; }
          h1 { color: #2563eb; }
          table { width: 100%; border-collapse: collapse; margin-top: 25px; }
          th, td { padding: 13px; border-bottom: 1px solid #ddd; text-align: left; }
          th { background: #eff6ff; }
          .total { text-align: right; margin-top: 30px; font-size: 22px; }
        </style>
      </head>
      <body>
        <h1>DEVIS ${escapeHTML(quote.number)}</h1>
        <h2>${escapeHTML(company.name || "Votre entreprise")}</h2>
        <p>${escapeHTML(company.address || "")}</p>
        <p>${escapeHTML(company.email || "")}</p>
        <p>${escapeHTML(company.phone || "")}</p>

        <h2>Informations client</h2>
        <p>Client : ${escapeHTML(quote.client)}</p>
        <p>Date : ${escapeHTML(quote.date)}</p>
        <p>Valable jusqu'au : ${escapeHTML(quote.validUntil)}</p>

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

        <p>Document de démonstration à vérifier avant toute utilisation commerciale.</p>
        <script>window.onload = () => window.print();<\/script>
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
      quotesContainer.innerHTML = "<p>Aucun devis pour le moment.</p>";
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
      validity.textContent = "Valable jusqu'au : " + (quote.validUntil || "");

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
          return;
        }

        quote.status = status.value;
        updateStats();
      });

      const pdfButton = document.createElement("button");
      pdfButton.textContent = "📄 PDF";
      pdfButton.addEventListener("click", () => generatePDF(quote));

      const deleteButton = document.createElement("button");
      deleteButton.textContent = "🗑️ Supprimer";

      deleteButton.addEventListener("click", async () => {
        if (!confirm("Supprimer ce devis ?")) return;

        const { error } = await supabase
          .from("quotes")
          .delete()
          .eq("id", quote.id);

        if (error) {
          showError(error);
          return;
        }

        await loadCloudData();
      });

      card.append(
        title, number, total, date, validity,
        description, status, pdfButton, deleteButton
      );

      quotesContainer.appendChild(card);
    });

    updateStats();
  }

  // =====================================
  // CRÉATION D'UN DEVIS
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
      // Retrouver ou créer le client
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
        return match ? Math.max(max, Number(match[1])) : max;
      }, 0) + 1;

      const quoteNumber = "DF-" + String(nextNumber).padStart(4, "0");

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
  // RECHERCHE
  // =====================================

  searchQuote?.addEventListener("input", displayQuotes);

  // =====================================
  // CLIENTS
  // =====================================

  function displayClients() {
    const container = document.getElementById("clients");
    if (!container) return;

    container.innerHTML = "";

    if (!clients.length) {
      container.innerHTML = "<p>Aucun client pour le moment.</p>";
      return;
    }

    clients.forEach(client => {
      const card = document.createElement("div");
      card.className = "client-card";

      const name = document.createElement("p");
      name.textContent = client.name;

      const button = document.createElement("button");
      button.textContent = "🗑️ Supprimer";

      button.addEventListener("click", async () => {
        const hasQuotes = quotes.some(
          quote => quote.clientId === client.id
        );

        if (hasQuotes) {
          alert("Ce client possède des devis. Supprime d'abord ses devis.");
          return;
        }

        if (!confirm("Supprimer ce client ?")) return;

        const { error } = await supabase
          .from("clients")
          .delete()
          .eq("id", client.id);

        if (error) {
          showError(error);
          return;
        }

        await loadCloudData();
      });

      card.append(name, button);
      container.appendChild(card);
    });
  }

  if (clientForm) {
    clientForm.addEventListener("submit", async event => {
      event.preventDefault();

      const input = document.getElementById("newClient");
      const name = input.value.trim();

      if (!name) return;

      if (clients.some(c =>
        c.name.toLowerCase() === name.toLowerCase()
      )) {
        alert("Ce client existe déjà.");
        return;
      }

      const { error } = await supabase
        .from("clients")
        .insert({
          user_id: user.id,
          name: name
        });

      if (error) {
        showError(error);
        return;
      }

      clientForm.reset();
      await loadCloudData();
    });
  }

  // =====================================
  // PARAMÈTRES ENTREPRISE
  // =====================================

  const companyForm = document.getElementById("companyForm");

  if (companyForm) {
    const fields = {
      name: document.getElementById("companyName"),
      address: document.getElementById("companyAddress"),
      email: document.getElementById("companyEmail"),
      phone: document.getElementById("companyPhone")
    };

    let company = {};

    try {
      company = JSON.parse(
        localStorage.getItem("devisflow_company")
      ) || {};
    } catch {
      company = {};
    }

    Object.keys(fields).forEach(key => {
      if (fields[key]) fields[key].value = company[key] || "";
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
        message.textContent = "Paramètres enregistrés sur cet appareil.";
      }
    });
  }

  // =====================================
  // DÉMARRAGE
  // =====================================

  try {
    await loadCloudData();
    console.log("DevisFlow : données cloud chargées !");
  } catch (error) {
    console.error("Erreur de chargement Supabase :", error);
    alert("Impossible de charger les données. Vérifie Supabase et les règles RLS.");
  }

})();

displayQuotes();
displayClients();
updateStats();
updateQuoteTotal();
