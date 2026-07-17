require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'topspeednet';

async function init() {
  const schemaSql = `
  CREATE DATABASE IF NOT EXISTS ${DB_NAME};
  USE ${DB_NAME};

  CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fullname VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    password VARCHAR(255) NOT NULL,
    status ENUM('active','suspended') DEFAULT 'active',
    email_verified TINYINT(1) DEFAULT 0,
    email_verified_at DATETIME NULL,
    auto_renew TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    fullname VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    package_name VARCHAR(100),
    price DECIMAL(10,2),
    duration VARCHAR(50),
    duration_hours INT DEFAULT 24,
    description TEXT,
    is_featured TINYINT(1) DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS customer_packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    package_id INT NOT NULL,
    package_name VARCHAR(100),
    price DECIMAL(10,2),
    duration VARCHAR(50),
    duration_hours INT,
    activated_at DATETIME,
    expires_at DATETIME NOT NULL,
    status ENUM('Pending','Active','Expired') DEFAULT 'Pending',
    notified_expiry TINYINT(1) DEFAULT 0,
    renewal_triggered_at DATETIME,
    purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (package_id) REFERENCES packages(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    package_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    merchant_request_id VARCHAR(100),
    checkout_request_id VARCHAR(100),
    receipt_number VARCHAR(100),
    mpesa_receipt VARCHAR(100),
    status ENUM('pending','completed','failed') DEFAULT 'pending',
    mpesa_response TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (package_id) REFERENCES packages(id)
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    used TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_password_reset_token_hash (token_hash),
    INDEX idx_password_reset_customer_id (customer_id),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    used TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_email_verification_token_hash (token_hash),
    INDEX idx_email_verification_customer_id (customer_id),
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );
  `;

  const seedSql = `
  INSERT INTO packages (id, package_name, price, duration, duration_hours, description, is_featured)
  VALUES
    (1, '10 Unlimited', 10, '240 Minutes', 4, 'Budget unlimited package', 0),
    (2, '20 Unlimited', 20, '53 Minutes', 1, 'Entry unlimited package', 0),
    (3, '40 Unlimited', 40, '33 Minutes', 1, 'Standard unlimited package', 0),
    (4, '80 Unlimited', 80, '8 Minutes', 1, 'High-speed short burst package', 0),
    (5, '100 Unlimited', 100, '5 Minutes', 1, 'Premium short burst package', 0),
    (6, '200 Unlimited', 200, '2 Minutes', 1, 'Ultra short burst package', 1),
    (7, '5 Mbps', 1500, '30 Days', 720, 'Monthly 5 Mbps package', 0),
    (8, '10 Mbps Unlimited', 2500, '30 Days', 720, 'Monthly 10 Mbps unlimited package', 1)
  ON DUPLICATE KEY UPDATE
    package_name=VALUES(package_name),
    price=VALUES(price),
    duration=VALUES(duration),
    duration_hours=VALUES(duration_hours),
    description=VALUES(description),
    is_featured=VALUES(is_featured);
  `;

  let connection;
  try {
    connection = await mysql.createConnection({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      multipleStatements: true
    });

    console.log('Connected to MySQL server, initializing database...');
    await connection.query(schemaSql);

    const [packageColumns] = await connection.query("SHOW COLUMNS FROM packages LIKE 'duration_hours'");
    if (!packageColumns || packageColumns.length === 0) {
      await connection.query('ALTER TABLE packages ADD COLUMN duration_hours INT DEFAULT 24');
    }

    const [featuredColumns] = await connection.query("SHOW COLUMNS FROM packages LIKE 'is_featured'");
    if (!featuredColumns || featuredColumns.length === 0) {
      await connection.query('ALTER TABLE packages ADD COLUMN is_featured TINYINT(1) DEFAULT 0');
    }

    const [customerPackageColumns] = await connection.query("SHOW COLUMNS FROM customer_packages LIKE 'duration_hours'");
    if (!customerPackageColumns || customerPackageColumns.length === 0) {
      await connection.query('ALTER TABLE customer_packages ADD COLUMN duration_hours INT');
    }

    const [customerPackageActivatedColumns] = await connection.query("SHOW COLUMNS FROM customer_packages LIKE 'activated_at'");
    if (!customerPackageActivatedColumns || customerPackageActivatedColumns.length === 0) {
      await connection.query('ALTER TABLE customer_packages ADD COLUMN activated_at DATETIME NULL');
    }

    const [customerPackageStatusColumns] = await connection.query("SHOW COLUMNS FROM customer_packages LIKE 'status'");
    if (!customerPackageStatusColumns || customerPackageStatusColumns.length === 0) {
      await connection.query("ALTER TABLE customer_packages ADD COLUMN status ENUM('Pending','Active','Expired') DEFAULT 'Pending'");
    }

    const [paymentReceiptColumns] = await connection.query("SHOW COLUMNS FROM payments LIKE 'mpesa_receipt'");
    if (!paymentReceiptColumns || paymentReceiptColumns.length === 0) {
      await connection.query('ALTER TABLE payments ADD COLUMN mpesa_receipt VARCHAR(100) NULL');
    }

    await connection.query("UPDATE customer_packages SET status = 'Active' WHERE (status IS NULL OR status = '') AND expires_at > NOW()");
    await connection.query("UPDATE customer_packages SET status = 'Expired' WHERE (status IS NULL OR status = '') AND expires_at <= NOW()");
    await connection.query("UPDATE customer_packages SET activated_at = purchased_at WHERE activated_at IS NULL AND purchased_at IS NOT NULL");

    const [customerStatusColumns] = await connection.query("SHOW COLUMNS FROM customers LIKE 'status'");
    if (!customerStatusColumns || customerStatusColumns.length === 0) {
      await connection.query("ALTER TABLE customers ADD COLUMN status ENUM('active','suspended') DEFAULT 'active'");
    }

    const [customerAutoRenewColumns] = await connection.query("SHOW COLUMNS FROM customers LIKE 'auto_renew'");
    if (!customerAutoRenewColumns || customerAutoRenewColumns.length === 0) {
      await connection.query("ALTER TABLE customers ADD COLUMN auto_renew TINYINT(1) DEFAULT 0");
    }

    const [customerEmailVerifiedColumns] = await connection.query("SHOW COLUMNS FROM customers LIKE 'email_verified'");
    if (!customerEmailVerifiedColumns || customerEmailVerifiedColumns.length === 0) {
      await connection.query('ALTER TABLE customers ADD COLUMN email_verified TINYINT(1) DEFAULT 0');
    }

    const [customerEmailVerifiedAtColumns] = await connection.query("SHOW COLUMNS FROM customers LIKE 'email_verified_at'");
    if (!customerEmailVerifiedAtColumns || customerEmailVerifiedAtColumns.length === 0) {
      await connection.query('ALTER TABLE customers ADD COLUMN email_verified_at DATETIME NULL');
    }

    const [customerPackageNotifyColumns] = await connection.query("SHOW COLUMNS FROM customer_packages LIKE 'notified_expiry'");
    if (!customerPackageNotifyColumns || customerPackageNotifyColumns.length === 0) {
      await connection.query('ALTER TABLE customer_packages ADD COLUMN notified_expiry TINYINT(1) DEFAULT 0');
    }

    const [customerPackageRenewalColumns] = await connection.query("SHOW COLUMNS FROM customer_packages LIKE 'renewal_triggered_at'");
    if (!customerPackageRenewalColumns || customerPackageRenewalColumns.length === 0) {
      await connection.query('ALTER TABLE customer_packages ADD COLUMN renewal_triggered_at DATETIME NULL');
    }

    await connection.query(seedSql);

    const [adminRows] = await connection.execute("SELECT id FROM admins WHERE username = 'admin' LIMIT 1");
    if (!adminRows || adminRows.length === 0) {
      const passwordHash = await bcrypt.hash('admin123', 10);
      await connection.execute('INSERT INTO admins (username, password, fullname) VALUES (?, ?, ?)', ['admin', passwordHash, 'TopSpeed Admin']);
      console.log('Created default admin account: admin / admin123');
    }

    console.log('Database initialized: ' + DB_NAME);
  } catch (err) {
    console.error('Error initializing database:');
    console.dir(err, { depth: null });
    if (err && err.errors) console.dir(err.errors, { depth: null });
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

init();
