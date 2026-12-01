// routes/adminProduits.js : gestion des produits côté admin (F1 à F5)
// Monté dans app.js avec le middleware d'authentification :
//   app.use('/admin/produits', requireAdmin, require('./routes/adminProduits'));

const express = require('express');
const db = require('../db');
const { saisie, versCentimes } = require('../utils/format');

const router = express.Router();

// Les vues sont des templates Handlebars (.hbs).
// Le helper {{euros ...}} est enregistré dans index.js avec hbs.registerHelper.

// ---------------------------------------------------------------
// Fonctions utilitaires
// ---------------------------------------------------------------

// Un produit actif par id (les produits archivés sont considérés comme absents)
function trouverProduit(id) {
    return db.prepare('SELECT * FROM produits WHERE id_produit = ? AND actif = 1').get(id);
}

function categoriesDuProduit(id) {
    return db.prepare(`
        SELECT c.id_categorie, c.nom
        FROM categories c
        JOIN produits_categories pc ON pc.id_categorie = c.id_categorie
        WHERE pc.id_produit = ?
        ORDER BY c.nom
    `).all(id);
}

// Lit et vérifie les champs du formulaire (ajout et modification)
function lireFormulaire(body) {
    const erreurs = [];

    const nom = (body.nom || '').trim();
    const description = (body.description || '').trim();
    const prixClassique = versCentimes(body.prix_classique);
    const prixAdherent = versCentimes(body.prix_adherent);
    const stock = Number(body.quantite_stock);
    // Les cases cochées arrivent sous forme de texte, de tableau ou pas du tout
    const categories = [].concat(body.categories || []).map(Number).filter(Number.isInteger);

    if (!nom) erreurs.push('Le nom est obligatoire.');
    if (prixClassique === null) erreurs.push('Le prix classique est invalide (ex : 1,50).');
    if (prixAdherent === null) erreurs.push('Le prix adhérent est invalide (ex : 1,20).');
    if (prixClassique !== null && prixAdherent !== null && prixAdherent > prixClassique) {
        erreurs.push('Le prix adhérent ne peut pas dépasser le prix classique.');
    }
    if (!Number.isInteger(stock) || stock < 0) {
        erreurs.push('Le stock doit être un nombre entier positif ou nul.');
    }

    return {
        erreurs,
        donnees: { nom, description, prixClassique, prixAdherent, stock, categories },
        // Ce qu'on réaffiche dans le formulaire en cas d'erreur
        valeurs: {
            nom,
            description,
            prix_classique: body.prix_classique || '',
            prix_adherent: body.prix_adherent || '',
            quantite_stock: body.quantite_stock || '',
            categories,
        },
    };
}

function afficherFormulaire(res, { titre, action, valeurs, erreurs = [], statut = 200 }) {
    // Handlebars ne sait pas faire "includes" : on ajoute à chaque catégorie un booléen "cochee"
    const toutesCategories = db.prepare('SELECT * FROM categories ORDER BY nom').all()
        .map(c => ({ ...c, cochee: valeurs.categories.includes(c.id_categorie) }));
    res.status(statut).render('admin/produits/form', {
        titre, action, valeurs, erreurs, toutesCategories,
    });
}

// ---------------------------------------------------------------
// F2 : liste des produits
// ---------------------------------------------------------------
router.get('/', (req, res) => {
    const produits = db.prepare(`
        SELECT p.*, GROUP_CONCAT(c.nom, ', ') AS categories
        FROM produits p
        LEFT JOIN produits_categories pc ON pc.id_produit = p.id_produit
        LEFT JOIN categories c ON c.id_categorie = pc.id_categorie
        WHERE p.actif = 1
        GROUP BY p.id_produit
        ORDER BY p.nom
    `).all();
    res.render('admin/produits/index', { produits });
});

// ---------------------------------------------------------------
// F1 : ajout (cette route doit rester AVANT /:id)
// ---------------------------------------------------------------
router.get('/nouveau', (req, res) => {
    afficherFormulaire(res, {
        titre: 'Ajouter un produit',
        action: '/admin/produits',
        valeurs: { nom: '', description: '', prix_classique: '', prix_adherent: '', quantite_stock: '0', categories: [] },
    });
});

router.post('/', (req, res) => {
    const { erreurs, donnees, valeurs } = lireFormulaire(req.body);
    const formulaire = { titre: 'Ajouter un produit', action: '/admin/produits', valeurs };

    if (erreurs.length) return afficherFormulaire(res, { ...formulaire, erreurs, statut: 400 });

    try {
        const creer = db.transaction(() => {
            const id = db.prepare(`
                INSERT INTO produits (nom, description, prix_classique, prix_adherent, quantite_stock)
                VALUES (?, ?, ?, ?, ?)
            `).run(donnees.nom, donnees.description, donnees.prixClassique, donnees.prixAdherent, donnees.stock)
                .lastInsertRowid;

            const lien = db.prepare('INSERT INTO produits_categories (id_produit, id_categorie) VALUES (?, ?)');
            for (const idCat of donnees.categories) lien.run(id, idCat);
            return id;
        });
        res.redirect(`/admin/produits/${creer()}`);
    } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return afficherFormulaire(res, {
                ...formulaire, statut: 400,
                erreurs: ['Un produit porte déjà ce nom (peut-être un produit archivé).'],
            });
        }
        throw err;
    }
});

// ---------------------------------------------------------------
// F3 : détail d'un produit
// ---------------------------------------------------------------
router.get('/:id', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    // Quantité déjà vendue (on ignore les achats annulés)
    const { vendus } = db.prepare(`
        SELECT COALESCE(SUM(la.quantite), 0) AS vendus
        FROM lignes_achats la
        JOIN achats a ON a.id_achat = la.achat_id
        WHERE la.produit_id = ? AND a.statut = 'validé'
    `).get(produit.id_produit);

    res.render('admin/produits/details', {
        produit,
        categories: categoriesDuProduit(produit.id_produit),
        vendus,
    });
});

// ---------------------------------------------------------------
// F4 : modification
// ---------------------------------------------------------------
router.get('/:id/modifier', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    afficherFormulaire(res, {
        titre: `Modifier : ${produit.nom}`,
        action: `/admin/produits/${produit.id_produit}/modifier`,
        valeurs: {
            nom: produit.nom,
            description: produit.description || '',
            prix_classique: saisie(produit.prix_classique),
            prix_adherent: saisie(produit.prix_adherent),
            quantite_stock: String(produit.quantite_stock),
            categories: categoriesDuProduit(produit.id_produit).map(c => c.id_categorie),
        },
    });
});

router.post('/:id/modifier', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    const { erreurs, donnees, valeurs } = lireFormulaire(req.body);
    const formulaire = {
        titre: `Modifier : ${produit.nom}`,
        action: `/admin/produits/${produit.id_produit}/modifier`,
        valeurs,
    };

    if (erreurs.length) return afficherFormulaire(res, { ...formulaire, erreurs, statut: 400 });

    try {
        db.transaction(() => {
            db.prepare(`
                UPDATE produits
                SET nom = ?, description = ?, prix_classique = ?, prix_adherent = ?, quantite_stock = ?
                WHERE id_produit = ?
            `).run(donnees.nom, donnees.description, donnees.prixClassique, donnees.prixAdherent,
                donnees.stock, produit.id_produit);

            // Les catégories : on supprime les liens existants puis on remet ceux qui sont cochés
            db.prepare('DELETE FROM produits_categories WHERE id_produit = ?').run(produit.id_produit);
            const lien = db.prepare('INSERT INTO produits_categories (id_produit, id_categorie) VALUES (?, ?)');
            for (const idCat of donnees.categories) lien.run(produit.id_produit, idCat);
        })();
        res.redirect(`/admin/produits/${produit.id_produit}`);
    } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return afficherFormulaire(res, {
                ...formulaire, statut: 400,
                erreurs: ['Un autre produit porte déjà ce nom.'],
            });
        }
        throw err;
    }
});

// ---------------------------------------------------------------
// F5 : suppression (réelle si jamais vendu, archivage sinon)
// ---------------------------------------------------------------
router.post('/:id/supprimer', (req, res) => {
    const produit = trouverProduit(req.params.id);
    if (!produit) return res.status(404).send('Produit introuvable');

    const dejaVendu = db.prepare('SELECT 1 FROM lignes_achats WHERE produit_id = ?').get(produit.id_produit);

    if (dejaVendu) {
        // Il sort du catalogue mais l'historique des achats reste intact
        db.prepare('UPDATE produits SET actif = 0, est_favori = 0 WHERE id_produit = ?').run(produit.id_produit);
    } else {
        db.prepare('DELETE FROM produits WHERE id_produit = ?').run(produit.id_produit);
    }
    res.redirect('/admin/produits');
});

module.exports = router;