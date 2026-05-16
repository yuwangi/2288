import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../database/db.js';
import { authorize } from '../middleware/auth.js';
import { logOperation } from '../middleware/logger.js';

const router = express.Router();

router.get('/', (req, res) => {
  try {
    const { page = 1, limit = 10, search = '' } = req.query;
    const offset = (page - 1) * limit;
    const where = search ? 'WHERE username LIKE ? OR email LIKE ? OR nickname LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM users ${where}`).get(...params);
    const users = db.prepare(`
      SELECT u.*, GROUP_CONCAT(r.id) as role_ids, GROUP_CONCAT(r.name) as roles
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      ${where}
      GROUP BY u.id
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), parseInt(offset));

    res.json({
      success: true,
      data: {
        users: users.map(u => ({ 
          ...u, 
          roles: u.roles ? u.roles.split(',') : [],
          role_ids: u.role_ids ? u.role_ids.split(',').map(id => parseInt(id)) : []
        })),
        pagination: { total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / limit) }
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/', authorize(['管理员']), (req, res) => {
  try {
    const { username, email, password, nickname, phone, gender, description, role_ids } = req.body;
    
    const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (existing) return res.status(409).json({ success: false, message: '用户名或邮箱已存在' });

    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare(`
      INSERT INTO users (username, email, password_hash, nickname, phone, gender, description, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(username, email, hash, nickname || null, phone || null, gender || 'unknown', description || null, 'active');

    const userId = result.lastInsertRowid;
    if (role_ids && role_ids.length > 0) {
      const stmt = db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)');
      role_ids.forEach(roleId => stmt.run(userId, roleId));
    } else {
      db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, 2); // Default user role
    }

    logOperation(req.user.id, '用户管理', '创建用户', `创建了用户: ${username}`);
    res.status(201).json({ success: true, message: '创建成功' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put('/:id', authorize(['管理员']), (req, res) => {
  try {
    const { id } = req.params;
    const { nickname, phone, gender, description, status, role_ids, password } = req.body;
    
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' });

    let sql = 'UPDATE users SET username = ?, nickname = ?, email = ?, phone = ?, gender = ?, description = ?, status = ?, updated_at = CURRENT_TIMESTAMP';
    let params = [req.body.username || user.username, nickname || null, email || user.email, phone || null, gender || 'unknown', description || null, status || 'active'];

    if (password) {
      sql += ', password_hash = ?';
      params.push(bcrypt.hashSync(password, 10));
    }

    sql += ' WHERE id = ?';
    params.push(id);

    db.prepare(sql).run(...params);

    if (role_ids && role_ids.length > 0) {
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(id);
      const stmt = db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)');
      role_ids.forEach(roleId => stmt.run(id, roleId));
    }

    logOperation(req.user.id, '用户管理', '编辑用户', `更新了用户: ${user.username}`);
    res.json({ success: true, message: '更新成功' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete('/:id', authorize(['管理员']), (req, res) => {
  try {
    const { id } = req.params;
    const user = db.prepare('SELECT username FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' });
    if (user.username === 'admin') return res.status(403).json({ success: false, message: '不能删除管理员' });
    
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    logOperation(req.user.id, '用户管理', '删除用户', JSON.stringify({ username: user.username }));
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
