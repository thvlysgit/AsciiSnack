// utils/format.js : conversions entre centimes (base) et euros (affichage / saisie)

// 150 -> "1,50 €"
function euros(centimes) {
    return (centimes / 100).toFixed(2).replace('.', ',') + ' €';
}

// 150 -> "1,50" (valeur à pré-remplir dans un champ de formulaire)
function saisie(centimes) {
    return (centimes / 100).toFixed(2).replace('.', ',');
}

// "1,50" ou "1.5" -> 150 ; renvoie null si la saisie n'est pas un prix valide
function versCentimes(texte) {
    const t = String(texte ?? '').trim().replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    return Math.round(parseFloat(t) * 100);
}

module.exports = { euros, saisie, versCentimes };