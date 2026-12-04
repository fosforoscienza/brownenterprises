/* Brown Enterprises · «Preventivi»: il ponte verso la cartella Drive.
 *
 * Gira come app web di Google Apps Script con l'account che possiede la
 * cartella dei preventivi (oggi «03 - PREVENTIVI» in «Next»), cosi' i PDF
 * finiscono nel suo Drive senza dare a nessun altro le chiavi di Google.
 * Lo chiama solo api/preventivo-drive (Vercel), che controlla prima il
 * login di Mario e poi presenta il segreto condiviso.
 *
 * Installazione (una volta sola):
 *   1. script.google.com > Nuovo progetto, incolla questo file.
 *   2. Impostazioni progetto > Proprieta' dello script:
 *        CARTELLA_ID  l'id della cartella (l'ultima parte del link Drive)
 *        SEGRETO      una stringa lunga a caso, la stessa di BE_DRIVE_SECRET
 *   3. Esegui > «prova» una volta e autorizza l'accesso a Drive.
 *   4. Esegui il deployment > Nuovo deployment > App web:
 *        Esegui come: io   ·   Chi ha accesso: chiunque
 *      e copia l'URL che finisce con /exec in BE_DRIVE_SCRIPT_URL su Vercel.
 *
 * Richieste (POST, corpo JSON):
 *   { segreto, azione: "cartelle" }
 *       -> { cartelle: [{ id, nome }] }  la cartella e le sue sottocartelle
 *   { segreto, azione: "carica", nome, pdf (base64), cartella?, sostituisci? }
 *       -> { id, url, nome }  sostituisci = id del PDF mandato prima: se e'
 *          nella stessa cartella va nel cestino (si recupera per 30 giorni). */

function doPost(e){
  var req;
  try { req = JSON.parse(e.postData.contents); }
  catch(err){ return risposta({ error: "Richiesta non valida" }); }

  var props = PropertiesService.getScriptProperties();
  var segreto = props.getProperty("SEGRETO");
  if(!segreto || req.segreto !== segreto) return risposta({ error: "Non autorizzato" });
  var radice = DriveApp.getFolderById(props.getProperty("CARTELLA_ID"));

  if(req.azione === "cartelle"){
    var cartelle = [];
    var it = radice.getFolders();
    while(it.hasNext()){
      var f = it.next();
      cartelle.push({ id: f.getId(), nome: f.getName() });
    }
    cartelle.sort(function(a, b){ return a.nome.localeCompare(b.nome, "it"); });
    return risposta({ cartelle: [{ id: radice.getId(), nome: radice.getName() }].concat(cartelle) });
  }

  if(req.azione === "carica"){
    var dest = cartellaPermessa(radice, req.cartella);
    if(!dest) return risposta({ error: "Cartella non consentita" });
    var nome = String(req.nome || "Preventivo").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 150) || "Preventivo";
    if(!/\.pdf$/i.test(nome)) nome += ".pdf";
    var bytes = Utilities.base64Decode(String(req.pdf || ""));
    if(bytes.length < 100) return risposta({ error: "PDF vuoto" });

    if(req.sostituisci){
      try {
        var vecchio = DriveApp.getFileById(String(req.sostituisci));
        if(dentro(vecchio.getParents(), dest.getId())) vecchio.setTrashed(true);
      } catch(err){ /* gia' cancellato o spostato: si crea solo il nuovo */ }
    }
    var file = dest.createFile(Utilities.newBlob(bytes, "application/pdf", nome));
    return risposta({ id: file.getId(), url: file.getUrl(), nome: file.getName() });
  }

  return risposta({ error: "Azione sconosciuta" });
}

/* Solo la cartella dei preventivi o una sua sottocartella diretta */
function cartellaPermessa(radice, id){
  if(!id || id === radice.getId()) return radice;
  try {
    var f = DriveApp.getFolderById(String(id));
    return dentro(f.getParents(), radice.getId()) ? f : null;
  } catch(err){ return null; }
}

function dentro(genitori, id){
  while(genitori.hasNext()) if(genitori.next().getId() === id) return true;
  return false;
}

function risposta(obj){
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* Da lanciare a mano dall'editor: chiede l'autorizzazione e mostra la cartella */
function prova(){
  var id = PropertiesService.getScriptProperties().getProperty("CARTELLA_ID");
  Logger.log(DriveApp.getFolderById(id).getName());
}
