require('dotenv').config({ override: true });
const mysql = require('mysql2/promise');

function envOrDefault(name, fallback) {
  const value = process.env[name];
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  return fallback;
}

const pool = mysql.createPool({
  host: envOrDefault('DB_HOST', 'localhost'),
  port: Number(envOrDefault('DB_PORT', '3306')),
  user: envOrDefault('DB_USER', 'root'),
  password: envOrDefault('DB_PASSWORD', ''),
  database: envOrDefault('DB_NAME', 'topspeednet'),
  waitForConnections: true,
  connectionLimit: 10
});

module.exports = pool;
