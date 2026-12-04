/* Test dell'invio dei preventivi a Drive (api/preventivo-drive), con la
   rete simulata: node --test tests/*.test.js */
"use strict";

var test = require("node:test");
var assert = require("node:assert/strict");
var drive = require("../api/preventivo-drive");

var realFetch = global.fetch;
var ENV = { BE_DRIVE_SCRIPT_URL: "https://script.google.com/macros/s/x/exec", BE_DRIVE_SECRET: "segreto" };
test.beforeEach(function(){ Object.assign(process.env, ENV); });
test.afterEach(function(){
  global.fetch = realFetch;
  Object.keys(ENV).forEach(function(k){ delete process.env[k]; });
});

function fakeRes(){
  var r = { code: null, headers: {}, body: null };
  r.setHeader = function(k, v){ r.headers[k.toLowerCase()] = v; };
  r.status = function(c){ r.code = c; return r; };
  r.json = function(b){ r.body = b; return r; };
  return r;
}
function response(status, body){
  return { ok: status >= 200 && status < 300, status: status, json: async function(){ return body; } };
}
function req(body, auth){
  return { method: "POST", headers: { authorization: auth === undefined ? "Bearer tok" : auth }, body: body };
}

var PDF = Buffer.from("%PDF-1.4\n" + "x".repeat(200)).toString("base64");

function network(over){
  var calls = [];
  global.fetch = async function(url, opts){
    var body = opts && opts.body ? JSON.parse(opts.body) : null;
    calls.push({ url: url, body: body, headers: (opts && opts.headers) || {} });
    for(var k in over || {}) if(new RegExp(k).test(url)) return over[k](body);
    if(/auth\/v1\/user$/.test(url)) return response(200, { id: "u1", email: "luca@brown.internal" });
    if(/script\.google\.com/.test(url)){
      if(body.azione === "cartelle") return response(200, { cartelle: [{ id: "r", nome: "03 - PREVENTIVI" }, { id: "s", nome: "3.6_SCUOLE" }] });
      return response(200, { id: "f1", url: "https://drive.google.com/file/d/f1/view", nome: body.nome + ".pdf" });
    }
    return response(404, {});
  };
  return calls;
}

test("preventivo-drive: senza login del team -> 401 e lo script non parte", async function(){
  var calls = network({ "auth/v1/user$": function(){ return response(200, { id: "u9", email: "ospite@example.it" }); } });
  for(var auth of ["", "tok", "Bearer tok"]){
    var res = fakeRes();
    await drive(req({ azione: "cartelle" }, auth), res);
    assert.equal(res.code, 401);
  }
  calls = network({ "auth/v1/user$": function(){ return response(401, {}); } });
  var res2 = fakeRes();
  await drive(req({ azione: "cartelle" }), res2);
  assert.equal(res2.code, 401);
  assert.ok(calls.every(function(c){ return !/script\.google/.test(c.url); }));
});

test("preventivo-drive: solo POST", async function(){
  var res = fakeRes();
  await drive({ method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
});

test("preventivo-drive: senza configurazione -> 503", async function(){
  network();
  delete process.env.BE_DRIVE_SCRIPT_URL;
  var res = fakeRes();
  await drive(req({ azione: "cartelle" }), res);
  assert.equal(res.code, 503);
});

test("preventivo-drive: elenco delle cartelle con il segreto", async function(){
  var calls = network();
  var res = fakeRes();
  await drive(req({ azione: "cartelle" }), res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.cartelle.map(function(c){ return c.nome; }), ["03 - PREVENTIVI", "3.6_SCUOLE"]);
  var script = calls.filter(function(c){ return /script\.google/.test(c.url); })[0];
  assert.deepEqual(script.body, { azione: "cartelle", segreto: "segreto" });
});

test("preventivo-drive: carica il PDF e passa solo i campi attesi", async function(){
  var calls = network();
  var res = fakeRes();
  await drive(req(JSON.stringify({ azione: "carica", nome: "Preventivo DIMA | 03.12.2026", pdf: PDF, cartella: "s", sostituisci: "f0", extra: "no" })), res);
  assert.equal(res.code, 200);
  assert.equal(res.body.id, "f1");
  var script = calls.filter(function(c){ return /script\.google/.test(c.url); })[0];
  assert.deepEqual(Object.keys(script.body).sort(), ["azione", "cartella", "nome", "pdf", "segreto", "sostituisci"]);
});

test("preventivo-drive: rifiuta cio' che non e' un PDF", async function(){
  network();
  var casi = [
    { azione: "carica", pdf: Buffer.from("<html>").toString("base64") },
    { azione: "carica", pdf: "JVBERi$$$" },
    { azione: "carica" },
    { azione: "cancella" },
    null
  ];
  for(var b of casi){
    var res = fakeRes();
    await drive(req(b), res);
    assert.equal(res.code, 400, JSON.stringify(b));
  }
});

test("preventivo-drive: errore dello script -> 502 col messaggio", async function(){
  network({ "script\\.google": function(){ return response(200, { error: "Cartella non consentita" }); } });
  var res = fakeRes();
  await drive(req({ azione: "carica", pdf: PDF, cartella: "zzz" }), res);
  assert.equal(res.code, 502);
  assert.equal(res.body.error, "Cartella non consentita");
});
