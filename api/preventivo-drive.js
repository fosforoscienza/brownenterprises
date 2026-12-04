/* Brown Enterprises · «Preventivi»: il PDF nella cartella Drive del team.
 *
 *   POST /api/preventivo-drive   Authorization: Bearer <access token Supabase>
 *     { azione: "cartelle" }
 *         -> { cartelle: [{ id, nome }] }
 *     { azione: "carica", nome, pdf (base64), cartella?, sostituisci? }
 *         -> { id, url, nome }
 *
 * Il browser (preventivi.html) fa il PDF e lo manda qui. Qui si controlla
 * che chi chiama sia entrato in Mario con un account del team
 * (@brown.internal) e si gira la richiesta all'app web di Google Apps
 * Script (apps-script/preventivi-drive.gs), che salva il file nel Drive di
 * chi possiede la cartella. Il segreto per parlare con lo script resta qui.
 *
 * Variabili d'ambiente su Vercel:
 *   BE_DRIVE_SCRIPT_URL   l'URL /exec dell'app web di Apps Script
 *   BE_DRIVE_SECRET       lo stesso SEGRETO impostato nello script
 *
 * Vercel accetta al massimo 4,5 MB di corpo: il browser tiene il PDF sotto
 * i 4 MB (in base64). */

"use strict";

var SUPABASE_URL = process.env.BE_SUPABASE_URL || "https://api.fosforo.info";
var SUPABASE_KEY = process.env.BE_SUPABASE_ANON_KEY || "sb_publishable_U5-k5ljKyv3Edwlyt3brS5_0DLCA7Kq";
var MAX_PDF = 4 * 1024 * 1024;

/* L'utente del token, se e' del team; altrimenti null */
async function teamUser(auth){
  if(!/^Bearer \S+$/.test(auth)) return null;
  try {
    var r = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { "apikey": SUPABASE_KEY, "Authorization": auth },
      signal: AbortSignal.timeout(8000)
    });
    if(!r.ok) return null;
    var u = await r.json();
    return u && /@brown\.internal$/i.test(String(u.email || "")) ? u : null;
  } catch(_){ return null; }
}

function corpo(req){
  var b = req.body;
  if(typeof b === "string"){ try { b = JSON.parse(b); } catch(_){ b = null; } }
  return b && typeof b === "object" ? b : null;
}

/* Cosa passa allo script: solo i campi attesi, ripuliti */
function richiesta(b){
  if(b.azione === "cartelle") return { azione: "cartelle" };
  if(b.azione !== "carica") return null;
  var pdf = String(b.pdf || "");
  if(!pdf || pdf.length > MAX_PDF || !/^[A-Za-z0-9+/]+=*$/.test(pdf)) return null;
  // un PDF in base64 comincia sempre con "%PDF" -> "JVBERi"
  if(pdf.slice(0, 6) !== "JVBERi") return null;
  var r = {
    azione: "carica",
    nome: String(b.nome || "Preventivo").slice(0, 150),
    pdf: pdf
  };
  if(b.cartella) r.cartella = String(b.cartella).slice(0, 100);
  if(b.sostituisci) r.sostituisci = String(b.sostituisci).slice(0, 100);
  return r;
}

module.exports = async function(req, res){
  res.setHeader("Cache-Control", "no-store");
  if(req.method !== "POST"){
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito" });
  }
  var url = process.env.BE_DRIVE_SCRIPT_URL, segreto = process.env.BE_DRIVE_SECRET;
  if(!(await teamUser(String(req.headers.authorization || "")))){
    return res.status(401).json({ error: "Non autorizzato" });
  }
  if(!url || !segreto){
    console.error("preventivo-drive: mancano BE_DRIVE_SCRIPT_URL o BE_DRIVE_SECRET");
    return res.status(503).json({ error: "Invio a Drive non ancora configurato" });
  }
  var b = corpo(req), dati = b && richiesta(b);
  if(!dati) return res.status(400).json({ error: "Richiesta non valida" });
  dati.segreto = segreto;

  var out;
  try {
    // lo script risponde con un redirect a googleusercontent: fetch lo segue
    var r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dati),
      redirect: "follow",
      signal: AbortSignal.timeout(50000)
    });
    if(!r.ok) throw new Error("HTTP " + r.status);
    out = await r.json();
  } catch(err){
    console.error("preventivo-drive: Apps Script", err && err.message);
    return res.status(502).json({ error: "Drive non raggiungibile" });
  }
  if(!out || out.error){
    console.error("preventivo-drive: Apps Script ha risposto", out && out.error);
    return res.status(502).json({ error: (out && out.error) || "Risposta vuota da Drive" });
  }
  if(dati.azione === "cartelle"){
    var cartelle = Array.isArray(out.cartelle) ? out.cartelle : [];
    return res.status(200).json({ cartelle: cartelle.map(function(c){ return { id: String(c.id), nome: String(c.nome) }; }) });
  }
  return res.status(200).json({ id: String(out.id || ""), url: String(out.url || ""), nome: String(out.nome || "") });
};

module.exports.richiesta = richiesta;
