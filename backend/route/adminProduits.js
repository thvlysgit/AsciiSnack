// routes/adminProduits.js : gestion des produits côté admin (F1 à F5)
// Monté dans app.js : app.use('/admin/produits', requireAdmin, require('./routes/adminProduits'));

const express = require('express');
const db = require('../db');
const { saisie, versCentimes } = require('../utils/format');

const router = express.Router();

// Vues Handlebars ; helper {{euros ...}} enregistré dans index.js.

const trouverProduit = id =>
    db.prepare('SELECT * FROM produits WHERE id_produit = ? AND actif = 1').get(id);

const categoriesDuProduit = id =>
    db.prepare(`
        SELECT c.* FROM categories c
        JOIN produits_categories pc ON pc.id_categorie = c.id_categorie
        WHERE pc.id_produit = ? ORDER BY c.nom
    `).all(id);

// Lit et vérifie le formulaire (ajout et modification)
function lireFormulaire(body) {
    const nom = (body.nom || '').trim();
    const description = (body.description || '').trim();
    const prixClassique = versCentimes(body.prix_classique);
    const prixAdherent = versCentimes(body.prix_adherent);
    const stock = Number(body.quantite_stock);
    const categories = [].concat(body.categories || []).map(Number).filter(Number.isInteger);

    const erreurs = [];
    if (!nom) erreurs.push('Le nom est obligatoire.');
    if (prixClassique === null) erreurs.push('Le prix classique est invalide (ex : 1,50).');
    if (prixAdherent === null) erreurs.push('Le prix adhérent est invalide (ex : 1,20).');
    if (prixAdherent > prixClassique) erreurs.push('Le prix adhérent ne peut pas dépasser le prix classique.');
    if (!Number.isInteger(stock) || stock < 0) erreurs.push('Le stock doit être un nombre entier positif ou nul.');

    return {
        erreurs,
        donnees: { nom, description, prixClassique, prixAdherent, stock, categories },
        valeurs: {
            nom, description,
            prix_classique: body.prix_classique || '',
            prix_adherent: body.prix_adherent || '',
            quantite_stock: body.quantite_stock || '',
            categories,
        },
    };
}

// Affiche le formulaire (Handlebars ne sait pas faire "includes" : booléen "cochee")
function afficherFormulaire(res, titre, action, valeurs, erreurs = [], statut = 200) {
    const toutesCategories = db.prepare('SELECT * FROM categories ORDER BY nom').all()
        .map(c => ({ ...c, cochee: valeurs.categories.includes(c.id_categorie) }));
    res.status(statut).render('admin/produits/form', { titre, action, valeurs, erreurs, toutesCategories });
}

// Crée ou met à jour le produit et ses catégories, dans une transaction
function enregistrer(donnees, id = null) {
    db.transaction(() => {
        if (id === null) {
            id = db.prepare(`
                INSERT INTO produits (nom, description, prix_classique, prix_adherent, quantite_stock)
                VALUES (?, ?, ?, ?, ?)
            `).run(donnees.nom, donnees.description, donnees.prixClassique, donnees.prixAdherent, donnees.stock)
                .lastInsertRowid;
        } else {
            db.prepare(`
                UPDATE produits
                SET nom = ?, description = ?, prix_classique = ?, prix_adherent = ?, quantite_stock = ?
                WHERE id_produit = ?
            `).run(donnees.nom, donnees.description, donnees.prixClassique, donnees.prixAdherent, donnees.stock, id);
        }
        db.prepare('DELETE FROM produits_categories WHERE id_produit = ?').run(id);
        const lien = db.prepare('INSERT INTO produits_categories (id_produit, id_categorie) VALUES (?, ?)');
        for (const idCat of donnees.categories) lien.run(id, idCat);
    })();
    return id;
}

// ----------------------------------------------------------------
// F2 : liste
// ----------------------------------------------------------------
router.get('/', (req, res) => {
    const produits = db.prepare(`
        SELECT p.*, GROUP_CONCAT(c.nom, ', ') AS categories
        FROM produits p
        LEFT JOIN produits_categories pc ON pc.id_produit = p.id_produit
        LEFT JOIN categories c ON c.id_categorie = pc.id_categorie
        WHERE p.actif = 1
        GROUP BY p.id_produit ORDER BY p.nom
    `).all();
    res.render('admin/produits/index', { produits });
});

// ----------------------------------------------------------------
// F1 : ajout (doit rester AVANT /:id)
// ----------------------------------------------------------------
router.get('/nouveau', (req, res) => {
    afficherFormulaire(res, 'Ajouter un produit', '/admin/produits',
        { nom: '', description: '', prix_classique: '', prix_adherent: '', quantite_stock: '0', categories: [] });
});

router.post('/', (req, res) => {
    const { erreurs, donnees, valeurs } = lireFormulaire(req.body);
    if (erreurs.length) return afficherFormulaire(res, 'Ajouter un produit', '/admin/produits', valeurs, erreurs, 400);
    try {
        res.redirect(`/admin/produits/${enregistrer(donnees)}`);
    } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return afficherFormulaire(res, 'Ajouter un produit', '/admin/produits', valeurs,
                ['Un produit porte déjà ce nom (peut-être un produit archivé).'], 400);
        }
        throw err;
    }
});

// ----------------------------------------------------------------
// F3 : détail
// ----------------------------------------------------------------
router.get('/:id', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    const { vendus } = db.prepare(`
        SELECT COALESCE(SUM(la.quantite), 0) AS vendus
        FROM lignes_achats la
        JOIN achats a ON a.id_achat = la.achat_id
        WHERE la.produit_id = ? AND a.statut = 'validé'
    `).get(produit.id_produit);

    res.render('admin/produits/details', { produit, categories: categoriesDuProduit(produit.id_produit), vendus });
});

// ----------------------------------------------------------------
// F4 : modification
// ----------------------------------------------------------------
router.get('/:id/modifier', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    afficherFormulaire(res, `Modifier : ${produit.nom}`, `/admin/produits/${produit.id_produit}/modifier`, {
        nom: produit.nom,
        description: produit.description || '',
        prix_classique: saisie(produit.prix_classique),
        prix_adherent: saisie(produit.prix_adherent),
        quantite_stock: String(produit.quantite_stock),
        categories: categoriesDuProduit(produit.id_produit).map(c => c.id_categorie),
    });
});

router.post('/:id/modifier', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    const { erreurs, donnees, valeurs } = lireFormulaire(req.body);
    const action = `/admin/produits/${produit.id_produit}/modifier`;
    if (erreurs.length) return afficherFormulaire(res, `Modifier : ${produit.nom}`, action, valeurs, erreurs, 400);
    try {
        enregistrer(donnees, produit.id_produit);
        res.redirect(`/admin/produits/${produit.id_produit}`);
    } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return afficherFormulaire(res, `Modifier : ${produit.nom}`, action, valeurs,
                ['Un autre produit porte déjà ce nom.'], 400);
        }
        throw err;
    }
});

// ----------------------------------------------------------------
// F5 : suppression (réelle si jamais vendu, archivage sinon)
// ----------------------------------------------------------------
router.post('/:id/supprimer', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    const dejaVendu = db.prepare('SELECT 1 FROM lignes_achats WHERE produit_id = ?').get(produit.id_produit);
    if (dejaVendu) {
        db.prepare('UPDATE produits SET actif = 0, est_favori = 0 WHERE id_produit = ?').run(produit.id_produit);
    } else {
        db.prepare('DELETE FROM produits WHERE id_produit = ?').run(produit.id_produit);
    }
    res.redirect('/admin/produits');
});

module.exports = router;