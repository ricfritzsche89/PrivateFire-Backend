// PrivateFire – User Routes
// Benutzerverwaltung (nur Admin).

const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { authenticate, requireAdmin } = require('../middleware/auth');
const db = require('../services/database');
const { parsePagination } = require('../utils/helpers');

const router = Router();

router.use(authenticate, requireAdmin);

// GET /api/users – Alle Benutzer auflisten
router.get('/', async (req, res, next) => {
  try {
    const { limit, offset, page } = parsePagination(req.query);
    const { role } = req.query;

    let whereClause = '';
    const params = [limit, offset];

    if (role && ['admin', 'user'].includes(role)) {
      whereClause = 'WHERE role = $3';
      params.push(role);
    }

    const countResult = await db.query(
      `SELECT COUNT(*) as total FROM users ${whereClause}`,
      role ? [role] : []
    );

    const result = await db.query(
      `SELECT id, email, name, role, created_at, updated_at
       FROM users ${whereClause}
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      params
    );

    res.json({
      users: result.rows,
      pagination: {
        page,
        limit,
        total: parseInt(countResult.rows[0].total, 10),
        pages: Math.ceil(countResult.rows[0].total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id – Einzelnen Benutzer abrufen
router.get('/:id', async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT id, email, name, role, created_at, updated_at FROM users WHERE id = $1',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    }

    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// PUT /api/users/:id – Benutzer aktualisieren
router.put('/:id', async (req, res, next) => {
  try {
    const { email, name, role, password } = req.body;
    const fields = [];
    const values = [];
    let paramIndex = 1;

    if (email) {
      fields.push(`email = $${paramIndex++}`);
      values.push(email);
    }
    if (name !== undefined) {
      fields.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (role && ['admin', 'user'].includes(role)) {
      fields.push(`role = $${paramIndex++}`);
      values.push(role);
    }
    if (password) {
      const hash = await bcrypt.hash(password, 12);
      fields.push(`password_hash = $${paramIndex++}`);
      values.push(hash);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'Keine Änderungen angegeben.' });
    }

    fields.push('updated_at = NOW()');
    values.push(req.params.id);

    const result = await db.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${paramIndex}
       RETURNING id, email, name, role, created_at, updated_at`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    }

    res.json({
      message: 'Benutzer aktualisiert.',
      user: result.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/users/:id – Benutzer löschen
router.delete('/:id', async (req, res, next) => {
  try {
    // Eigenen Account nicht löschen
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Der eigene Account kann nicht gelöscht werden.' });
    }

    const result = await db.query(
      'DELETE FROM users WHERE id = $1 RETURNING id, email',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
    }

    res.json({ message: 'Benutzer gelöscht.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
