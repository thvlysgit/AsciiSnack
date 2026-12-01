// backend/index.js : point d'entrée du serveur
const fs = require('fs');
const path = require('path');
const express = require('express');
const hbs = require('hbs');
const { euros } = require('./utils/format');

const app = express();            // <- c'est cette ligne qui manquait : elle crée "app"
const PORT = 3000;

// Handlebars
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, '../frontend/views'));
hbs.registerHelper('euros', euros);   // pour écrire {{euros prix}} dans les vues

// Les partials (navbar, footer...) ne sont enregistrés que si le dossier existe
const dossierPartials = path.join(__dirname, '../frontend/views/partials');
if (fs.existsSync(dossierPartials)) hbs.registerPartials(dossierPartials);

// Fichiers statiques (CSS, images...) et lecture des formulaires
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.urlencoded({ extended: true }));

// Routes
// TODO : remettre le middleware de Gabriel : app.use('/admin/produits', requireAdmin, ...)
app.use('/admin/produits', require('./route/adminProduits'));

app.listen(PORT, () => {
    console.log(`Serveur lancé sur http://localhost:${PORT}`);
});