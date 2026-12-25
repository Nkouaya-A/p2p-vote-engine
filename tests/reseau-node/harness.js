// Banc d'essai réseau hors navigateur : faux PeerJS en mémoire + faux Stockage, vrais modules de js/.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { EventEmitter } = require("events");

const RACINE = process.argv[2] || path.join(__dirname, "..", "..");
const lire = (f) => fs.readFileSync(path.join(RACINE, "js", f), "utf8");

// ---------- faux PeerJS ----------
const annuaire = new Map();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let compteur = 0;

class FauxConn extends EventEmitter {
  constructor(peerLocal, idDistant) {
    super();
    this.peerLocal = peerLocal;
    this.peer = idDistant;
    this.open = false;
    this.autre = null;
  }
  send(d) {
    if (!this.open || !this.autre) return;
    const copie = structuredClone(d);
    setTimeout(() => this.autre.open && this.autre.emit("data", copie), 1);
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.emit("close");
    const a = this.autre;
    if (a && a.open) setTimeout(() => { a.open = false; a.emit("close"); }, 1);
  }
}

class FauxPeer extends EventEmitter {
  constructor(id) {
    super();
    this.id = id || `anon-${++compteur}-${Math.random().toString(36).slice(2, 8)}`;
    this.disconnected = false;
    this.conns = new Set();
    setTimeout(() => {
      if (annuaire.has(this.id)) return this.emit("error", Object.assign(new Error("ID taken"), { type: "unavailable-id" }));
      annuaire.set(this.id, this);
      this.emit("open", this.id);
    }, 1);
  }
  connect(idDistant) {
    const c = new FauxConn(this, idDistant);
    this.conns.add(c);
    setTimeout(() => {
      const distant = annuaire.get(idDistant);
      if (!distant) {
        if (this.listenerCount("error")) this.emit("error", Object.assign(new Error(`Could not connect to peer ${idDistant}`), { type: "peer-unavailable" }));
        return;
      }
      const d = new FauxConn(distant, this.id);
      distant.conns.add(d);
      c.autre = d;
      d.autre = c;
      distant.emit("connection", d);
      setTimeout(() => { c.open = true; d.open = true; c.emit("open"); d.emit("open"); }, 1);
    }, 1);
    return c;
  }
  reconnect() {}
  destroy() {
    annuaire.delete(this.id);
    this.conns.forEach((c) => c.close());
    this.emit("close");
  }
}

// ---------- faux Stockage (même interface que js/stockage.js) ----------
const SOURCE_STOCKAGE = `
class Stockage {
  static #cles = { elections: "id", fiches: "idElection", bulletins: "empreinte", envois: "empreinte", cartes: "idElection", recus: "idElection", cles: "idElection", annulations: "carte" };
  static #tables = {};
  static #t(n) { return (Stockage.#tables[n] ??= new Map()); }
  static async ecrire(t, o) { Stockage.#t(t).set(o[Stockage.#cles[t]], structuredClone(o)); }
  static async ajouterSiNouveau(t, o) { const k = o[Stockage.#cles[t]]; if (Stockage.#t(t).has(k)) return false; Stockage.#t(t).set(k, structuredClone(o)); return true; }
  static async lire(t, k) { const v = Stockage.#t(t).get(k); return v && structuredClone(v); }
  static async lireTout(t) { return [...Stockage.#t(t).values()].map((v) => structuredClone(v)); }
  static async lireParIndex(t, i, v) { return [...Stockage.#t(t).values()].filter((o) => o[i] === v).map((o) => structuredClone(o)); }
  static async compter(t, i, v) { return [...Stockage.#t(t).values()].filter((o) => !i || o[i] === v).length; }
  static async supprimer(t, k) { Stockage.#t(t).delete(k); }
  static async remplacer(t, ks, o) { ks.forEach((k) => Stockage.#t(t).delete(k)); Stockage.#t(t).set(o[Stockage.#cles[t]], structuredClone(o)); }
}`;

function fauxSessionStorage() {
  const valeurs = new Map();
  return { getItem: (k) => valeurs.get(k) ?? null, setItem: (k, v) => valeurs.set(k, String(v)) };
}

function creerAppareil(nom) {
  const bac = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, structuredClone,
    sessionStorage: fauxSessionStorage(),
    crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, URLSearchParams, Peer: FauxPeer,
  };
  const ctx = vm.createContext(bac);
  vm.runInContext(SOURCE_STOCKAGE, ctx);
  // comptage.js et resultats.js : pour vérifier le dépouillement automatique après la clôture (BF29).
  for (const f of ["securite.js", "empreinte.js", "cartes.js", "registre.js", "reseau.js", "comptage.js", "resultats.js"]) {
    vm.runInContext(lire(f), ctx, { filename: f });
  }
  const dehors = (code) => vm.runInContext(code, ctx);
  return { nom, ctx, dehors, Reseau: dehors("Reseau"), Registre: dehors("Registre"), Stockage: dehors("Stockage"), Securite: dehors("Securite"), Cartes: dehors("Cartes"), Empreinte: dehors("Empreinte"), Depouillement: dehors("Depouillement") };
}

// ---------- mini-banc ----------
let ok = 0, ko = 0;
function verifier(nom, condition, detail = "") {
  console.log(`${condition ? "✓" : "✗"} ${nom}${detail ? " — " + detail : ""}`);
  condition ? ok++ : ko++;
}
async function jusqua(nom, test, delai = 8000) {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    if (await test()) return true;
    await attendre(50);
  }
  return false;
}

module.exports = { creerAppareil, verifier, jusqua, attendre, bilan: () => ({ ok, ko }), annuaire };
