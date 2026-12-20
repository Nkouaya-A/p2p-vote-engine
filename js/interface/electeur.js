const bouton = document.getElementById('continuer');
const choix = document.querySelectorAll('input[name="choix"]');

choix.forEach((unchoix) => {
    unchoix.addEventListener('change', () => {
        bouton.disabled = false;
    });
});
bouton.addEventListener('click', () => {
    const choisi = document.querySelector('input[name="choix"]:checked').value;
    if(choisi){
        console.log('choix sélectionné :' ,choisi.value);
        console;log('✓:' ,choisi.value);
    }
});