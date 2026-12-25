mod commands;
mod db;
mod models;

use commands::AppState;
use rusqlite::Connection;
use std::fs;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve app data dir");
            fs::create_dir_all(&app_dir).expect("Failed to create app data dir");
            let db_path = app_dir.join("pos_kasir.db");

            let conn = Connection::open(&db_path).expect("Failed to open SQLite database");
            db::init_db(&conn).expect("Failed to initialize SQLite database");

            app.manage(AppState {
                db: Mutex::new(conn),
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_users,
            commands::login_with_pin,
            commands::get_active_shift,
            commands::open_shift,
            commands::close_shift,
            commands::list_products,
            commands::create_product,
            commands::update_product,
            commands::adjust_stock,
            commands::checkout,
            commands::list_transactions,
            commands::void_transaction,
            commands::get_daily_report,
            commands::list_printers,
            commands::print_receipt_silent,
            commands::kv_get,
            commands::kv_set,
            commands::kv_remove,
            commands::get_storage_info,
            commands::write_backup_file,
            commands::list_backup_files,
            commands::read_backup_file,
            commands::print_escpos_raw,
            commands::open_cash_drawer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
