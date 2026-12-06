(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const read = (key, fallback) => {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  let quotes = read("devisflow_quotes", []);
  let clients = read("devisflow_clients", []);
  let templates = read("devisflow_templates", []);
  let company = read("devisflow_company", {});
  let editingClientId = null;

  const money = n => Number(n || 0).toLocaleString("fr-FR", {style:"currency",currency:"EUR"});
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const uid = prefix => prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2,7);
  const isoToday = () => new Date().toISOString().slice(0,10);
  const plusDays = (date, days) => { const d = new Date(date + "T12:00:00"); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); };
  const dateFr = value => value ? new Date(value+"T12:00:00").toLocaleDateString("fr-FR") : "—";
  const saveQuotes = () => write("devisflow_quotes", quotes);
  const saveClients = () => write("devisflow_clients", clients);
  const saveTemplates = () => write("devisflow_templates", templates);

  function normalizeClient(raw) {
    if (typeof raw === "string") return {id:uid("client"),name:raw,email:"",phone:"",address:""};
    return {id:raw.id || uid("client"),name:raw.name || raw.nom || "Client",email:raw.email || "",phone:raw.phone || "",address:raw.address || ""};
  }
  clients = clients.map(normalizeClient);
  saveClients();

  function normalizeQuote(q) {
    const items = Array.isArray(q.items) ? q.items : [{description:q.description || "Prestation",quantity:1,unitPrice:Number(q.amount || 0)}];
    const subtotal = Number(q.subtotal ?? items.reduce((s,i)=>s+Number(i.quantity||0)*Number(i.unitPrice||0),0));
    const discount = Number(q.discount || 0);
    return {...q, id:q.id || uid("quote"), number:q.number || "", items, subtotal, discount, discountAmount:Number(q.discountAmount ?? subtotal*discount/100), total:Number(q.total ?? subtotal-subtotal*discount/100), status:q.status || "En attente"};
  }
  quotes = quotes.map(normalizeQuote);
  saveQuotes();

  function nextNumber(exceptId=null) {
    const max = quotes.filter(q=>q.id!==exceptId).reduce((m,q)=>{
      const match = String(q.number||"").match(/^DF-(\d+)$/);
      return match ? Math.max(m,Number(match[1])) : m;
    },0);
    return "DF-" + String(max+1).padStart(4,"0");
  }

  // Navigation highlight
  document.querySelectorAll(".nav-link").forEach(link => link.addEventListener("click",()=>{
    document.querySelectorAll(".nav-link").forEach(a=>a.classList.remove("active"));
    link.classList.add("active");
  }));

  // Quote editor
  const itemsContainer = $("itemsContainer");
  function addLine(item={description:"",quantity:1,unitPrice:""}) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = `<div class="item-description"><input class="line-description" aria-label="Description" placeholder="Ex. Création de logo" required></div>
      <div><input class="line-quantity" aria-label="Quantité" type="number" min="0.01" step="0.01" value="1" required></div>
      <div><input class="line-price" aria-label="Prix unitaire" type="number" min="0" step="0.01" placeholder="0,00" required></div>
      <button class="remove-line" type="button" title="Supprimer la ligne" aria-label="Supprimer la ligne">×</button>`;
    row.querySelector(".line-description").value = item.description || "";
    row.querySelector(".line-quantity").value = item.quantity ?? 1;
    row.querySelector(".line-price").value = item.unitPrice ?? "";
    row.querySelectorAll("input").forEach(input=>input.addEventListener("input",updateTotals));
    row.querySelector(".remove-line").addEventListener("click",()=>{
      if(itemsContainer.children.length===1){alert("Garde au moins une prestation.");return;}
      row.remove(); updateTotals();
    });
    itemsContainer.appendChild(row); updateTotals();
  }
  function getItems() {
    return [...itemsContainer.querySelectorAll(".item-row")].map(row=>({
      description:row.querySelector(".line-description").value.trim(),
      quantity:Number(row.querySelector(".line-quantity").value),
      unitPrice:Number(row.querySelector(".line-price").value)
    }));
  }
  function calc() {
    const items=getItems(), subtotal=items.reduce((s,i)=>s+i.quantity*i.unitPrice,0);
    const discount=Math.min(100,Math.max(0,Number($("discount").value)||0));
    return {items,subtotal,discount,discountAmount:subtotal*discount/100,total:subtotal*(1-discount/100)};
  }
  function updateTotals() {
    const c=calc();
    $("subtotal").textContent=money(c.subtotal);
    $("discountAmount").textContent="− "+money(c.discountAmount);
    $("grandTotal").textContent=money(c.total);
  }
  $("addItem").addEventListener("click",()=>addLine());
  $("discount").addEventListener("input",updateTotals);
  addLine();
  $("quoteDate").value=isoToday();
  $("validUntil").value=plusDays(isoToday(),30);
  $("quoteDate").addEventListener("change",()=>{ if(!$("editingId").value) $("validUntil").value=plusDays($("quoteDate").value,30); });

  function resetQuoteForm() {
    $("quoteForm").reset(); $("editingId").value=""; $("formTitle").textContent="Créer un devis";
    $("saveQuote").textContent="Enregistrer le devis"; $("cancelEdit").classList.add("hidden");
    $("quoteDate").value=isoToday(); $("validUntil").value=plusDays(isoToday(),30); $("discount").value=0;
    itemsContainer.innerHTML=""; addLine(); updateTotals();
  }
  function editQuote(id) {
    const q=quotes.find(x=>x.id===id); if(!q)return;
    $("editingId").value=q.id; $("formTitle").textContent="Modifier "+q.number;
    $("saveQuote").textContent="Enregistrer les modifications"; $("cancelEdit").classList.remove("hidden");
    $("clientSelect").value=q.clientId || clients.find(c=>c.name===q.client)?.id || "";
    $("quoteDate").value=q.date || isoToday(); $("validUntil").value=q.validUntil || plusDays(isoToday(),30); $("discount").value=q.discount||0;
    itemsContainer.innerHTML=""; q.items.forEach(addLine); updateTotals();
    location.hash="#create";
  }
  $("cancelEdit").addEventListener("click",resetQuoteForm);

  $("quoteForm").addEventListener("submit",e=>{
    e.preventDefault();
    const client=clients.find(c=>c.id===$("clientSelect").value);
    if(!client){alert("Choisis un client. Tu peux l'ajouter dans la rubrique Clients.");return;}
    const date=$("quoteDate").value, validUntil=$("validUntil").value, c=calc();
    if(!date||!validUntil||validUntil<date){alert("Vérifie les dates du devis.");return;}
    if(!c.items.length||c.items.some(i=>!i.description||!Number.isFinite(i.quantity)||i.quantity<=0||!Number.isFinite(i.unitPrice)||i.unitPrice<0)){alert("Vérifie chaque prestation, quantité et prix.");return;}
    const editingId=$("editingId").value;
    const old=quotes.find(q=>q.id===editingId);
    const quote={id:editingId||uid("quote"),number:old?.number||nextNumber(),clientId:client.id,client:client.name,clientEmail:client.email,clientPhone:client.phone,clientAddress:client.address,date,validUntil,...c,status:old?.status||"En attente",createdAt:old?.createdAt||new Date().toISOString()};
    if(old) quotes=quotes.map(q=>q.id===editingId?quote:q); else quotes.unshift(quote);
    saveQuotes(); resetQuoteForm(); renderAll(); location.hash="#quotes";
  });

  function updateClientOptions() {
    const select=$("clientSelect"), current=select.value;
    select.innerHTML='<option value="">Choisir un client</option>'+clients.map(c=>`<option value="${safe(c.id)}">${safe(c.name)}</option>`).join("");
    if(clients.some(c=>c.id===current))select.value=current;
  }

  // PDF
  function generatePDF(q) {
    const printWindow=window.open("","_blank");
    if(!printWindow){alert("Autorise les fenêtres pop-up pour créer le PDF.");return;}
    const rows=q.items.map(i=>`<tr><td>${safe(i.description)}</td><td>${safe(i.quantity)}</td><td>${money(i.unitPrice)}</td><td>${money(i.quantity*i.unitPrice)}</td></tr>`).join("");
    const c=company;
    printWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${safe(q.number)}</title><style>
      body{font:14px Arial,sans-serif;color:#202b3b;padding:35px;max-width:900px;margin:auto}.head{display:flex;justify-content:space-between;border-bottom:3px solid #2563eb;padding-bottom:20px;gap:25px}h1{color:#2563eb;margin:0 0 8px}h2{font-size:17px;margin-top:32px}table{width:100%;border-collapse:collapse;margin-top:15px}th,td{text-align:left;padding:12px;border-bottom:1px solid #dbe3ee}th{background:#eff6ff;color:#1d4ed8}.totals{margin:25px 0 0 auto;width:270px}.totals div{display:flex;justify-content:space-between;padding:6px}.grand{border-top:2px solid #2563eb;font-size:20px;font-weight:bold;color:#1d4ed8;margin-top:8px;padding-top:12px!important}.fine{margin-top:55px;color:#64748b;font-size:11px}.sign{display:flex;justify-content:space-between;margin-top:60px}.sign div{width:42%;border-top:1px solid #999;padding-top:9px}@media print{body{padding:10px}}</style></head><body>
      <div class="head"><div><h1>DEVIS</h1><strong>${safe(q.number)}</strong></div><div><strong>${safe(c.name||"Votre entreprise")}</strong><br>${safe(c.address||"")}<br>${safe(c.email||"")}<br>${safe(c.phone||"")}</div></div>
      <h2>Destinataire</h2><p><strong>${safe(q.client)}</strong><br>${safe(q.clientAddress||"")}<br>${safe(q.clientEmail||"")}<br>${safe(q.clientPhone||"")}</p>
      <p>Date : ${dateFr(q.date)} &nbsp; | &nbsp; Valable jusqu'au : ${dateFr(q.validUntil)}</p><p>Statut : ${safe(q.status)}</p>
      <h2>Détail des prestations</h2><table><thead><tr><th>Description</th><th>Quantité</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="totals"><div><span>Sous-total</span><strong>${money(q.subtotal)}</strong></div><div><span>Remise (${q.discount} %)</span><strong>− ${money(q.discountAmount)}</strong></div><div class="grand"><span>Total</span><strong>${money(q.total)}</strong></div></div>
      <p class="fine">Document de démonstration. Les conditions de vente, taxes et mentions légales doivent être vérifiées avant toute utilisation réelle.</p><div class="sign"><div>Signature de l'entreprise</div><div>Signature du client</div></div>
      <script>window.onload=()=>window.print();<\/script></body></html>`);
    printWindow.document.close();
  }

  // Quotes list and dashboard
  function renderQuotes() {
    const search=$("quoteSearch").value.toLowerCase().trim(), filter=$("statusFilter").value;
    const filtered=quotes.filter(q=>(q.number+" "+q.client).toLowerCase().includes(search)&&(!filter||q.status===filter));
    $("quotesTable").innerHTML=filtered.length?filtered.map(q=>`<tr>
      <td class="quote-number">${safe(q.number)}</td><td>${safe(q.client)}</td><td>${dateFr(q.date)}</td><td><strong>${money(q.total)}</strong></td>
      <td><select class="status-select" data-status="${safe(q.id)}"><option ${q.status==="En attente"?"selected":""}>En attente</option><option ${q.status==="Accepté"?"selected":""}>Accepté</option><option ${q.status==="Refusé"?"selected":""}>Refusé</option></select></td>
      <td><div class="table-actions"><button class="icon-btn" data-action="pdf" data-id="${safe(q.id)}" title="PDF">PDF</button><button class="icon-btn" data-action="edit" data-id="${safe(q.id)}" title="Modifier">✎</button><button class="icon-btn" data-action="duplicate" data-id="${safe(q.id)}" title="Dupliquer">⧉</button><button class="icon-btn danger" data-action="delete" data-id="${safe(q.id)}" title="Supprimer">×</button></div></td>
    </tr>`).join(""):'<tr><td colspan="6" class="empty">Aucun devis trouvé.</td></tr>';
    $("quotesTable").querySelectorAll("[data-status]").forEach(el=>el.addEventListener("change",()=>{const q=quotes.find(q=>q.id===el.dataset.status);if(q){q.status=el.value;saveQuotes();renderAll();}}));
    $("quotesTable").querySelectorAll("[data-action]").forEach(btn=>btn.addEventListener("click",()=>{
      const q=quotes.find(q=>q.id===btn.dataset.id);if(!q)return;
      if(btn.dataset.action==="pdf")generatePDF(q);
      if(btn.dataset.action==="edit")editQuote(q.id);
      if(btn.dataset.action==="duplicate"){const copy={...q,id:uid("quote"),number:nextNumber(),status:"En attente",createdAt:new Date().toISOString(),items:q.items.map(i=>({...i}))};quotes.unshift(copy);saveQuotes();renderAll();}
      if(btn.dataset.action==="delete"&&confirm("Supprimer le devis "+q.number+" ?")){quotes=quotes.filter(x=>x.id!==q.id);saveQuotes();renderAll();}
    }));
  }
  $("quoteSearch").addEventListener("input",renderQuotes);
  $("statusFilter").addEventListener("change",renderQuotes);

  function renderDashboard() {
    $("statQuotes").textContent=quotes.length;
    $("statAmount").textContent=money(quotes.reduce((s,q)=>s+q.total,0));
    $("statAccepted").textContent=quotes.filter(q=>q.status==="Accepté").length;
    $("statClients").textContent=clients.length;
    const counts={"En attente":quotes.filter(q=>q.status==="En attente").length,"Accepté":quotes.filter(q=>q.status==="Accepté").length,"Refusé":quotes.filter(q=>q.status==="Refusé").length};
    const colors={"En attente":"#f4ad5d","Accepté":"#35c995","Refusé":"#f47782"};
    const total=quotes.length||1;
    $("statusChart").innerHTML=Object.entries(counts).map(([k,v])=>`<span title="${k}: ${v}" style="width:${v/total*100}%;background:${colors[k]}"></span>`).join("");
    $("statusLegend").innerHTML=Object.entries(counts).map(([k,v])=>`<span><i class="legend-dot" style="background:${colors[k]}"></i>${k} · ${v}</span>`).join("");
    $("recentQuotes").innerHTML=quotes.slice(0,5).map(q=>`<div class="recent-item"><div><strong>${safe(q.client)}</strong><small>${safe(q.number)} · ${dateFr(q.date)}</small></div><span class="recent-amount">${money(q.total)}</span></div>`).join("")||'<p class="empty">Aucun devis pour le moment.</p>';
  }

  // Clients
  function renderClients() {
    updateClientOptions();
    $("clientsList").innerHTML=clients.length?clients.map(c=>{
      const history=quotes.filter(q=>q.clientId===c.id||q.client===c.name);
      return `<article class="client-card"><h3>${safe(c.name)}</h3><p>${safe(c.email||"E-mail non renseigné")}</p><p>${safe(c.phone||"Téléphone non renseigné")}</p><p>${safe(c.address||"Adresse non renseignée")}</p><p><strong>${history.length}</strong> devis · <strong>${money(history.reduce((s,q)=>s+q.total,0))}</strong></p><div class="client-actions"><button class="icon-btn" data-client-edit="${safe(c.id)}">Modifier</button><button class="icon-btn danger" data-client-delete="${safe(c.id)}">Supprimer</button></div></article>`;
    }).join(""):'<p class="empty">Aucun client. Ajoute ton premier client avec le formulaire.</p>';
    $("clientsList").querySelectorAll("[data-client-edit]").forEach(b=>b.addEventListener("click",()=>editClient(b.dataset.clientEdit)));
    $("clientsList").querySelectorAll("[data-client-delete]").forEach(b=>b.addEventListener("click",()=>{if(confirm("Supprimer ce client ?")){clients=clients.filter(c=>c.id!==b.dataset.clientDelete);saveClients();renderAll();}}));
  }
  function editClient(id) {
    const c=clients.find(x=>x.id===id);if(!c)return;
    editingClientId=id;$("clientId").value=id;$("clientName").value=c.name;$("clientEmail").value=c.email;$("clientPhone").value=c.phone;$("clientAddress").value=c.address;$("clientFormTitle").textContent="Modifier le client";
    location.hash="#clients";
  }
  $("clientForm").addEventListener("submit",e=>{
    e.preventDefault();
    const id=$("clientId").value||uid("client");
    const client={id,name:$("clientName").value.trim(),email:$("clientEmail").value.trim(),phone:$("clientPhone").value.trim(),address:$("clientAddress").value.trim()};
    if(!client.name)return;
    const exists=clients.some(c=>c.id===id);
    clients=exists?clients.map(c=>c.id===id?client:c):[client,...clients];
    // Keep the displayed client name in existing quotes if it was renamed.
    quotes=quotes.map(q=>q.clientId===id?{...q,client:client.name,clientEmail:client.email,clientPhone:client.phone,clientAddress:client.address}:q);
    saveClients();saveQuotes();$("clientForm").reset();$("clientId").value="";$("clientFormTitle").textContent="Ajouter un client";editingClientId=null;renderAll();
  });

  // Reusable service templates
  function renderTemplates() {
    $("templatesList").innerHTML=templates.length?templates.map(t=>`<article class="template-card"><div><h3>${safe(t.name)}</h3><p>${money(t.price)} · prix unitaire</p></div><button class="button secondary" data-use-template="${safe(t.id)}">Ajouter au devis</button><button class="icon-btn danger" data-delete-template="${safe(t.id)}">Supprimer</button></article>`).join(""):'<p class="empty">Aucun modèle enregistré.</p>';
    $("templatesList").querySelectorAll("[data-use-template]").forEach(b=>b.addEventListener("click",()=>{const t=templates.find(x=>x.id===b.dataset.useTemplate);if(t){addLine({description:t.name,quantity:1,unitPrice:t.price});location.hash="#create";}}));
    $("templatesList").querySelectorAll("[data-delete-template]").forEach(b=>b.addEventListener("click",()=>{templates=templates.filter(t=>t.id!==b.dataset.deleteTemplate);saveTemplates();renderTemplates();}));
  }
  $("templateForm").addEventListener("submit",e=>{
    e.preventDefault();templates.unshift({id:uid("template"),name:$("templateName").value.trim(),price:Number($("templatePrice").value)});
    saveTemplates();$("templateForm").reset();renderTemplates();
  });

  // Company settings
  $("companyName").value=company.name||"";$("companyEmail").value=company.email||"";$("companyPhone").value=company.phone||"";$("companyAddress").value=company.address||"";
  $("settingsForm").addEventListener("submit",e=>{
    e.preventDefault();company={name:$("companyName").value.trim(),email:$("companyEmail").value.trim(),phone:$("companyPhone").value.trim(),address:$("companyAddress").value.trim()};
    write("devisflow_company",company);$("settingsMessage").textContent="Paramètres enregistrés.";setTimeout(()=>$("settingsMessage").textContent="",3000);
  });

  function renderAll(){renderDashboard();renderQuotes();renderClients();renderTemplates();}
  renderAll();
})();