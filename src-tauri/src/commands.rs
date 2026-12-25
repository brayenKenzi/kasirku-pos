use crate::db::hash_pin;
use crate::models::*;
use rusqlite::{params, Connection};
use std::sync::Mutex;
use tauri::State;
use uuid::Uuid;

pub struct AppState {
    pub db: Mutex<Connection>,
}

#[tauri::command]
pub fn list_users(state: State<AppState>) -> Result<Vec<User>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, role, is_active FROM users WHERE is_active = 1 ORDER BY role, name")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(User {
                id: row.get(0)?,
                name: row.get(1)?,
                role: row.get(2)?,
                is_active: row.get::<_, i64>(3)? == 1,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut users = Vec::new();
    for r in rows {
        users.push(r.map_err(|e| e.to_string())?);
    }
    Ok(users)
}

#[tauri::command]
pub fn login_with_pin(state: State<AppState>, user_id: String, pin: String) -> Result<User, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let pin_h = hash_pin(&pin);
    let mut stmt = conn
        .prepare("SELECT id, name, role, is_active FROM users WHERE id = ?1 AND pin_hash = ?2 AND is_active = 1")
        .map_err(|e| e.to_string())?;

    stmt.query_row(params![user_id, pin_h], |row| {
        Ok(User {
            id: row.get(0)?,
            name: row.get(1)?,
            role: row.get(2)?,
            is_active: row.get::<_, i64>(3)? == 1,
        })
    })
    .map_err(|_| "PIN salah atau akun tidak aktif".to_string())
}

#[tauri::command]
pub fn get_active_shift(state: State<AppState>) -> Result<Option<Shift>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.user_id, u.name, s.opening_cash, s.closing_cash, s.expected_cash, s.diff, s.status, s.opened_at, s.closed_at
             FROM shifts s
             JOIN users u ON s.user_id = u.id
             WHERE s.status = 'OPEN'
             ORDER BY s.opened_at DESC
             LIMIT 1",
        )
        .map_err(|e| e.to_string())?;

    let mut rows = stmt
        .query_map([], |row| {
            Ok(Shift {
                id: row.get(0)?,
                user_id: row.get(1)?,
                user_name: row.get(2)?,
                opening_cash: row.get(3)?,
                closing_cash: row.get(4)?,
                expected_cash: row.get(5)?,
                diff: row.get(6)?,
                status: row.get(7)?,
                opened_at: row.get(8)?,
                closed_at: row.get(9)?,
            })
        })
        .map_err(|e| e.to_string())?;

    if let Some(res) = rows.next() {
        Ok(Some(res.map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn open_shift(state: State<AppState>, user_id: String, opening_cash: i64) -> Result<Shift, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let id = Uuid::now_v7().to_string();
    let now = chrono::Local::now().to_rfc3339();

    conn.execute(
        "INSERT INTO shifts (id, user_id, opening_cash, status, opened_at) VALUES (?1, ?2, ?3, 'OPEN', ?4)",
        params![id, user_id, opening_cash, now],
    )
    .map_err(|e| e.to_string())?;

    let user_name: String = conn
        .query_row("SELECT name FROM users WHERE id = ?1", params![user_id], |r| r.get(0))
        .unwrap_or_else(|_| "Kasir".to_string());

    Ok(Shift {
        id,
        user_id,
        user_name,
        opening_cash,
        closing_cash: None,
        expected_cash: None,
        diff: None,
        status: "OPEN".to_string(),
        opened_at: now,
        closed_at: None,
    })
}

#[tauri::command]
pub fn close_shift(
    state: State<AppState>,
    shift_id: String,
    closing_cash: i64,
    notes: String,
) -> Result<Shift, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;

    let opening_cash: i64 = conn
        .query_row("SELECT opening_cash FROM shifts WHERE id = ?1", params![shift_id], |r| r.get(0))
        .map_err(|_| "Shift tidak ditemukan".to_string())?;

    let cash_sales: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(p.amount), 0) - COALESCE((SELECT SUM(t2.change_amount) FROM transactions t2 WHERE t2.shift_id = ?1 AND t2.status = 'PAID'), 0)
             FROM payments p
             JOIN transactions t ON p.transaction_id = t.id
             WHERE t.shift_id = ?1 AND t.status = 'PAID' AND p.method = 'TUNAI'",
            params![shift_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let cash_in: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(amount), 0) FROM cash_logs WHERE shift_id = ?1 AND log_type = 'IN'",
            params![shift_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let cash_out: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(amount), 0) FROM cash_logs WHERE shift_id = ?1 AND log_type = 'OUT'",
            params![shift_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let expected_cash = opening_cash + cash_sales + cash_in - cash_out;
    let diff = closing_cash - expected_cash;
    let now = chrono::Local::now().to_rfc3339();

    conn.execute(
        "UPDATE shifts SET closing_cash = ?1, expected_cash = ?2, diff = ?3, status = 'CLOSED', notes = ?4, closed_at = ?5 WHERE id = ?6",
        params![closing_cash, expected_cash, diff, notes, now, shift_id],
    )
    .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.user_id, u.name, s.opening_cash, s.closing_cash, s.expected_cash, s.diff, s.status, s.opened_at, s.closed_at
             FROM shifts s JOIN users u ON s.user_id = u.id WHERE s.id = ?1",
        )
        .map_err(|e| e.to_string())?;

    stmt.query_row(params![shift_id], |row| {
        Ok(Shift {
            id: row.get(0)?,
            user_id: row.get(1)?,
            user_name: row.get(2)?,
            opening_cash: row.get(3)?,
            closing_cash: row.get(4)?,
            expected_cash: row.get(5)?,
            diff: row.get(6)?,
            status: row.get(7)?,
            opened_at: row.get(8)?,
            closed_at: row.get(9)?,
        })
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_products(state: State<AppState>, search: String, category: String) -> Result<Vec<Product>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let search_pattern = format!("%{}%", search.trim());
    let cat_filter = category.trim();

    let sql = if cat_filter.is_empty() || cat_filter == "Semua" {
        "SELECT id, sku, barcode, name, category, unit, base_price, cost_price, stock_qty, min_stock, is_active
         FROM products
         WHERE is_active = 1 AND (name LIKE ?1 OR sku LIKE ?1 OR barcode LIKE ?1)
         ORDER BY name ASC"
    } else {
        "SELECT id, sku, barcode, name, category, unit, base_price, cost_price, stock_qty, min_stock, is_active
         FROM products
         WHERE is_active = 1 AND category = ?2 AND (name LIKE ?1 OR sku LIKE ?1 OR barcode LIKE ?1)
         ORDER BY name ASC"
    };

    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let mut products = Vec::new();

    if cat_filter.is_empty() || cat_filter == "Semua" {
        let rows = stmt
            .query_map(params![search_pattern], map_product_row)
            .map_err(|e| e.to_string())?;
        for r in rows {
            products.push(r.map_err(|e| e.to_string())?);
        }
    } else {
        let rows = stmt
            .query_map(params![search_pattern, cat_filter], map_product_row)
            .map_err(|e| e.to_string())?;
        for r in rows {
            products.push(r.map_err(|e| e.to_string())?);
        }
    }

    Ok(products)
}

fn map_product_row(row: &rusqlite::Row) -> rusqlite::Result<Product> {
    Ok(Product {
        id: row.get(0)?,
        sku: row.get(1)?,
        barcode: row.get(2)?,
        name: row.get(3)?,
        category: row.get(4)?,
        unit: row.get(5)?,
        base_price: row.get(6)?,
        cost_price: row.get(7)?,
        stock_qty: row.get(8)?,
        min_stock: row.get(9)?,
        is_active: row.get::<_, i64>(10)? == 1,
    })
}

#[tauri::command]
pub fn create_product(state: State<AppState>, req: CreateProductRequest) -> Result<Product, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let id = Uuid::now_v7().to_string();
    let now = chrono::Local::now().to_rfc3339();

    conn.execute(
        "INSERT INTO products (id, sku, barcode, name, category, unit, base_price, cost_price, stock_qty, min_stock, is_active, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 1, ?11)",
        params![
            id,
            req.sku,
            req.barcode,
            req.name,
            req.category,
            req.unit,
            req.base_price,
            req.cost_price,
            req.stock_qty,
            req.min_stock,
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(Product {
        id,
        sku: req.sku,
        barcode: req.barcode,
        name: req.name,
        category: req.category,
        unit: req.unit,
        base_price: req.base_price,
        cost_price: req.cost_price,
        stock_qty: req.stock_qty,
        min_stock: req.min_stock,
        is_active: true,
    })
}

#[tauri::command]
pub fn update_product(state: State<AppState>, req: UpdateProductRequest) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE products SET sku = ?1, barcode = ?2, name = ?3, category = ?4, unit = ?5, base_price = ?6, cost_price = ?7, min_stock = ?8 WHERE id = ?9",
        params![
            req.sku,
            req.barcode,
            req.name,
            req.category,
            req.unit,
            req.base_price,
            req.cost_price,
            req.min_stock,
            req.id
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn adjust_stock(
    state: State<AppState>,
    product_id: String,
    qty_delta: i64,
    movement_type: String,
    note: String,
) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let now = chrono::Local::now().to_rfc3339();

    tx.execute(
        "UPDATE products SET stock_qty = MAX(0, stock_qty + ?1) WHERE id = ?2",
        params![qty_delta, product_id],
    )
    .map_err(|e| e.to_string())?;

    tx.execute(
        "INSERT INTO stock_movements (id, product_id, movement_type, qty_delta, ref_id, note, created_at)
         VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6)",
        params![Uuid::now_v7().to_string(), product_id, movement_type, qty_delta, note, now],
    )
    .map_err(|e| e.to_string())?;

    let new_stock: i64 = tx
        .query_row("SELECT stock_qty FROM products WHERE id = ?1", params![product_id], |r| r.get(0))
        .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    Ok(new_stock)
}

#[tauri::command]
pub fn checkout(state: State<AppState>, req: CheckoutRequest) -> Result<CheckoutResponse, String> {
    if req.items.is_empty() {
        return Err("Keranjang belanja kosong".to_string());
    }

    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;

    let tx_id = Uuid::now_v7().to_string();
    let now = chrono::Local::now();
    let created_at = now.to_rfc3339();
    let invoice_no = format!("INV-{}-{}", now.format("%Y%m%d"), &tx_id[..6].to_uppercase());

    tx.execute(
        "INSERT INTO transactions (id, invoice_no, shift_id, user_id, customer_name, subtotal, global_discount, tax_amount, total, change_amount, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'PAID', ?11)",
        params![
            tx_id,
            invoice_no,
            req.shift_id,
            req.user_id,
            req.customer_name,
            req.subtotal,
            req.global_discount,
            req.tax_amount,
            req.total,
            req.change_amount,
            created_at
        ],
    )
    .map_err(|e| e.to_string())?;

    for item in &req.items {
        tx.execute(
            "INSERT INTO transaction_items (id, transaction_id, product_id, product_name, qty, unit_price, cost_price, discount, note)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                Uuid::now_v7().to_string(),
                tx_id,
                item.product_id,
                item.product_name,
                item.qty,
                item.unit_price,
                item.cost_price,
                item.discount,
                item.note
            ],
        )
        .map_err(|e| e.to_string())?;

        tx.execute(
            "UPDATE products SET stock_qty = MAX(0, stock_qty - ?1) WHERE id = ?2",
            params![item.qty, item.product_id],
        )
        .map_err(|e| e.to_string())?;

        tx.execute(
            "INSERT INTO stock_movements (id, product_id, movement_type, qty_delta, ref_id, note, created_at)
             VALUES (?1, ?2, 'SALE', ?3, ?4, ?5, ?6)",
            params![
                Uuid::now_v7().to_string(),
                item.product_id,
                -item.qty,
                tx_id,
                format!("Penjualan {}", invoice_no),
                created_at
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    for pay in &req.payments {
        tx.execute(
            "INSERT INTO payments (id, transaction_id, method, amount, reference_no)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                Uuid::now_v7().to_string(),
                tx_id,
                pay.method,
                pay.amount,
                pay.reference_no
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(CheckoutResponse {
        transaction_id: tx_id,
        invoice_no,
        created_at,
        total: req.total,
        change_amount: req.change_amount,
    })
}

#[tauri::command]
pub fn list_transactions(state: State<AppState>, limit: i64) -> Result<Vec<TransactionSummary>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.invoice_no, t.customer_name, t.total, t.status,
                    COALESCE((SELECT GROUP_CONCAT(p.method, ', ') FROM payments p WHERE p.transaction_id = t.id), '') as methods,
                    t.created_at
             FROM transactions t
             ORDER BY t.created_at DESC
             LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![limit], |row| {
            Ok(TransactionSummary {
                id: row.get(0)?,
                invoice_no: row.get(1)?,
                customer_name: row.get(2)?,
                total: row.get(3)?,
                status: row.get(4)?,
                payment_methods: row.get(5)?,
                created_at: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut list = Vec::new();
    for r in rows {
        list.push(r.map_err(|e| e.to_string())?);
    }
    Ok(list)
}

#[tauri::command]
pub fn void_transaction(
    state: State<AppState>,
    transaction_id: String,
    supervisor_pin: String,
    reason: String,
) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let pin_h = hash_pin(&supervisor_pin);

    let spv_id: String = conn
        .query_row(
            "SELECT id FROM users WHERE pin_hash = ?1 AND role IN ('Supervisor', 'Admin') AND is_active = 1 LIMIT 1",
            params![pin_h],
            |r| r.get(0),
        )
        .map_err(|_| "PIN Supervisor/Admin tidak valid".to_string())?;

    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let now = chrono::Local::now().to_rfc3339();

    tx.execute(
        "UPDATE transactions SET status = 'VOID' WHERE id = ?1 AND status = 'PAID'",
        params![transaction_id],
    )
    .map_err(|e| e.to_string())?;

    // Return stock
    {
        let mut stmt = tx
            .prepare("SELECT product_id, qty FROM transaction_items WHERE transaction_id = ?1")
            .map_err(|e| e.to_string())?;
        let items: Vec<(String, i64)> = stmt
            .query_map(params![transaction_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .map_err(|e| e.to_string())?
            .filter_map(Result::ok)
            .collect();

        for (pid, qty) in items {
            tx.execute(
                "UPDATE products SET stock_qty = stock_qty + ?1 WHERE id = ?2",
                params![qty, pid],
            )
            .map_err(|e| e.to_string())?;

            tx.execute(
                "INSERT INTO stock_movements (id, product_id, movement_type, qty_delta, ref_id, note, created_at)
                 VALUES (?1, ?2, 'VOID', ?3, ?4, ?5, ?6)",
                params![Uuid::now_v7().to_string(), pid, qty, transaction_id, reason, now],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    tx.execute(
        "INSERT INTO audit_logs (id, user_id, action, detail, created_at) VALUES (?1, ?2, 'VOID_TRANSACTION', ?3, ?4)",
        params![
            Uuid::now_v7().to_string(),
            spv_id,
            format!("Void {} - Alasan: {}", transaction_id, reason),
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_daily_report(state: State<AppState>, date: String) -> Result<DailyReport, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let date_prefix = format!("{}%", date);

    let (gross_sales, net_sales, transaction_count): (i64, i64, i64) = conn
        .query_row(
            "SELECT COALESCE(SUM(subtotal), 0), COALESCE(SUM(total), 0), COUNT(*)
             FROM transactions
             WHERE status = 'PAID' AND created_at LIKE ?1",
            params![date_prefix],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .unwrap_or((0, 0, 0));

    let total_cogs: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(ti.cost_price * ti.qty), 0)
             FROM transaction_items ti
             JOIN transactions t ON ti.transaction_id = t.id
             WHERE t.status = 'PAID' AND t.created_at LIKE ?1",
            params![date_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let cash_sales: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(p.amount), 0)
             FROM payments p
             JOIN transactions t ON p.transaction_id = t.id
             WHERE t.status = 'PAID' AND t.created_at LIKE ?1 AND p.method = 'TUNAI'",
            params![date_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let non_cash_sales: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(p.amount), 0)
             FROM payments p
             JOIN transactions t ON p.transaction_id = t.id
             WHERE t.status = 'PAID' AND t.created_at LIKE ?1 AND p.method != 'TUNAI'",
            params![date_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut hourly_stmt = conn
        .prepare(
            "SELECT substr(created_at, 12, 2) as hr, COALESCE(SUM(total), 0), COUNT(*)
             FROM transactions
             WHERE status = 'PAID' AND created_at LIKE ?1
             GROUP BY hr
             ORDER BY hr ASC",
        )
        .map_err(|e| e.to_string())?;

    let hourly_sales: Vec<HourlySale> = hourly_stmt
        .query_map(params![date_prefix], |r| {
            Ok(HourlySale {
                hour: format!("{}:00", r.get::<_, String>(0)?),
                total: r.get(1)?,
                count: r.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .collect();

    let mut top_stmt = conn
        .prepare(
            "SELECT ti.product_name, SUM(ti.qty) as qty_sold, SUM((ti.unit_price - ti.discount) * ti.qty) as rev
             FROM transaction_items ti
             JOIN transactions t ON ti.transaction_id = t.id
             WHERE t.status = 'PAID' AND t.created_at LIKE ?1
             GROUP BY ti.product_id, ti.product_name
             ORDER BY qty_sold DESC
             LIMIT 5",
        )
        .map_err(|e| e.to_string())?;

    let top_products: Vec<TopProduct> = top_stmt
        .query_map(params![date_prefix], |r| {
            Ok(TopProduct {
                product_name: r.get(0)?,
                qty_sold: r.get(1)?,
                revenue: r.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .collect();

    let avg_basket = if transaction_count > 0 {
        net_sales / transaction_count
    } else {
        0
    };

    Ok(DailyReport {
        date,
        gross_sales,
        net_sales,
        total_cogs,
        gross_profit: net_sales - total_cogs,
        transaction_count,
        avg_basket,
        cash_sales,
        non_cash_sales,
        hourly_sales,
        top_products,
    })
}

#[tauri::command]
pub fn list_printers() -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let output = Command::new("powershell.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Add-Type -AssemblyName System.Drawing; [System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { $_ }",
            ])
            .output()
            .map_err(|e| format!("Gagal membaca daftar printer: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let printers: Vec<String> = stdout
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect();
        Ok(printers)
    }

    #[cfg(not(target_os = "windows"))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
pub fn print_receipt_silent(
    receipt_text: String,
    printer_name: Option<String>,
    paper_size: String,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use std::fs;
        use std::os::windows::process::CommandExt;
        use std::process::Command;

        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let tmp_path = std::env::temp_dir().join("kasirku_receipt.txt");
        fs::write(&tmp_path, receipt_text.as_bytes())
            .map_err(|e| format!("Gagal menulis file sementara struk: {}", e))?;

        let font_size = match paper_size.as_str() {
            "58mm" => "7.5",
            "80mm" => "8.5",
            _ => "10",
        };

        let escaped_path = tmp_path.to_string_lossy().replace('\'', "''");
        let set_printer_cmd = match printer_name.as_deref().map(str::trim) {
            Some(name) if !name.is_empty() => {
                let escaped = name.replace('\'', "''");
                format!("$doc.PrinterSettings.PrinterName = '{}';", escaped)
            }
            _ => String::new(),
        };

        let ps_script = format!(
            r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$lines = [System.IO.File]::ReadAllLines('{path}', [System.Text.Encoding]::UTF8)
$script:lineIdx = 0
$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(8, 8, 8, 8)
{set_printer}
if (-not $doc.PrinterSettings.IsValid) {{
    throw ('Printer tidak ditemukan: ' + $doc.PrinterSettings.PrinterName)
}}
$font = New-Object System.Drawing.Font('Consolas', {font_size}, [System.Drawing.FontStyle]::Regular)
$brush = [System.Drawing.Brushes]::Black
$doc.add_PrintPage({{
    param($sender, $e)
    $lineHeight = $font.GetHeight($e.Graphics)
    $y = $e.MarginBounds.Top
    while ($script:lineIdx -lt $lines.Length) {{
        $line = $lines[$script:lineIdx]
        $e.Graphics.DrawString($line, $font, $brush, [float]$e.MarginBounds.Left, [float]$y)
        $y += $lineHeight
        $script:lineIdx++
        if ($y + $lineHeight -gt $e.PageBounds.Bottom - 8) {{
            $e.HasMorePages = ($script:lineIdx -lt $lines.Length)
            return
        }}
    }}
    $e.HasMorePages = $false
}})
$doc.Print()
Write-Output $doc.PrinterSettings.PrinterName
$font.Dispose()
$doc.Dispose()
"#,
            path = escaped_path,
            set_printer = set_printer_cmd,
            font_size = font_size
        );

        let output = Command::new("powershell.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
            .output()
            .map_err(|e| format!("Gagal menjalankan proses cetak: {}", e))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if stderr.is_empty() {
                "Gagal mencetak ke printer default".to_string()
            } else {
                stderr
            });
        }

        let used_printer = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(if used_printer.is_empty() {
            "Default Printer".to_string()
        } else {
            used_printer
        })
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (receipt_text, printer_name, paper_size);
        Err("Silent print hanya didukung di Windows".to_string())
    }
}

#[derive(serde::Serialize)]
pub struct DiskBackupFile {
    pub filename: String,
    pub path: String,
    pub size_kb: u64,
    pub modified: String,
}

#[derive(serde::Serialize)]
pub struct StorageInfo {
    pub db_path: String,
    pub db_size_kb: u64,
    pub backup_dir: String,
    pub backup_files: Vec<DiskBackupFile>,
}

#[tauri::command]
pub fn kv_get(state: State<AppState>, key: String) -> Result<Option<String>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT value FROM app_kv WHERE key = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query_map(params![key], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;
    if let Some(res) = rows.next() {
        Ok(Some(res.map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn kv_set(state: State<AppState>, key: String, value: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let now = chrono::Local::now().to_rfc3339();
    conn.execute(
        "INSERT INTO app_kv (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn kv_remove(state: State<AppState>, key: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM app_kv WHERE key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn resolve_backup_dir(app: &tauri::AppHandle, custom_dir: Option<&str>) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    let dir = match custom_dir.map(str::trim).filter(|s| !s.is_empty()) {
        Some(custom) => std::path::PathBuf::from(custom),
        None => app
            .path()
            .document_dir()
            .map(|d| d.join("KasirKu Backups"))
            .or_else(|_| app.path().app_data_dir().map(|d| d.join("backups")))
            .map_err(|e| format!("Gagal menentukan folder backup: {}", e))?,
    };
    std::fs::create_dir_all(&dir).map_err(|e| format!("Gagal membuat folder backup: {}", e))?;
    Ok(dir)
}

fn collect_backup_files(dir: &std::path::Path) -> Vec<DiskBackupFile> {
    let mut files = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return files;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_json = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("json"))
            .unwrap_or(false);
        if !is_json {
            continue;
        }
        let Some(filename) = path.file_name().and_then(|n| n.to_str()).map(|s| s.to_string()) else {
            continue;
        };
        let meta = entry.metadata().ok();
        let size_kb = meta.as_ref().map(|m| (m.len() / 1024).max(1)).unwrap_or(1);
        let modified = meta
            .and_then(|m| m.modified().ok())
            .map(|t| {
                let dt: chrono::DateTime<chrono::Local> = t.into();
                dt.format("%Y-%m-%d %H:%M").to_string()
            })
            .unwrap_or_default();
        files.push(DiskBackupFile {
            filename,
            path: path.to_string_lossy().to_string(),
            size_kb,
            modified,
        });
    }
    files.sort_by(|a, b| b.modified.cmp(&a.modified).then_with(|| b.filename.cmp(&a.filename)));
    files
}

#[tauri::command]
pub fn write_backup_file(
    app: tauri::AppHandle,
    filename: String,
    content: String,
    custom_dir: Option<String>,
) -> Result<String, String> {
    let clean_name = std::path::Path::new(&filename)
        .file_name()
        .and_then(|n| n.to_str())
        .map(|s| s.replace(['\\', '/', ':', '*', '?', '"', '<', '>', '|'], "_"))
        .ok_or_else(|| "Nama file backup tidak valid".to_string())?;
    if !clean_name.to_lowercase().ends_with(".json") {
        return Err("File backup harus berekstensi .json".to_string());
    }

    let dir = resolve_backup_dir(&app, custom_dir.as_deref())?;
    let target_path = dir.join(&clean_name);
    std::fs::write(&target_path, content.as_bytes())
        .map_err(|e| format!("Gagal menyimpan backup ke disk: {}", e))?;

    // Prune auto-backup files beyond newest 14
    let mut auto_files: Vec<DiskBackupFile> = collect_backup_files(&dir)
        .into_iter()
        .filter(|f| f.filename.starts_with("KasirKu-auto-") && f.filename.to_lowercase().ends_with(".json"))
        .collect();
    if auto_files.len() > 14 {
        for old in auto_files.drain(14..) {
            let _ = std::fs::remove_file(old.path);
        }
    }

    Ok(target_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_backup_files(
    app: tauri::AppHandle,
    custom_dir: Option<String>,
) -> Result<Vec<DiskBackupFile>, String> {
    let dir = resolve_backup_dir(&app, custom_dir.as_deref())?;
    Ok(collect_backup_files(&dir))
}

#[tauri::command]
pub fn read_backup_file(path: String) -> Result<String, String> {
    let p = std::path::Path::new(&path);
    let is_json = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("json"))
        .unwrap_or(false);
    if !is_json {
        return Err("Hanya file .json yang dapat di-restore".to_string());
    }
    std::fs::read_to_string(p).map_err(|e| format!("Gagal membaca file backup: {}", e))
}

#[tauri::command]
pub fn get_storage_info(
    app: tauri::AppHandle,
    custom_dir: Option<String>,
) -> Result<StorageInfo, String> {
    use tauri::Manager;
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Gagal membaca folder data aplikasi: {}", e))?;
    let db_path = app_dir.join("pos_kasir.db");
    let db_size_kb = std::fs::metadata(&db_path)
        .map(|m| (m.len() / 1024).max(1))
        .unwrap_or(0);
    let backup_dir = resolve_backup_dir(&app, custom_dir.as_deref())?;
    let backup_files = collect_backup_files(&backup_dir);
    Ok(StorageInfo {
        db_path: db_path.to_string_lossy().to_string(),
        db_size_kb,
        backup_dir: backup_dir.to_string_lossy().to_string(),
        backup_files,
    })
}

#[cfg(target_os = "windows")]
fn send_raw_to_printer_ps(read_bytes_expr: &str, printer_name: Option<&str>) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let set_printer_expr = match printer_name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(name) => format!("'{}'", name.replace('\'', "''")),
        None => "(New-Object System.Drawing.Printing.PrinterSettings).PrinterName".to_string(),
    };

    let ps_script = format!(
        r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$printerName = {set_printer}
if ([string]::IsNullOrWhiteSpace($printerName)) {{
    throw 'Default printer Windows belum diatur.'
}}
[byte[]]$bytes = {read_bytes}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RawPrinterHelper {{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA {{
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }}
    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);
    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);
    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);
    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
    public static void SendBytes(string printer, byte[] data) {{
        IntPtr hPrinter;
        if (!OpenPrinter(printer, out hPrinter, IntPtr.Zero)) {{
            throw new Exception("Tidak dapat membuka printer: " + printer);
        }}
        try {{
            var di = new DOCINFOA {{ pDocName = "KasirKu ESC/POS", pDataType = "RAW" }};
            if (!StartDocPrinter(hPrinter, 1, di)) throw new Exception("StartDocPrinter gagal");
            try {{
                if (!StartPagePrinter(hPrinter)) throw new Exception("StartPagePrinter gagal");
                try {{
                    IntPtr ptr = Marshal.AllocCoTaskMem(data.Length);
                    try {{
                        Marshal.Copy(data, 0, ptr, data.Length);
                        int written;
                        if (!WritePrinter(hPrinter, ptr, data.Length, out written)) {{
                            throw new Exception("WritePrinter gagal");
                        }}
                    }} finally {{ Marshal.FreeCoTaskMem(ptr); }}
                }} finally {{ EndPagePrinter(hPrinter); }}
            }} finally {{ EndDocPrinter(hPrinter); }}
        }} finally {{ ClosePrinter(hPrinter); }}
    }}
}}
"@
[RawPrinterHelper]::SendBytes($printerName, $bytes)
Write-Output $printerName
"#,
        set_printer = set_printer_expr,
        read_bytes = read_bytes_expr
    );

    let output = Command::new("powershell.exe")
        .creation_flags(CREATE_NO_WINDOW)
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
        .output()
        .map_err(|e| format!("Gagal mengirim RAW ESC/POS: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "Gagal mencetak RAW ESC/POS ke printer".to_string()
        } else {
            stderr
        });
    }

    let used = String::from_utf8_lossy(&output.stdout).trim().to_string();
    Ok(if used.is_empty() { "Default Printer".to_string() } else { used })
}

#[tauri::command]
pub fn print_escpos_raw(
    data_base64: String,
    printer_name: Option<String>,
) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let tmp_path = std::env::temp_dir().join("kasirku_escpos.b64");
        std::fs::write(&tmp_path, data_base64.trim().as_bytes())
            .map_err(|e| format!("Gagal menulis file ESC/POS sementara: {}", e))?;
        let escaped = tmp_path.to_string_lossy().replace('\'', "''");
        let expr = format!(
            "[System.Convert]::FromBase64String([System.IO.File]::ReadAllText('{}', [System.Text.Encoding]::ASCII))",
            escaped
        );
        send_raw_to_printer_ps(&expr, printer_name.as_deref())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (data_base64, printer_name);
        Err("ESC/POS raw print hanya didukung di Windows".to_string())
    }
}

#[tauri::command]
pub fn open_cash_drawer(printer_name: Option<String>) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        const DRAWER_KICK: [u8; 10] = [0x1B, 0x70, 0x00, 0x19, 0xFA, 0x1B, 0x70, 0x01, 0x19, 0xFA];
        let tmp_path = std::env::temp_dir().join("kasirku_drawer.bin");
        std::fs::write(&tmp_path, DRAWER_KICK)
            .map_err(|e| format!("Gagal menulis perintah laci kas: {}", e))?;
        let escaped = tmp_path.to_string_lossy().replace('\'', "''");
        let expr = format!("[System.IO.File]::ReadAllBytes('{}')", escaped);
        send_raw_to_printer_ps(&expr, printer_name.as_deref())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = printer_name;
        Err("Buka laci kas hanya didukung di Windows".to_string())
    }
}
