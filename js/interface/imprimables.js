/**
 * E-vote · Documents à imprimer                                    Responsable : Hélène
 * Pages : imprimables/planche-cartes.html, carte-de-vote.html, carte-organisateur.html
 * Chaque page indique son document avec <body data-document="…">.
 *
 *   CarteImprimee              le recto (QR code + code) et le verso (mode d'emploi) d'une carte
 *   DocumentImprimable         base commune : bouton « Imprimer », impression automatique
 *   PlancheCartes              toutes les cartes, 8 par feuille A4, chaque recto suivi de son verso
 *   ModeleCarte                une seule carte, recto et verso, à taille réelle
 *   CarteOrganisateurImprimee  la carte organisateur au format A5 paysage
 */

class CarteImprimee {
  constructor(fiche, carte) {
    this.fiche = fiche;
    this.carte = carte;
  }

  recto() {
    const element = Gabarit.remplir(Gabarit.cloner("gabarit-recto"), {
      titre: this.fiche.titre, code: `Code : ${this.carte.code}`,
    });
    QRVisuel.placer(element.querySelector(".ev-qr"), this.carte.lien, "QR code de la carte " + this.carte.code);
    return element;
  }

  static verso() {
    const site = Navigateur.racineSite().replace(/^https?:\/\//, "").replace(/\/$/, "");
    return Gabarit.remplir(Gabarit.cloner("gabarit-verso"), { site: `Site officiel : ${site}` });
  }
}

class DocumentImprimable {
  constructor(dossier) {
    this.dossier = dossier;
  }

  static async demarrer(Classe) {
    document.getElementById("bouton-imprimer").addEventListener("click", () => window.print());
    const dossier = await DossierElection.charger();
    const doc = new Classe(dossier);
    if (!doc.peutAfficher()) {
      document.getElementById("feuilles").textContent = "Aucune élection trouvée sur cet appareil.";
      return;
    }
    doc.afficher();
    Impression.siDemande();
  }

  peutAfficher() {
    return Boolean(this.dossier);
  }
}

class PlancheCartes extends DocumentImprimable {
  static PAR_PLANCHE = 8;

  afficher() {
    const { fiche, cartes, nombrePlanches } = this.dossier;
    const feuilles = [];
    for (let p = 0; p < nombrePlanches; p++) {
      const lot = cartes.slice(p * PlancheCartes.PAR_PLANCHE, (p + 1) * PlancheCartes.PAR_PLANCHE);
      feuilles.push(this.feuilleRecto(fiche, lot, p + 1, nombrePlanches), this.feuilleVerso(lot, p + 1));
    }
    Gabarit.afficherListe(document.getElementById("feuilles"), feuilles);
  }

  feuilleRecto(fiche, lot, numero, total) {
    const reserve = lot.some((c) => c.reserve) ? " · cartes de réserve" : "";
    const feuille = Gabarit.remplir(Gabarit.cloner("gabarit-planche"), {
      entete: `${fiche.titre} · ${fiche.electeurs} cartes + ${fiche.reserve} de réserve · planche ${numero} sur ${total}${reserve}`,
    });
    feuille.querySelector(".ev-grille-cartes").append(...lot.map((c) => new CarteImprimee(fiche, c).recto()));
    return feuille;
  }

  /** Au verso, les deux colonnes sont inversées pour tomber au dos de la bonne carte. */
  feuilleVerso(lot, numero) {
    const feuille = Gabarit.remplir(Gabarit.cloner("gabarit-planche-verso"), { entete: `Verso de la planche ${numero}` });
    const cases = [];
    for (let i = 0; i < lot.length; i += 2) {
      cases.push(lot[i + 1] ? CarteImprimee.verso() : document.createElement("div"), CarteImprimee.verso());
    }
    feuille.querySelector(".ev-grille-cartes").append(...cases);
    return feuille;
  }
}

class ModeleCarte extends DocumentImprimable {
  peutAfficher() {
    return true; // sans élection, on montre un exemple
  }

  afficher() {
    const fiche = this.dossier ? this.dossier.fiche : { titre: "Élection BDE 2027" };
    const carte = (this.dossier && this.dossier.cartes[0]) || { code: "K7F2-9QXM", lien: Navigateur.racineSite() + "#v=1&e=exemple" };
    document.getElementById("sous-titre").textContent = fiche.titre;
    document.getElementById("recto").replaceChildren(new CarteImprimee(fiche, carte).recto());
    document.getElementById("verso").replaceChildren(CarteImprimee.verso());
  }
}

class CarteOrganisateurImprimee extends DocumentImprimable {
  peutAfficher() {
    return Boolean(this.dossier && this.dossier.cles);
  }

  afficher() {
    const { fiche, cles } = this.dossier;
    const carte = cles.carteOrganisateur;
    document.getElementById("titre").textContent = fiche.titre;
    QRVisuel.placer(document.getElementById("qr"), carte.lien, "QR code de la carte organisateur");
    document.getElementById("pied").textContent = `Créée le ${Format.dateCourte(carte.creeeLe)} · empreinte de la clé : ${carte.empreinte}`;
  }
}

const DOCUMENTS = { planche: PlancheCartes, modele: ModeleCarte, "carte-organisateur": CarteOrganisateurImprimee };
DocumentImprimable.demarrer(DOCUMENTS[document.body.dataset.document]);