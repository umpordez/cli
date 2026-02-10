import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const port = parseInt(process.env.PORT || '{{SITE_PORT}}', 10);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Locals available in all templates
app.use((_req, res, next) => {
    res.locals.baseAdminUrl = process.env.BASE_ADMIN_URL || 'http://localhost:{{ADMIN_UI_PORT}}';
    res.locals.currentYear = new Date().getFullYear();
    next();
});

// Pages
app.get('/', (_req, res) => {
    res.render('pages/home', {
        title: '{{PROJECT_NAME}}'
    });
});

// Add more pages:
// app.get('/funcionalidades', (_req, res) => res.render('pages/features'));
// app.get('/planos', (_req, res) => res.render('pages/pricing'));
// app.get('/contato', (_req, res) => res.render('pages/contact'));
// app.get('/termos', (_req, res) => res.render('pages/terms'));
// app.get('/privacidade', (_req, res) => res.render('pages/privacy'));

// 404
app.use((_req, res) => {
    res.status(404).render('pages/home', {
        title: 'Página não encontrada'
    });
});

app.listen(port, () => {
    console.log(`Site running on http://localhost:${port}`);
});
