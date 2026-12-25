use rusqlite::{params, Connection, Result};
use sha2::{Digest, Sha256};

pub fn hash_pin(pin: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(pin.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn init_db(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            pin_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            sku TEXT NOT NULL UNIQUE,
            barcode TEXT NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit TEXT NOT NULL DEFAULT 'pcs',
            base_price INTEGER NOT NULL,
            cost_price INTEGER NOT NULL DEFAULT 0,
            stock_qty INTEGER NOT NULL DEFAULT 0,
            min_stock INTEGER NOT NULL DEFAULT 5,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
        CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);

        CREATE TABLE IF NOT EXISTS shifts (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            opening_cash INTEGER NOT NULL,
            closing_cash INTEGER,
            expected_cash INTEGER,
            diff INTEGER,
            status TEXT NOT NULL DEFAULT 'OPEN',
            notes TEXT,
            opened_at TEXT NOT NULL,
            closed_at TEXT,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS cash_logs (
            id TEXT PRIMARY KEY,
            shift_id TEXT NOT NULL,
            log_type TEXT NOT NULL, -- 'IN' | 'OUT'
            amount INTEGER NOT NULL,
            reason TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(shift_id) REFERENCES shifts(id)
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            invoice_no TEXT NOT NULL UNIQUE,
            shift_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            customer_name TEXT NOT NULL DEFAULT 'Umum',
            subtotal INTEGER NOT NULL,
            global_discount INTEGER NOT NULL DEFAULT 0,
            tax_amount INTEGER NOT NULL DEFAULT 0,
            total INTEGER NOT NULL,
            change_amount INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'PAID',
            created_at TEXT NOT NULL,
            FOREIGN KEY(shift_id) REFERENCES shifts(id),
            FOREIGN KEY(user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS transaction_items (
            id TEXT PRIMARY KEY,
            transaction_id TEXT NOT NULL,
            product_id TEXT NOT NULL,
            product_name TEXT NOT NULL,
            qty INTEGER NOT NULL,
            unit_price INTEGER NOT NULL,
            cost_price INTEGER NOT NULL,
            discount INTEGER NOT NULL DEFAULT 0,
            note TEXT,
            FOREIGN KEY(transaction_id) REFERENCES transactions(id)
        );

        CREATE TABLE IF NOT EXISTS payments (
            id TEXT PRIMARY KEY,
            transaction_id TEXT NOT NULL,
            method TEXT NOT NULL,
            amount INTEGER NOT NULL,
            reference_no TEXT,
            FOREIGN KEY(transaction_id) REFERENCES transactions(id)
        );

        CREATE TABLE IF NOT EXISTS stock_movements (
            id TEXT PRIMARY KEY,
            product_id TEXT NOT NULL,
            movement_type TEXT NOT NULL, -- 'SALE' | 'IN' | 'OPNAME' | 'VOID'
            qty_delta INTEGER NOT NULL,
            ref_id TEXT,
            note TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY(product_id) REFERENCES products(id)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            action TEXT NOT NULL,
            detail TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_kv (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        ",
    )?;

    seed_initial_data(conn)?;
    Ok(())
}

fn seed_initial_data(conn: &Connection) -> Result<()> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
    if user_count == 0 {
        let users = [
            ("u-admin", "Owner / Admin", "123456", "Admin"),
            ("u-spv", "Rina (Supervisor)", "111111", "Supervisor"),
            ("u-kasir", "Budi (Kasir)", "000000", "Kasir"),
        ];
        for (id, name, pin, role) in users {
            conn.execute(
                "INSERT INTO users (id, name, pin_hash, role, is_active) VALUES (?1, ?2, ?3, ?4, 1)",
                params![id, name, hash_pin(pin), role],
            )?;
        }
    }

    let prod_count: i64 = conn.query_row("SELECT COUNT(*) FROM products", [], |r| r.get(0))?;
    if prod_count == 0 {
        let now = chrono::Local::now().to_rfc3339();
        let products = [
            ("p-1", "SKU-001", "8991001001", "Kopi Susu Gula Aren", "Minuman", "cup", 18000, 7500, 48, 10),
            ("p-2", "SKU-002", "8991001002", "Americano Iced", "Minuman", "cup", 15000, 5000, 60, 10),
            ("p-3", "SKU-003", "8991001003", "Matcha Latte", "Minuman", "cup", 22000, 9500, 25, 8),
            ("p-4", "SKU-004", "8991001004", "Croissant Butter", "Makanan", "pcs", 20000, 9000, 18, 5),
            ("p-5", "SKU-005", "8991001005", "Roti Bakar Cokelat Keju", "Makanan", "porsi", 18000, 7000, 30, 5),
            ("p-6", "SKU-006", "8991001006", "Indomie Goreng Spesial", "Makanan", "porsi", 14000, 5500, 4, 10),
            ("p-7", "SKU-007", "8991001007", "Air Mineral 600ml", "Minuman", "btl", 5000, 2200, 120, 24),
            ("p-8", "SKU-008", "8991001008", "Teh Botol Sosro 350ml", "Minuman", "btl", 6000, 3200, 72, 12),
            ("p-9", "SKU-009", "8991001009", "Keripik Singkong Pedas", "Snack", "bks", 12000, 6000, 35, 10),
            ("p-10", "SKU-010", "8991001010", "Kentang Goreng", "Snack", "porsi", 16000, 6500, 0, 5),
        ];
        for (id, sku, barcode, name, cat, unit, price, cost, stock, min_s) in products {
            conn.execute(
                "INSERT INTO products (id, sku, barcode, name, category, unit, base_price, cost_price, stock_qty, min_stock, is_active, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 1, ?11)",
                params![id, sku, barcode, name, cat, unit, price, cost, stock, min_s, now],
            )?;
        }
    }

    Ok(())
}
