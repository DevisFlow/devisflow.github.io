
"use strict";

// =====================================
// DEVISFLOW - SCRIPT COMPLET
// =====================================

// ÉLÉMENTS HTML
const form = document.getElementById("quoteForm");
const quotesContainer = document.getElementById("quotes");
const searchQuote = document.getElementById("searchQuote");
const itemsContainer = document.getElementById("itemsContainer");
const addItemButton = document.getElementById("addItemButton");
const quoteTotal = document.getElementById("quoteTotal");

// Vérification des éléments essentiels
if (!form || !quotesContainer || !itemsContainer ||
    !addItemButton || !quoteTotal) {
  throw new Error(
    "DevisFlow : un élément HTML est introuvable. Vérifie index.html."
  );
}

// DONNÉES ENREGISTRÉES
function loadData(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

let quotes = loadData("devisflow_quotes", []);
let clients = loadData("devisflow_clients", []);

function saveQuotes() {
  localStorage.setItem("devisflow_quotes", JSON.stringify(quotes));
}

function saveClients() {
  localStorage.setItem("devisflow_clients", JSON.stringify(clients));
}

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
    (total, item) => total + item.quantity * item.unitPrice,
    0
  );
}

// =====================================
// PRESTATIONS MULTIPLES
// =====================================

function addItem() {
  const row = document.createElement("div");
  row.className = "item-row";

  row.innerHTML = `
    <div class="item-field description-field">
      <label>Description</label>
      <input
        class="item-name"
        type="text"
        placeholder="Ex : Création de logo"
        required
      >
    </div>

    <div class="item-field">
      <label>Quantité</label>
      <input
        class="item-quantity"
        type="number"
        min="0.01"
        step="0.01"
        value="1"
        required
      >
    </div>

    <div class="item-field">
      <label>Prix unitaire (€)</label>
      <input
        class="item-price"
        type="number"
        min="0"
        step="0.01"
        placeholder="40"
        required
      >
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
    
function updateQuoteTotal() {
  const subtotal = calculateTotal(getItems());

  const discountInput = document.getElementById("discount");
  const discount = discountInput
    ? Number(discountInput.value || 0)
    : 0;

  const total = subtotal * (1 - discount / 100);

  quoteTotal.textContent = money(total);
}

  });

  itemsContainer.appendChild(row);
  updateQuoteTotal();
}

function getItems() {
  return [...itemsContainer.querySelectorAll(".item-row")].map(row => ({
    description: row.querySelector(".item-name").value.trim(),
    quantity: Number(row.querySelector(".item-quantity").value),
    unitPrice: Number(row.querySelector(".item-price").value)
  }));
}

function updateQuoteTotal() {
  const total = calculateTotal(getItems());
  quoteTotal.textContent = money(total);
}

addItemButton.addEventListener("click", addItem);
document.getElementById("discount").addEventListener(
  "input",
  updateQuoteTotal
);
// CRÉER LA PREMIÈRE LIGNE AUTOMATIQUEMENT
addItem();

// =====================================
// STATISTIQUES
// =====================================

function updateStats() {
  const totalElement = document.getElementById("totalQuotes");
  const amountElement = document.getElementById("totalAmount");
  const acceptedElement = document.getElementById("acceptedQuotes");

  const totalAmount = quotes.reduce(
    (sum, quote) => sum + Number(
      quote.total ?? quote.amount ?? 0
    ),
    0
  );

  const accepted = quotes.filter(
    quote => quote.status === "Accepté"
  ).length;

  if (totalElement) {
    totalElement.textContent = quotes.length;
  }

  if (amountElement) {
    amountElement.textContent = money(totalAmount);
  }

  if (acceptedElement) {
    acceptedElement.textContent = accepted;
  }
}

// =====================================
// PDF
// =====================================

function generatePDF(quote) {
  const company = loadData("devisflow_company", {});
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    alert("Autorise les fenêtres pop-up pour générer le PDF.");
    return;
  }

  // Compatibilité avec les anciens devis
  const items = quote.items || [{
    description: quote.description || "Ancienne prestation",
    quantity: 1,
    unitPrice: Number(quote.amount || 0)
  }];

  const total = Number(
    quote.total ?? calculateTotal(items)
  );
const number = quote.number || "Ancien devis";
const subtotal = quote.subtotal ?? total;
const discount = quote.discount || 0;
const discountAmount = quote.discountAmount || 0;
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
      <title>DevisFlow - Devis</title>

      <style>
        body {
          font-family: Arial, sans-serif;
          padding: 35px;
          color: #202938;
        }

        .header {
          display: flex;
          justify-content: space-between;
          gap: 20px;
          border-bottom: 3px solid #2563eb;
          padding-bottom: 20px;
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

        th {
          background: #eff6ff;
          color: #1d4ed8;
        }

        .total {
          text-align: right;
          margin-top: 30px;
          font-size: 24px;
          color: #1d4ed8;
          font-weight: bold;
        }

        .conditions {
          margin-top: 50px;
          color: #64748b;
          font-size: 13px;
        }

        .signatures {
          display: flex;
          justify-content: space-between;
          gap: 30px;
          margin-top: 60px;
        }

        .signatures div {
          width: 40%;
          border-top: 1px solid #999;
          padding-top: 10px;
        }

        @media print {
          body { padding: 15px; }
        }
      </style>
    </head>

    <body>
      <div class="header">
        <div>
          <h1>DEVIS</h1>
          <p>DevisFlow</p>
        </div>

        <div>
          <strong>${escapeHTML(company.name || "Votre entreprise")}</strong><br>
          ${escapeHTML(company.address || "")}<br>
          ${escapeHTML(company.email || "")}<br>
          ${escapeHTML(company.phone || "")}
        </div>
      </div>

      <h2>Informations client</h2>
     <p>Numéro : ${escapeHTML(number)}</p>
<p>Client : ${escapeHTML(quote.client)}</p>
<p>Date : ${escapeHTML(quote.date)}</p>
<p>Valable jusqu'au : ${escapeHTML(quote.validUntil || "Non précisée")}</p>
<p>Statut : ${escapeHTML(quote.status || "En attente")}</p>

      <h2>Détail des prestations</h2>

      <table>
        <thead>
          <tr>
            <th>Prestation</th>
            <th>Quantité</th>
            <th>Prix unitaire</th>
            <th>Total</th>
          </tr>
        </thead>

        <tbody>
          ${rows}
        </tbody>
      </table>

     <div class="total">
  Sous-total : ${money(subtotal)}<br>
  Remise (${discount} %) : -${money(discountAmount)}<br>
  TOTAL À PAYER : ${money(total)}
</div>

      <div class="conditions">
        Conditions de paiement à définir.<br>
        Modèle de démonstration à vérifier avant toute utilisation commerciale.
      </div>

      <div class="signatures">
        <div>Signature de l'entreprise</div>
        <div>Signature du client</div>
      </div>

      <script>
        window.onload = function() {
          window.print();
        };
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

  const filtered = quotes
    .map((quote, index) => ({ quote, index }))
    .filter(item =>
      String(item.quote.client || "")
        .toLowerCase()
        .includes(search)
    );

  if (filtered.length === 0) {
    quotesContainer.innerHTML = "<p>Aucun devis trouvé.</p>";
    updateStats();
    return;
  }

  filtered.forEach(({ quote, index }) => {
    const card = document.createElement("div");
    card.className = "quote-card";

    const title = document.createElement("h3");
    title.textContent = quote.client;

    const total = document.createElement("p");
    total.textContent = "Total : " + money(
      quote.total ?? quote.amount
    );

    const description = document.createElement("div");
    description.className = "quote-description";

    const items = quote.items || [{
      description: quote.description || "Ancienne prestation",
      quantity: 1,
      unitPrice: Number(quote.amount || 0)
    }];

    description.textContent = items.map(item =>
      `${item.description} — ${item.quantity} × ${money(item.unitPrice)}`
    ).join("\n");

   
const number = document.createElement("p");
number.textContent = "Numéro : " + (quote.number || "Ancien devis");

const date = document.createElement("p");
date.textContent = "Date : " + quote.date;

const validity = document.createElement("p");
validity.textContent = "Valable jusqu'au : " +
  (quote.validUntil || "Non précisée");

const discountInfo = document.createElement("p");
discountInfo.textContent = "Remise : " +
  (quote.discount || 0) + " %";


    const status = document.createElement("select");

    ["En attente", "Accepté", "Refusé"].forEach(value => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      option.selected = (quote.status || "En attente") === value;
      status.appendChild(option);
    });

    status.addEventListener("change", () => {
      quotes[index].status = status.value;
      saveQuotes();
      displayQuotes();
    });

    const pdfButton = document.createElement("button");
    pdfButton.textContent = "📄 PDF";
    pdfButton.addEventListener("click", () => generatePDF(quote));

    const reminderButton = document.createElement("button");
    reminderButton.textContent = "📩 Copier rappel";

    reminderButton.addEventListener("click", async () => {
      const message =
        `Bonjour ${quote.client}, je reviens vers vous concernant votre devis de ${money(quote.total ?? quote.amount)}. Bonne journée !`;

      try {
        await navigator.clipboard.writeText(message);
        alert("Message copié !");
      } catch {
        alert(message);
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.textContent = "🗑️ Supprimer";

    deleteButton.addEventListener("click", () => {
      if (confirm("Supprimer ce devis ?")) {
        quotes.splice(index, 1);
        saveQuotes();
        displayQuotes();
      }
    });

  card.append(
  title,
  number,
  total,
  description,
  discountInfo,
  date,
  validity,
  status,
  pdfButton,
  reminderButton,
  deleteButton
);

    quotesContainer.appendChild(card);
  });

  updateStats();
}

// =====================================
// CRÉATION D'UN DEVIS
// =====================================


form.addEventListener("submit", event => {
  event.preventDefault();

  const client = document.getElementById("client").value.trim();
  const date = document.getElementById("date").value;
  const validUntil = document.getElementById("validUntil").value;
  const discount = Number(
    document.getElementById("discount").value || 0
  );

  const items = getItems();

  if (!client || !date || !validUntil || items.length === 0) {
    alert("Remplis toutes les informations du devis.");
    return;
  }

  if (validUntil < date) {
    alert("La date de validité doit être après la date du devis.");
    return;
  }

  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    alert("La remise doit être comprise entre 0 et 100 %.");
    return;
  }

  const invalidItem = items.some(item =>
    !item.description ||
    !Number.isFinite(item.quantity) ||
    !Number.isFinite(item.unitPrice) ||
    item.quantity <= 0 ||
    item.unitPrice < 0
  );

  if (invalidItem) {
    alert("Vérifie les descriptions, quantités et prix.");
    return;
  }

  const subtotal = calculateTotal(items);
  const discountAmount = subtotal * discount / 100;
  const total = subtotal - discountAmount;

  const nextNumber = quotes.reduce((max, quote) => {
    const match = String(quote.number || "").match(/^DF-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0) + 1;

  const quote = {
    id: "DF-" + Date.now(),
    number: "DF-" + String(nextNumber).padStart(4, "0"),
    client,
    date,
    validUntil,
    items,
    subtotal,
    discount,
    discountAmount,
    total,
    status: "En attente"
  };

  quotes.push(quote);
  saveQuotes();

  form.reset();
  document.getElementById("discount").value = "0";

  itemsContainer.innerHTML = "";
  addItem();

  updateQuoteTotal();
  displayQuotes();

  alert("Devis " + quote.number + " créé avec succès !");
});



// =====================================
// RECHERCHE
// =====================================

if (searchQuote) {
  searchQuote.addEventListener("input", displayQuotes);
}

// =====================================
// CLIENTS
// =====================================

function displayClients() {
  const container = document.getElementById("clients");

  if (!container) return;

  container.innerHTML = "";

  if (clients.length === 0) {
    container.innerHTML = "<p>Aucun client pour le moment.</p>";
    return;
  }

  clients.forEach((client, index) => {
    const card = document.createElement("div");
    card.className = "client-card";

    const name = document.createElement("p");
    name.textContent = client;

    const button = document.createElement("button");
    button.textContent = "🗑️ Supprimer";

    button.addEventListener("click", () => {
      clients.splice(index, 1);
      saveClients();
      displayClients();
    });

    card.append(name, button);
    container.appendChild(card);
  });
}

const clientForm = document.getElementById("clientForm");

if (clientForm) {
  clientForm.addEventListener("submit", event => {
    event.preventDefault();

    const input = document.getElementById("newClient");
    const name = input.value.trim();

    if (!name) return;

    clients.push(name);
    saveClients();
    clientForm.reset();
    displayClients();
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

  const company = loadData("devisflow_company", {});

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
      message.textContent = "Paramètres enregistrés avec succès !";
    }
  });
}

// =====================================
// INITIALISATION
// =====================================

displayQuotes();
displayClients();
updateStats();
updateQuoteTotal();
