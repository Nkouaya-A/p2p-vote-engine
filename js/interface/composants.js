/**
 * E-vote · Composants maison                                       Responsable : Erna
 * BF37 · bouton à maintenir, fenêtre de confirmation, bandeau réseau.
 *
 * À charger après navigation.js. Le bandeau réseau a besoin de reseau.js (facultatif : sans lui,
 * il affiche seulement l'état de la connexion du téléphone).
 *
 * Classe Composants, méthodes statiques :
 *   Composants.boutonAMaintenir(bouton, { duree, surValide })
 *        Le bouton se remplit tant qu'on le maintient (souris, doigt, touche Espace ou Entrée).
 *        Relâcher avant la fin remet tout à zéro. surValide() n'est appelée qu'une fois la durée atteinte.
 *        Renvoie { reinitialiser() } pour pouvoir le réutiliser.
 *   Composants.confirmer({ titre, texte, oui, non }) → Promise<boolean>
 *        Fenêtre de confirmation (balise <dialog>) : true si on valide, false sinon.
 *        non: null supprime le bouton « Annuler » (simple information).
 *   Composants.informer({ titre, texte, lignes, ok }) → Promise<void>
 *        Fenêtre d'information : un titre, un texte et une liste facultative de lignes.
 *   Composants.bandeauReseau(element, { idElection })
 *        Remplit « element » : témoins connectés, hors connexion, votes en attente d'envoi.
 *        Se met à jour tout seul. Renvoie { arreter() }.
 */
class Composants {
  // Les textes passent par Textes (electeur-textes.js) quand il est chargé : français ou anglais.
  static #t(texte, valeurs) {
    return typeof Textes !== "undefined" ? Textes.t(texte, valeurs) : texte.replace(/\{(\w+)\}/g, (_, nom) => valeurs?.[nom] ?? "");
  }

  static #pluriel(n, un, plusieurs) {
    return Composants.#t(n > 1 ? plusieurs : un, { n });
  }

  // ---------- Bouton à maintenir ----------
  static boutonAMaintenir(bouton, { duree = 1500, surValide = () => {} } = {}) {
    let debut = null;
    let image = null;
    let termine = false;

    const progression = (valeur) => bouton.style.setProperty("--progression", String(valeur));

    const arreter = () => {
      if (image !== null) cancelAnimationFrame(image);
      image = null;
      debut = null;
      bouton.classList.remove("est-maintenu");
      if (!termine) progression(0);
    };

    const tourner = (maintenant) => {
      if (debut === null) return;
      const valeur = Math.min(1, (maintenant - debut) / duree);
      progression(valeur);
      if (valeur >= 1) {
        termine = true;
        arreter();
        progression(1);
        surValide();
        return;
      }
      image = requestAnimationFrame(tourner);
    };

    const commencer = () => {
      if (termine || debut !== null || bouton.disabled) return;
      debut = performance.now();
      bouton.classList.add("est-maintenu");
      image = requestAnimationFrame(tourner);
    };

    bouton.classList.add("ev-maintenir");
    bouton.addEventListener("pointerdown", (e) => {
      if (e.button === 0 || e.pointerType === "touch") commencer();
    });
    for (const nom of ["pointerup", "pointerleave", "pointercancel", "blur"]) bouton.addEventListener(nom, arreter);
    bouton.addEventListener("keydown", (e) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        commencer();
      }
    });
    bouton.addEventListener("keyup", (e) => {
      if (e.key === " " || e.key === "Enter") arreter();
    });
    bouton.addEventListener("contextmenu", (e) => e.preventDefault()); // appui long sur téléphone

    return {
      reinitialiser() {
        termine = false;
        arreter();
        progression(0);
      },
    };
  }

  // ---------- Fenêtre de confirmation ----------
  static confirmer({ titre, texte = "", oui = "Confirmer", non = "Annuler", lignes = [] }) {
    return new Promise((resoudre) => {
      const fenetre = document.createElement("dialog");
      fenetre.className = "ev-fenetre";
      fenetre.setAttribute("aria-labelledby", "ev-fenetre-titre");

      const h = document.createElement("h2");
      h.id = "ev-fenetre-titre";
      h.className = "h5 mb-2";
      h.textContent = Composants.#t(titre);

      const p = document.createElement("p");
      p.className = "detail mb-4";
      p.textContent = Composants.#t(texte);

      const boutons = document.createElement("div");
      boutons.className = "d-flex flex-column gap-2";
      const boutonOui = document.createElement("button");
      boutonOui.type = "button";
      boutonOui.className = "btn-continuer w-100";
      boutonOui.textContent = Composants.#t(oui);
      const boutonNon = document.createElement("button");
      boutonNon.type = "button";
      boutonNon.className = "btn-secondaire w-100";
      boutonNon.textContent = Composants.#t(non ?? "");
      boutons.append(boutonOui);
      if (non !== null) boutons.append(boutonNon);

      if (lignes.length) {
        const liste = document.createElement("ol");
        liste.className = "detail mb-4 ps-3";
        for (const ligne of lignes) {
          const li = document.createElement("li");
          li.textContent = Composants.#t(ligne);
          liste.append(li);
        }
        fenetre.append(h, p, liste, boutons);
      } else fenetre.append(h, p, boutons);
      document.body.append(fenetre);

      let reponse = false;
      boutonOui.addEventListener("click", () => {
        reponse = true;
        fenetre.close();
      });
      boutonNon.addEventListener("click", () => fenetre.close());
      fenetre.addEventListener("close", () => {
        fenetre.remove();
        resoudre(reponse);
      });
      fenetre.showModal();
      (non !== null ? boutonNon : boutonOui).focus();
    });
  }

  static async informer({ titre, texte = "", lignes = [], ok = "Compris" }) {
    await Composants.confirmer({ titre, texte, lignes, oui: ok, non: null });
  }

  // ---------- Bandeau réseau ----------
  static bandeauReseau(element, { idElection = null } = {}) {
    element.classList.add("ev-bandeau-reseau");
    element.setAttribute("role", "status");
    element.setAttribute("aria-live", "polite");
    const point = document.createElement("span");
    point.className = "ev-point-reseau";
    point.setAttribute("aria-hidden", "true");
    const texte = document.createElement("span");
    element.replaceChildren(point, texte);

    let arrete = false;
    const debut = Date.now();
    const afficher = async () => {
      if (arrete) return;
      const enLigne = navigator.onLine !== false;
      const temoins = typeof Reseau !== "undefined" ? Reseau.nombreTemoins() : 0;
      let attente = 0;
      if (idElection && typeof Registre !== "undefined") {
        try {
          attente = (await Registre.lireEnvois(idElection)).length;
        } catch {
          /* base indisponible : on n'affiche pas ce détail */
        }
      }
      let etat = "est-succes";
      let message = Composants.#pluriel(temoins, "Connecté · {n} témoin", "Connecté · {n} témoins");
      if (!enLigne) {
        etat = "est-erreur";
        message = Composants.#t("Hors connexion");
      } else if (temoins === 0) {
        etat = "est-attention";
        message = Composants.#t(Date.now() - debut < 6000 ? "Connexion aux témoins…" : "Aucun témoin joint pour le moment");
      }
      if (attente > 0) message += Composants.#pluriel(attente, " · {n} vote en attente d'envoi", " · {n} votes en attente d'envoi");
      element.classList.remove("est-succes", "est-attention", "est-erreur");
      element.classList.add(etat);
      texte.textContent = message;
    };

    if (typeof Reseau !== "undefined") Reseau.surEtat(afficher);
    window.addEventListener("online", afficher);
    window.addEventListener("offline", afficher);
    const minuteur = setInterval(afficher, 2000);
    afficher();

    return {
      arreter() {
        arrete = true;
        clearInterval(minuteur);
        window.removeEventListener("online", afficher);
        window.removeEventListener("offline", afficher);
      },
    };
  }
}
