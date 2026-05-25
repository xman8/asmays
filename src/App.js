import React, { useState, useEffect, useMemo } from "react";
import {
  collection, addDoc, updateDoc, deleteDoc,
  doc, onSnapshot, serverTimestamp, query, orderBy,
} from "firebase/firestore";
import { db } from "./firebase";
import "./App.css";

// ============ CURRENCY ============
const CURRENCIES = [
  { code: "EGP", symbol: "ج.م", name: "جنيه مصري" },
  { code: "SAR", symbol: "ر.س", name: "ريال سعودي" },
  { code: "USD", symbol: "$", name: "دولار أمريكي" },
  { code: "IQD", symbol: "د.ع", name: "دينار عراقي" },
  { code: "AED", symbol: "د.إ", name: "درهم إماراتي" },
  { code: "KWD", symbol: "د.ك", name: "دينار كويتي" },
];

// ============ MODAL ============
function Modal({ show, onClose, title, children }) {
  if (!show) return null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="btn-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

// ============ TOAST ============
function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div className={`toast ${toast.type}`}>
      {toast.type === "error" ? "❌" : "✅"} {toast.msg}
    </div>
  );
}

// ============ MAIN APP ============
export default function App() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState("home");
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all"); // all | debt | credit | zero
  const [currency, setCurrency] = useState(() => JSON.parse(localStorage.getItem("asmays_currency") || 'null') || CURRENCIES[0]);
  const [toast, setToast] = useState(null);

  // Modals
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showAddTx, setShowAddTx] = useState(false);
  const [showEditAccount, setShowEditAccount] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);

  // Forms
  const [accForm, setAccForm] = useState({ name: "", phone: "", notes: "" });
  const [txForm, setTxForm] = useState({ type: "debt", amount: "", desc: "", date: new Date().toISOString().split("T")[0] });

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fmt = (n) => `${Number(n || 0).toLocaleString("ar-EG", { minimumFractionDigits: 2 })} ${currency.symbol}`;
  const fmtNum = (n) => Number(n || 0).toLocaleString("ar-EG", { minimumFractionDigits: 2 });

  // ====== FIREBASE ======
  useEffect(() => {
    const q = query(collection(db, "accounts"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setAccounts(data);
      setLoading(false);
      if (selectedAccount) {
        const updated = data.find((a) => a.id === selectedAccount.id);
        if (updated) setSelectedAccount(updated);
      }
    });
    return () => unsub();
  }, []);

  // ====== FILTERED ACCOUNTS ======
  const filteredAccounts = useMemo(() => {
    return accounts.filter((a) => {
      const matchSearch = a.name.toLowerCase().includes(search.toLowerCase()) ||
        (a.phone || "").includes(search);
      const bal = a.balance || 0;
      const matchFilter =
        filterType === "all" ? true :
        filterType === "debt" ? bal > 0 :
        filterType === "credit" ? bal < 0 : bal === 0;
      return matchSearch && matchFilter;
    });
  }, [accounts, search, filterType]);

  // ====== STATS ======
  const totalDebt = accounts.reduce((s, a) => s + Math.max(0, a.balance || 0), 0);
  const totalCredit = accounts.reduce((s, a) => s + Math.max(0, -(a.balance || 0)), 0);
  const netBalance = totalDebt - totalCredit;

  // ====== ACCOUNT CRUD ======
  const addAccount = async () => {
    if (!accForm.name.trim()) return showToast("اسم الحساب مطلوب", "error");
    await addDoc(collection(db, "accounts"), {
      name: accForm.name.trim(),
      phone: accForm.phone.trim(),
      notes: accForm.notes.trim(),
      transactions: [],
      balance: 0,
      createdAt: serverTimestamp(),
    });
    setAccForm({ name: "", phone: "", notes: "" });
    setShowAddAccount(false);
    showToast("تم إضافة الحساب ✅");
  };

  const saveEditAccount = async () => {
    if (!accForm.name.trim()) return showToast("اسم الحساب مطلوب", "error");
    await updateDoc(doc(db, "accounts", editingAccount.id), {
      name: accForm.name.trim(),
      phone: accForm.phone.trim(),
      notes: accForm.notes.trim(),
    });
    setShowEditAccount(false);
    showToast("تم تعديل الحساب ✅");
  };

  const deleteAccount = async (id) => {
    if (!window.confirm("هتحذف الحساب ده نهائياً؟")) return;
    await deleteDoc(doc(db, "accounts", id));
    setPage("home");
    showToast("تم حذف الحساب");
  };

  const settleAccount = async (acc) => {
    if (!window.confirm("تسوية الحساب وتصفير الرصيد؟")) return;
    const tx = {
      id: Date.now(), type: "settle",
      amount: Math.abs(acc.balance), desc: "تسوية الحساب",
      date: new Date().toISOString().split("T")[0],
      createdAt: new Date().toISOString(),
    };
    await updateDoc(doc(db, "accounts", acc.id), {
      transactions: [...(acc.transactions || []), tx],
      balance: 0,
    });
    showToast("تم تسوية الحساب ✅");
  };

  // ====== TRANSACTION ======
  const addTransaction = async () => {
    const amount = parseFloat(txForm.amount);
    if (!amount || amount <= 0) return showToast("أدخل مبلغ صحيح", "error");
    const tx = {
      id: Date.now(), type: txForm.type, amount,
      desc: txForm.desc.trim(), date: txForm.date,
      createdAt: new Date().toISOString(),
    };
    const newTxs = [...(selectedAccount.transactions || []), tx];
    let newBalance = selectedAccount.balance || 0;
    if (txForm.type === "debt") newBalance += amount;
    else if (txForm.type === "payment") newBalance -= amount;
    await updateDoc(doc(db, "accounts", selectedAccount.id), {
      transactions: newTxs, balance: newBalance,
    });
    setTxForm({ type: "debt", amount: "", desc: "", date: new Date().toISOString().split("T")[0] });
    setShowAddTx(false);
    showToast("تمت إضافة الحركة ✅");
  };

  const deleteTransaction = async (acc, txId) => {
    if (!window.confirm("حذف هذه الحركة؟")) return;
    const tx = acc.transactions.find((t) => t.id === txId);
    if (!tx) return;
    const newTxs = acc.transactions.filter((t) => t.id !== txId);
    let newBalance = acc.balance || 0;
    if (tx.type === "debt") newBalance -= tx.amount;
    else if (tx.type === "payment") newBalance += tx.amount;
    await updateDoc(doc(db, "accounts", acc.id), { transactions: newTxs, balance: newBalance });
    showToast("تم حذف الحركة");
  };

  // ====== PRINT ======
  const printAccount = (acc) => {
    const txRows = [...(acc.transactions || [])].reverse().map((tx) => `
      <tr>
        <td>${tx.date}</td>
        <td>${tx.desc || (tx.type === "debt" ? "دين" : tx.type === "payment" ? "دفع" : "تسوية")}</td>
        <td style="color:${tx.type === "debt" ? "#e74c3c" : "#27ae60"}">${tx.type === "debt" ? "+" : tx.type === "payment" ? "-" : "="} ${fmtNum(tx.amount)}</td>
        <td>${tx.type === "debt" ? "دين" : tx.type === "payment" ? "دفع" : "تسوية"}</td>
      </tr>`).join("");
    const win = window.open("", "_blank");
    win.document.write(`<!DOCTYPE html><html dir="rtl"><head>
      <meta charset="utf-8"><title>كشف حساب - ${acc.name}</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap" rel="stylesheet">
      <style>
        body{font-family:Cairo,sans-serif;padding:30px;direction:rtl;color:#333}
        h1{color:#1a1a2e;border-bottom:3px solid #e94560;padding-bottom:10px}
        .info{background:#f8f8f8;padding:15px;border-radius:10px;margin:15px 0}
        table{width:100%;border-collapse:collapse;margin-top:20px}
        th{background:#1a1a2e;color:white;padding:12px;text-align:right}
        td{padding:10px;border-bottom:1px solid #eee}
        .balance{font-size:20px;font-weight:700;margin:15px 0;color:${(acc.balance||0)>0?"#e74c3c":"#27ae60"}}
      </style></head><body>
      <h1>📋 كشف حساب - ${acc.name}</h1>
      <div class="info">
        <p><b>الاسم:</b> ${acc.name}</p>
        ${acc.phone ? `<p><b>التليفون:</b> ${acc.phone}</p>` : ""}
        ${acc.notes ? `<p><b>ملاحظات:</b> ${acc.notes}</p>` : ""}
        <p><b>تاريخ الكشف:</b> ${new Date().toLocaleDateString("ar-EG")}</p>
      </div>
      <div class="balance">الرصيد الحالي: ${fmtNum(Math.abs(acc.balance||0))} ${currency.symbol} — ${(acc.balance||0)>0?"مدين":"دائن"}</div>
      <table><thead><tr><th>التاريخ</th><th>البيان</th><th>المبلغ</th><th>النوع</th></tr></thead>
      <tbody>${txRows}</tbody></table>
      <script>window.print()</script></body></html>`);
  };

  const printAllReport = () => {
    const rows = accounts.map((a) => `<tr>
      <td>${a.name}</td><td>${a.phone||"-"}</td>
      <td style="color:${(a.balance||0)>0?"#e74c3c":"#27ae60"}">${fmtNum(Math.abs(a.balance||0))} ${currency.symbol}</td>
      <td>${(a.balance||0)>0?"🔴 مدين":(a.balance||0)<0?"🟢 دائن":"✅ متوازن"}</td>
    </tr>`).join("");
    const win = window.open("", "_blank");
    win.document.write(`<!DOCTYPE html><html dir="rtl"><head>
      <meta charset="utf-8"><title>تقرير ASMAYS</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap" rel="stylesheet">
      <style>body{font-family:Cairo,sans-serif;padding:30px}
      h1{color:#1a1a2e;border-bottom:3px solid #e94560;padding-bottom:10px}
      .summary{display:flex;gap:15px;margin:20px 0;flex-wrap:wrap}
      .box{background:#f0f0f0;padding:15px;border-radius:10px;flex:1;min-width:120px;text-align:center}
      .box h3{margin:0;font-size:20px;color:#e94560}.box p{margin:4px 0;color:#666;font-size:13px}
      table{width:100%;border-collapse:collapse}
      th{background:#1a1a2e;color:white;padding:12px;text-align:right}
      td{padding:10px;border-bottom:1px solid #eee}</style></head><body>
      <h1>📊 تقرير ASMAYS الشامل</h1>
      <p>تاريخ: ${new Date().toLocaleDateString("ar-EG")}</p>
      <div class="summary">
        <div class="box"><h3>${fmtNum(totalDebt)}</h3><p>إجمالي الديون</p><p>${currency.symbol}</p></div>
        <div class="box"><h3>${fmtNum(totalCredit)}</h3><p>إجمالي الدائنين</p><p>${currency.symbol}</p></div>
        <div class="box"><h3>${accounts.length}</h3><p>عدد الحسابات</p></div>
      </div>
      <table><thead><tr><th>الاسم</th><th>التليفون</th><th>الرصيد</th><th>الحالة</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <script>window.print()</script></body></html>`);
  };

  // ====== SHARE ======
  const shareAccount = (acc) => {
    const txt = `📋 كشف حساب - ${acc.name}\nالرصيد: ${fmtNum(Math.abs(acc.balance||0))} ${currency.symbol} ${(acc.balance||0)>0?"(مدين)":"(دائن)"}\n\nعبر تطبيق ASMAYS`;
    if (navigator.share) navigator.share({ title: `كشف ${acc.name}`, text: txt });
    else { navigator.clipboard.writeText(txt); showToast("تم نسخ الكشف ✅"); }
  };

  const openDetail = (acc) => { setSelectedAccount(acc); setPage("detail"); };

  // ====== CURRENCY SAVE ======
  const saveCurrency = (c) => {
    setCurrency(c);
    localStorage.setItem("asmays_currency", JSON.stringify(c));
    setShowSettings(false);
    showToast(`تم اختيار ${c.name} ✅`);
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="loader"></div>
      <div className="logo-text">ASMAYS</div>
      <p>جاري التحميل...</p>
    </div>
  );

  return (
    <div className="app">
      <Toast toast={toast} />

      {/* HEADER */}
      <header className="header">
        <div className="header-inner">
          {page !== "home" ? (
            <button className="btn-back" onClick={() => setPage("home")}>← رجوع</button>
          ) : (
            <button className="btn-icon" onClick={() => setShowSettings(true)}>⚙️</button>
          )}
          <div className="logo">
            <span className="logo-text">ASMAYS</span>
            <span className="logo-sub">{currency.symbol} • إدارة الحسابات</span>
          </div>
          <div className="header-actions">
            {page === "home" && (
              <button className="btn-icon" onClick={printAllReport}>🖨️</button>
            )}
            {page === "detail" && selectedAccount && (
              <>
                <button className="btn-icon" onClick={() => shareAccount(selectedAccount)}>📤</button>
                <button className="btn-icon" onClick={() => printAccount(selectedAccount)}>🖨️</button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ===== HOME PAGE ===== */}
      {page === "home" && (
        <div className="page">
          {/* Stats */}
          <div className="stats-grid">
            <div className="stat-card red">
              <div className="stat-icon">🔴</div>
              <div className="stat-label">إجمالي الديون</div>
              <div className="stat-value">{fmtNum(totalDebt)}</div>
              <div className="stat-curr">{currency.symbol}</div>
            </div>
            <div className="stat-card green">
              <div className="stat-icon">🟢</div>
              <div className="stat-label">إجمالي الدائنين</div>
              <div className="stat-value">{fmtNum(totalCredit)}</div>
              <div className="stat-curr">{currency.symbol}</div>
            </div>
          </div>
          <div className={`net-balance ${netBalance > 0 ? "debt" : netBalance < 0 ? "credit" : "zero"}`}>
            <span>صافي الرصيد:</span>
            <span className="net-amount">{fmtNum(Math.abs(netBalance))} {currency.symbol}</span>
            <span className="net-badge">{netBalance > 0 ? "مدين" : netBalance < 0 ? "دائن" : "متوازن"}</span>
          </div>

          {/* Search + Filter */}
          <div className="search-bar">
            <span className="search-icon">🔍</span>
            <input
              className="search-input"
              placeholder="ابحث بالاسم أو التليفون..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && <button className="search-clear" onClick={() => setSearch("")}>✕</button>}
          </div>

          <div className="filter-tabs">
            {[
              { key: "all", label: "الكل" },
              { key: "debt", label: "🔴 مدينين" },
              { key: "credit", label: "🟢 دائنين" },
              { key: "zero", label: "✅ متوازن" },
            ].map((f) => (
              <button key={f.key} className={`filter-tab ${filterType === f.key ? "active" : ""}`}
                onClick={() => setFilterType(f.key)}>
                {f.label}
              </button>
            ))}
          </div>

          {/* Add + Count */}
          <div className="section-header">
            <h2>{filteredAccounts.length} حساب</h2>
            <button className="btn-primary" onClick={() => { setAccForm({ name: "", phone: "", notes: "" }); setShowAddAccount(true); }}>
              ＋ حساب جديد
            </button>
          </div>

          {/* Accounts */}
          {filteredAccounts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">{search ? "🔍" : "📂"}</div>
              <p>{search ? "لا توجد نتائج" : "لا يوجد حسابات بعد"}</p>
              {!search && <button className="btn-primary" onClick={() => setShowAddAccount(true)}>أضف أول حساب</button>}
            </div>
          ) : (
            <div className="accounts-list">
              {filteredAccounts.map((acc) => (
                <div key={acc.id} className="account-card" onClick={() => openDetail(acc)}>
                  <div className={`acc-avatar ${(acc.balance||0) > 0 ? "red" : (acc.balance||0) < 0 ? "green" : "gray"}`}>
                    {acc.name[0]}
                  </div>
                  <div className="acc-info">
                    <div className="acc-name">{acc.name}</div>
                    {acc.phone && <div className="acc-phone">📞 {acc.phone}</div>}
                    <div className="acc-tx-count">{(acc.transactions||[]).length} حركة</div>
                  </div>
                  <div className={`acc-balance ${(acc.balance||0) > 0 ? "debt" : (acc.balance||0) < 0 ? "credit" : "zero"}`}>
                    <div className="balance-amount">{fmtNum(Math.abs(acc.balance||0))}</div>
                    <div className="balance-curr">{currency.symbol}</div>
                    <div className="balance-label">
                      {(acc.balance||0) > 0 ? "مدين" : (acc.balance||0) < 0 ? "دائن" : "متوازن"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== DETAIL PAGE ===== */}
      {page === "detail" && selectedAccount && (
        <div className="page">
          {/* Account Header */}
          <div className="detail-header">
            <div className={`detail-avatar ${(selectedAccount.balance||0) > 0 ? "red" : (selectedAccount.balance||0) < 0 ? "green" : "gray"}`}>
              {selectedAccount.name[0]}
            </div>
            <div className="detail-info">
              <h2>{selectedAccount.name}</h2>
              {selectedAccount.phone && <p>📞 {selectedAccount.phone}</p>}
              {selectedAccount.notes && <p>📝 {selectedAccount.notes}</p>}
            </div>
            <div className="detail-actions">
              <button className="btn-sm btn-edit" onClick={() => {
                setAccForm({ name: selectedAccount.name, phone: selectedAccount.phone||"", notes: selectedAccount.notes||"" });
                setEditingAccount(selectedAccount);
                setShowEditAccount(true);
              }}>✏️ تعديل</button>
              <button className="btn-sm btn-danger" onClick={() => deleteAccount(selectedAccount.id)}>🗑 حذف</button>
            </div>
          </div>

          {/* Balance Card */}
          <div className={`balance-card ${(selectedAccount.balance||0) > 0 ? "debt" : (selectedAccount.balance||0) < 0 ? "credit" : "zero"}`}>
            <div className="bc-label">الرصيد الحالي</div>
            <div className="bc-amount">{fmtNum(Math.abs(selectedAccount.balance||0))}</div>
            <div className="bc-curr">{currency.symbol}</div>
            <div className="bc-status">
              {(selectedAccount.balance||0) > 0 ? "🔴 مدين عليه" : (selectedAccount.balance||0) < 0 ? "🟢 دائن له" : "✅ الحساب متوازن"}
            </div>
            {(selectedAccount.balance||0) !== 0 && (
              <button className="btn-settle" onClick={() => settleAccount(selectedAccount)}>⚖️ تسوية الحساب</button>
            )}
          </div>

          {/* Quick stats */}
          <div className="tx-stats">
            <div className="tx-stat">
              <div className="tx-stat-val red">{fmtNum((selectedAccount.transactions||[]).filter(t=>t.type==="debt").reduce((s,t)=>s+t.amount,0))}</div>
              <div className="tx-stat-label">إجمالي الديون</div>
            </div>
            <div className="tx-stat">
              <div className="tx-stat-val green">{fmtNum((selectedAccount.transactions||[]).filter(t=>t.type==="payment").reduce((s,t)=>s+t.amount,0))}</div>
              <div className="tx-stat-label">إجمالي المدفوع</div>
            </div>
            <div className="tx-stat">
              <div className="tx-stat-val">{(selectedAccount.transactions||[]).length}</div>
              <div className="tx-stat-label">عدد الحركات</div>
            </div>
          </div>

          {/* Transactions */}
          <div className="section-header">
            <h3>حركات الحساب</h3>
            <button className="btn-primary" onClick={() => {
              setTxForm({ type: "debt", amount: "", desc: "", date: new Date().toISOString().split("T")[0] });
              setShowAddTx(true);
            }}>＋ حركة</button>
          </div>

          {(selectedAccount.transactions||[]).length === 0 ? (
            <div className="empty-state small"><p>لا يوجد حركات بعد</p></div>
          ) : (
            <div className="tx-list">
              {[...(selectedAccount.transactions||[])].reverse().map((tx) => (
                <div key={tx.id} className={`tx-item ${tx.type}`}>
                  <div className="tx-dot"></div>
                  <div className="tx-info">
                    <div className="tx-desc">{tx.desc || (tx.type==="debt"?"دين":tx.type==="payment"?"دفع":"تسوية")}</div>
                    <div className="tx-date">📅 {tx.date}</div>
                  </div>
                  <div className="tx-right">
                    <div className={`tx-amount ${tx.type}`}>
                      {tx.type==="debt"?"+":tx.type==="payment"?"-":"="} {fmtNum(tx.amount)}
                      <span className="tx-curr"> {currency.symbol}</span>
                    </div>
                    <button className="btn-del-tx" onClick={() => deleteTransaction(selectedAccount, tx.id)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== MODALS ===== */}

      {/* Add Account */}
      <Modal show={showAddAccount} onClose={() => setShowAddAccount(false)} title="➕ إضافة حساب جديد">
        <div className="form-group">
          <label>الاسم *</label>
          <input className="form-input" placeholder="اسم الشخص أو الجهة" value={accForm.name}
            onChange={(e) => setAccForm({...accForm, name: e.target.value})} />
        </div>
        <div className="form-group">
          <label>التليفون</label>
          <input className="form-input" placeholder="رقم التليفون" value={accForm.phone}
            onChange={(e) => setAccForm({...accForm, phone: e.target.value})} />
        </div>
        <div className="form-group">
          <label>ملاحظات</label>
          <textarea className="form-input" placeholder="ملاحظات اختيارية" rows={3} value={accForm.notes}
            onChange={(e) => setAccForm({...accForm, notes: e.target.value})} />
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={() => setShowAddAccount(false)}>إلغاء</button>
          <button className="btn-primary" onClick={addAccount}>إضافة</button>
        </div>
      </Modal>

      {/* Edit Account */}
      <Modal show={showEditAccount} onClose={() => setShowEditAccount(false)} title="✏️ تعديل الحساب">
        <div className="form-group">
          <label>الاسم *</label>
          <input className="form-input" value={accForm.name}
            onChange={(e) => setAccForm({...accForm, name: e.target.value})} />
        </div>
        <div className="form-group">
          <label>التليفون</label>
          <input className="form-input" value={accForm.phone}
            onChange={(e) => setAccForm({...accForm, phone: e.target.value})} />
        </div>
        <div className="form-group">
          <label>ملاحظات</label>
          <textarea className="form-input" rows={3} value={accForm.notes}
            onChange={(e) => setAccForm({...accForm, notes: e.target.value})} />
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={() => setShowEditAccount(false)}>إلغاء</button>
          <button className="btn-primary" onClick={saveEditAccount}>حفظ</button>
        </div>
      </Modal>

      {/* Add Transaction */}
      <Modal show={showAddTx} onClose={() => setShowAddTx(false)} title="➕ إضافة حركة">
        <div className="tx-type-toggle">
          <button className={`toggle-btn ${txForm.type==="debt"?"active-red":""}`}
            onClick={() => setTxForm({...txForm, type:"debt"})}>
            🔴 دين عليه
          </button>
          <button className={`toggle-btn ${txForm.type==="payment"?"active-green":""}`}
            onClick={() => setTxForm({...txForm, type:"payment"})}>
            🟢 دفع ليه
          </button>
        </div>
        <div className="form-group">
          <label>المبلغ * ({currency.symbol})</label>
          <input className="form-input big-input" type="number" placeholder="0.00"
            value={txForm.amount} onChange={(e) => setTxForm({...txForm, amount: e.target.value})} />
        </div>
        <div className="form-group">
          <label>البيان</label>
          <input className="form-input" placeholder="وصف الحركة" value={txForm.desc}
            onChange={(e) => setTxForm({...txForm, desc: e.target.value})} />
        </div>
        <div className="form-group">
          <label>التاريخ</label>
          <input className="form-input" type="date" value={txForm.date}
            onChange={(e) => setTxForm({...txForm, date: e.target.value})} />
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={() => setShowAddTx(false)}>إلغاء</button>
          <button className="btn-primary" onClick={addTransaction}>إضافة</button>
        </div>
      </Modal>

      {/* Settings */}
      <Modal show={showSettings} onClose={() => setShowSettings(false)} title="⚙️ الإعدادات">
        <div className="settings-section">
          <h4>العملة</h4>
          <div className="currency-list">
            {CURRENCIES.map((c) => (
              <button key={c.code} className={`currency-btn ${currency.code === c.code ? "active" : ""}`}
                onClick={() => saveCurrency(c)}>
                <span className="curr-symbol">{c.symbol}</span>
                <span className="curr-name">{c.name}</span>
                {currency.code === c.code && <span className="curr-check">✓</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-section">
          <h4>إحصائيات</h4>
          <div className="settings-info">
            <div className="settings-row"><span>عدد الحسابات</span><span>{accounts.length}</span></div>
            <div className="settings-row"><span>إجمالي الحركات</span><span>{accounts.reduce((s,a)=>s+(a.transactions||[]).length,0)}</span></div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
