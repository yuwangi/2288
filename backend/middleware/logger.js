import db from '../database/db.js';

/**
 * 记录用户操作日志
 * @param {number} userId 用户ID
 * @param {string} module 模块名称
 * @param {string} action 操作描述
 * @param {string} details 详细信息 (JSON)
 */
export const logOperation = (userId, module, action, details = null) => {
  try {
    db.prepare(`
      INSERT INTO operation_logs (user_id, module, action, details)
      VALUES (?, ?, ?, ?)
    `).run(userId, module, action, details);
  } catch (error) {
    console.error('Failed to log operation:', error);
  }
};
