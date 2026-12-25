/**
 * Petit banc de test commun aux pages tests/*.html : une ligne ✓ ou ✗ par vérification.
 * La page doit contenir <ul id="resultats"></ul>.
 */
class BancDeTest {
  #liste;
  #reussis = 0;
  #rates = 0;

  constructor(idListe = "resultats") {
    this.#liste = document.getElementById(idListe);
  }

  verifier(nom, condition, detail = "") {
    const ligne = document.createElement("li");
    ligne.className = condition ? "ok" : "ko";
    ligne.textContent = (condition ? "✓ " : "✗ ") + nom + (detail ? " — " + detail : "");
    this.#liste.append(ligne);
    if (condition) this.#reussis++;
    else this.#rates++;
  }

  async lancer(fonction) {
    try {
      await fonction(this);
    } catch (erreur) {
      this.verifier("Erreur inattendue", false, erreur.message);
    }
    document.title = `${this.#rates === 0 ? "✓" : "✗"} ${this.#reussis}/${this.#reussis + this.#rates} · ${document.title}`;
  }
}