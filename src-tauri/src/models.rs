use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub name: String,
    pub role: String, // "Kasir" | "Supervisor" | "Gudang" | "Admin"
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Product {
    pub id: String,
    pub sku: String,
    pub barcode: String,
    pub name: String,
    pub category: String,
    pub unit: String,
    pub base_price: i64,
    pub cost_price: i64,
    pub stock_qty: i64,
    pub min_stock: i64,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProductRequest {
    pub sku: String,
    pub barcode: String,
    pub name: String,
    pub category: String,
    pub unit: String,
    pub base_price: i64,
    pub cost_price: i64,
    pub stock_qty: i64,
    pub min_stock: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProductRequest {
    pub id: String,
    pub sku: String,
    pub barcode: String,
    pub name: String,
    pub category: String,
    pub unit: String,
    pub base_price: i64,
    pub cost_price: i64,
    pub min_stock: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CartItemInput {
    pub product_id: String,
    pub product_name: String,
    pub qty: i64,
    pub unit_price: i64,
    pub cost_price: i64,
    pub discount: i64,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentInput {
    pub method: String, // "TUNAI" | "QRIS" | "DEBIT" | "TRANSFER" | "KASBON"
    pub amount: i64,
    pub reference_no: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckoutRequest {
    pub shift_id: String,
    pub user_id: String,
    pub customer_name: String,
    pub items: Vec<CartItemInput>,
    pub subtotal: i64,
    pub global_discount: i64,
    pub tax_amount: i64,
    pub total: i64,
    pub payments: Vec<PaymentInput>,
    pub change_amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckoutResponse {
    pub transaction_id: String,
    pub invoice_no: String,
    pub created_at: String,
    pub total: i64,
    pub change_amount: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Shift {
    pub id: String,
    pub user_id: String,
    pub user_name: String,
    pub opening_cash: i64,
    pub closing_cash: Option<i64>,
    pub expected_cash: Option<i64>,
    pub diff: Option<i64>,
    pub status: String, // "OPEN" | "CLOSED"
    pub opened_at: String,
    pub closed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionSummary {
    pub id: String,
    pub invoice_no: String,
    pub customer_name: String,
    pub total: i64,
    pub status: String,
    pub payment_methods: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HourlySale {
    pub hour: String,
    pub total: i64,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopProduct {
    pub product_name: String,
    pub qty_sold: i64,
    pub revenue: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyReport {
    pub date: String,
    pub gross_sales: i64,
    pub net_sales: i64,
    pub total_cogs: i64,
    pub gross_profit: i64,
    pub transaction_count: i64,
    pub avg_basket: i64,
    pub cash_sales: i64,
    pub non_cash_sales: i64,
    pub hourly_sales: Vec<HourlySale>,
    pub top_products: Vec<TopProduct>,
}
