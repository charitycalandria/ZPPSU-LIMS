import { auth, db } from "./firebase-config.js";
import {
    onAuthStateChanged,
    signOut,
    sendPasswordResetEmail,
    EmailAuthProvider,
    reauthenticateWithCredential,
    updateEmail
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
    doc,
    getDoc,
    setDoc,
    collection,
    query,
    where,
    getDocs,
    addDoc,
    onSnapshot,
    Timestamp,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const LOGIN_URL = "../index.php";
const LOGOUT_URL = "../../backend/api/logout.php";

const navUserName = document.getElementById("navUserName");
const navUserMeta = document.getElementById("navUserMeta");
const navButtons = document.querySelectorAll(".nav-item-btn[data-view]");
const viewPanes = document.querySelectorAll(".view-pane");
const logoutBtn = document.getElementById("logoutBtn");
const backToDashboardBtn = document.getElementById("backToDashboardBtn");

const popupModal = document.getElementById("popupModal");
const popupCard = document.getElementById("popupCard");
const popupBadge = document.getElementById("popupBadge");
const popupTitle = document.getElementById("popupTitle");
const popupMessage = document.getElementById("popupMessage");
const popupActions = document.getElementById("popupActions");

const settingsAlert = document.getElementById("settingsAlert");
const accFullName = document.getElementById("accFullName");
const accEmail = document.getElementById("accEmail");
const accIdNumber = document.getElementById("accIdNumber");
const accRole = document.getElementById("accRole");
const accDepartment = document.getElementById("accDepartment");
const accProgram = document.getElementById("accProgram");

const changePasswordForm = document.getElementById("changePasswordForm");
const resetEmailInput = document.getElementById("resetEmailInput");
const changePasswordBtn = document.getElementById("changePasswordBtn");

const changeEmailForm = document.getElementById("changeEmailForm");
const currentPasswordForEmail = document.getElementById("currentPasswordForEmail");
const newEmailInput = document.getElementById("newEmailInput");
const changeEmailBtn = document.getElementById("changeEmailBtn");

const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const searchResultsPanel = document.getElementById("searchResultsPanel");
const searchResultsLabel = document.getElementById("searchResultsLabel");
const searchResultsCount = document.getElementById("searchResultsCount");
const searchResultsList = document.getElementById("searchResultsList");
const loansTbody = document.getElementById("loansTbody");
const historyTbody = document.getElementById("historyTbody");
const compactReservationsList = document.getElementById("compactReservationsList");

const statOnLoan = document.getElementById("statOnLoan");
const statDueTomorrow = document.getElementById("statDueTomorrow");
const statOverdue = document.getElementById("statOverdue");
const statReturned = document.getElementById("statReturned");

let currentUser = null;
let currentProfile = {};
let rawLoansData = [];
let rawReservationsData = [];
let activeLoansList = [];
let returnedLoansList = [];
let allBooks = [];
let myReservations = [];
let expandedReservationIds = new Set();
let currentSearchMatches = [];

let unsubscribeLoans = null;
let unsubscribeReservations = null;
let initialResLoaded = false;
const knownResStatusMap = new Map();

function esc(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function switchView(viewId) {
    navButtons.forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-view") === viewId);
    });
    viewPanes.forEach((pane) => {
        pane.classList.toggle("active", pane.id === viewId);
    });
    if (viewId === "viewSettings") {
        populateAccountDetails();
    }
}

navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-view");
        if (target) switchView(target);
    });
});

backToDashboardBtn?.addEventListener("click", () => switchView("viewDashboard"));

function closePopup() {
    if (document.activeElement && popupModal?.contains(document.activeElement)) {
        document.activeElement.blur();
    }
    popupModal?.classList.remove("open");
    popupModal?.setAttribute("aria-hidden", "true");
}

function showPopupNotification({ type = "success", title = "Notification", message = "" }) {
    if (!popupModal || !popupCard || !popupBadge || !popupTitle || !popupMessage || !popupActions) return;
    popupCard.classList.remove("success", "warn", "info");
    popupCard.classList.add(type);
    popupBadge.textContent = type === "success" ? "✓" : type === "warn" ? "!" : "i";
    popupTitle.textContent = title;
    popupMessage.textContent = message;
    popupActions.innerHTML = `<button type="button" class="btn-reserve" id="popupConfirmOkBtn">OK</button>`;
    popupModal.classList.add("open");
    popupModal.setAttribute("aria-hidden", "false");

    document.getElementById("popupConfirmOkBtn")?.addEventListener("click", closePopup);
}

popupModal?.addEventListener("click", (e) => {
    if (e.target === popupModal) closePopup();
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && popupModal?.classList.contains("open")) {
        closePopup();
    }
});

function showSettingsAlert(type, msg) {
    if (!settingsAlert) return;
    const cls = type === "ok" ? "alert-ok" : "alert-err";
    settingsAlert.innerHTML = `<div class="${cls}">${esc(msg)}</div>`;
}

function getActiveEmail() {
    return String(currentUser?.email || currentProfile.email || currentProfile.gmail_address || "").trim();
}

function populateAccountDetails() {
    const addr = getActiveEmail() || "-";
    const programVal = currentProfile.program || currentProfile.course || currentProfile.course_name || "-";
    if (accFullName) accFullName.textContent = currentProfile.full_name || "-";
    if (accEmail) accEmail.textContent = addr;
    if (accIdNumber) accIdNumber.textContent = currentProfile.id_number || "-";
    if (accRole) accRole.textContent = String(currentProfile.role || "student").toUpperCase();
    if (accDepartment) accDepartment.textContent = currentProfile.department || "-";
    if (accProgram) accProgram.textContent = programVal;
    if (resetEmailInput) resetEmailInput.value = addr === "-" ? "" : addr;
}

changePasswordForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const addr = String(resetEmailInput?.value || "").trim().toLowerCase();
    if (!addr) {
        showSettingsAlert("err", "Please enter your email address.");
        return;
    }

    changePasswordBtn.disabled = true;
    changePasswordBtn.textContent = "Sending...";
    try {
        const actionCodeSettings = {
            url: `${window.location.origin}/ZPPSU-LIMS/frontend/index.php`,
            handleCodeInApp: false
        };
        await sendPasswordResetEmail(auth, addr, actionCodeSettings);
        showSettingsAlert("ok", `Password reset link sent to ${addr}. Check your Inbox and Spam/Junk folder.`);
    } catch (err) {
        console.error("Password reset error:", err);
        const code = err?.code || "";
        if (code === "auth/user-not-found") {
            showSettingsAlert("err", "No Firebase Authentication account found for this email.");
        } else if (code === "auth/too-many-requests") {
            showSettingsAlert("err", "Too many requests. Please wait a few minutes and try again.");
        } else {
            showSettingsAlert("err", err.message || "Unable to send password reset email.");
        }
    } finally {
        changePasswordBtn.disabled = false;
        changePasswordBtn.textContent = "Send Password Reset Link";
    }
});

changeEmailForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser || !currentUser.email) {
        showSettingsAlert("err", "No active authenticated session found. Please log in again.");
        return;
    }

    const currentPass = String(currentPasswordForEmail?.value || "");
    const nextEmail = String(newEmailInput?.value || "").trim().toLowerCase();

    if (!currentPass) {
        showSettingsAlert("err", "Please enter your current password to verify your identity.");
        return;
    }
    if (!nextEmail || nextEmail === currentUser.email.toLowerCase()) {
        showSettingsAlert("err", "Please enter a different valid new email address.");
        return;
    }

    changeEmailBtn.disabled = true;
    changeEmailBtn.textContent = "Verifying & Updating...";

    try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPass);
        await reauthenticateWithCredential(currentUser, credential);
        await updateEmail(currentUser, nextEmail);

        await setDoc(
            doc(db, "users", currentUser.uid),
            { email: nextEmail },
            { merge: true }
        );

        currentProfile.email = nextEmail;
        populateAccountDetails();
        if (currentPasswordForEmail) currentPasswordForEmail.value = "";
        if (newEmailInput) newEmailInput.value = "";

        showSettingsAlert("ok", `Email address updated to ${nextEmail}. Use this email for future sign-ins.`);
    } catch (err) {
        console.error("Change email error:", err);
        const code = err?.code || "";
        if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
            showSettingsAlert("err", "Incorrect current password. Please try again.");
        } else if (code === "auth/email-already-in-use") {
            showSettingsAlert("err", "That new email address is already registered to another account.");
        } else if (code === "auth/invalid-email") {
            showSettingsAlert("err", "Please enter a valid new email address.");
        } else if (code === "auth/requires-recent-login") {
            showSettingsAlert("err", "Session verification expired. Please log out and log back in, then try again.");
        } else {
            showSettingsAlert("err", err.message || "Unable to update email address.");
        }
    } finally {
        changeEmailBtn.disabled = false;
        changeEmailBtn.textContent = "Update Email Address";
    }
});

logoutBtn?.addEventListener("click", async () => {
    if (unsubscribeLoans) unsubscribeLoans();
    if (unsubscribeReservations) unsubscribeReservations();
    await signOut(auth);
    window.location.replace(LOGOUT_URL);
});

function formatDateISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function parseDateSafe(val) {
    if (!val) return null;
    if (typeof val?.toDate === "function") {
        const dt = val.toDate();
        return Number.isNaN(dt.getTime()) ? null : dt;
    }
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        const [y, m, d] = val.trim().split("-").map(Number);
        const dt = new Date(y, m - 1, d, 23, 59, 59, 999);
        return Number.isNaN(dt.getTime()) ? null : dt;
    }
    const dt = new Date(val);
    return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatDisplayDate(val) {
    const dt = parseDateSafe(val);
    if (!dt) return val ? String(val) : "-";
    return dt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

function resolveLoanStatus(item) {
    const rawStatus = String(item.status || "borrowed").trim().toLowerCase();
    if (rawStatus === "returned") {
        return { key: "returned", label: "Returned", cssClass: "status-returned", isDueTomorrow: false };
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const tomorrow = new Date(startOfToday);
    tomorrow.setDate(startOfToday.getDate() + 1);
    const tomorrowStr = formatDateISO(tomorrow);

    const dueDate = parseDateSafe(item.due_date);
    let isOverdue = rawStatus === "overdue";
    let isDueTomorrow = false;

    if (dueDate) {
        const dueDayStr = formatDateISO(dueDate);
        const endOfDueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate(), 23, 59, 59, 999);
        if (endOfDueDay < startOfToday) {
            isOverdue = true;
        } else if (dueDayStr === tomorrowStr) {
            isDueTomorrow = true;
        }
    }

    if (isOverdue) {
        return { key: "overdue", label: "Overdue", cssClass: "status-overdue", isDueTomorrow: false };
    }
    if (isDueTomorrow || rawStatus === "due") {
        return { key: "due", label: "Due", cssClass: "status-due", isDueTomorrow: isDueTomorrow };
    }
    return { key: "borrowed", label: "Borrowed", cssClass: "status-borrowed", isDueTomorrow: false };
}

function normalizeResStatus(statusVal) {
    return String(statusVal || "pending").trim().toLowerCase();
}

function isApprovedStatus(st) {
    return st === "approved" || st === "ready_to_pickup" || st === "ready to pickup";
}

function isPickedUpStatus(st) {
    return st === "picked_up" || st === "picked up" || st === "borrowed";
}

function isUnavailableStatus(st) {
    return st === "unavailable" || st === "out_of_stock" || st === "no_copy" || st === "disapproved" || st === "declined";
}

function isPickedUpReservation(res) {
    return isPickedUpStatus(normalizeResStatus(res?.status));
}

function isCancelledReservation(res) {
    const st = normalizeResStatus(res?.status);
    return st === "cancelled" || st === "canceled";
}

function isActiveBorrowerReservation(res) {
    return !isPickedUpReservation(res) && !isCancelledReservation(res);
}

function getReservationForBook(bookId) {
    return myReservations.find((r) => {
        if (r.book_id !== bookId || !isActiveBorrowerReservation(r)) return false;
        return !isUnavailableStatus(normalizeResStatus(r.status));
    }) || null;
}

function getPickupReadinessInfo(statusText, customReason = "") {
    const low = normalizeResStatus(statusText);
    if (isApprovedStatus(low)) {
        return {
            cls: "res-approved",
            badgeText: "Ready to Pickup",
            pickupLabel: "Available to Pick Up",
            guideText: "Approved and ready to claim at the Learning Commons Center counter."
        };
    }
    if (isUnavailableStatus(low)) {
        return {
            cls: "res-rejected",
            badgeText: "Unavailable",
            pickupLabel: "Requested Pick Up",
            guideText: customReason || "Unavailable — no copy is currently available because another borrower reserved or checked out the copy."
        };
    }
    if (low === "rejected" || low === "cancelled") {
        return {
            cls: "res-rejected",
            badgeText: low.charAt(0).toUpperCase() + low.slice(1),
            pickupLabel: "Requested Pick Up",
            guideText: "Not available for pickup."
        };
    }
    return {
        cls: "res-pending",
        badgeText: "Pending",
        pickupLabel: "Available to Pick Up Date",
        guideText: "Pending admin approval before pickup."
    };
}

function renderActiveLoans(items) {
    if (!loansTbody) return;
    if (!items.length) {
        loansTbody.innerHTML = `<tr><td colspan="5">No active borrowed books right now.</td></tr>`;
        return;
    }

    const sorted = [...items].sort((a, b) => {
        const sa = resolveLoanStatus(a).key === "overdue" ? 0 : 1;
        const sb = resolveLoanStatus(b).key === "overdue" ? 0 : 1;
        return sa - sb;
    });

    loansTbody.innerHTML = sorted.map((item) => {
        const st = resolveLoanStatus(item);
        const title = item.title || item.book_title || "-";
        const rowClass = st.key === "overdue" ? "overdue-row" : "";

        return `
            <tr class="${rowClass}">
                <td data-label="Accession No.">${esc(item.accession_no || "-")}</td>
                <td data-label="Title"><strong>${esc(title)}</strong></td>
                <td data-label="Borrowed">${esc(formatDisplayDate(item.borrowed_date || item.picked_up_at))}</td>
                <td data-label="Due date">${esc(formatDisplayDate(item.due_date))}</td>
                <td data-label="Status"><span class="${st.cssClass}">${esc(st.label)}</span></td>
            </tr>
        `;
    }).join("");
}

function renderHistoryLoans(items) {
    if (!historyTbody) return;
    if (!items.length) {
        historyTbody.innerHTML = `<tr><td colspan="6">No returned books in your history yet.</td></tr>`;
        return;
    }

    const sorted = [...items].sort((a, b) => {
        const da = parseDateSafe(a.returned_date || a.returned_at || a.due_date || a.borrowed_date)?.getTime() || 0;
        const db = parseDateSafe(b.returned_date || b.returned_at || b.due_date || b.borrowed_date)?.getTime() || 0;
        return db - da;
    });

    historyTbody.innerHTML = sorted.map((item) => {
        const title = item.title || item.book_title || "-";
        const returnedVal = item.returned_date || item.returned_at || item.updated_at || null;

        return `
            <tr>
                <td data-label="Accession No.">${esc(item.accession_no || "-")}</td>
                <td data-label="Title"><strong>${esc(title)}</strong></td>
                <td data-label="Borrowed">${esc(formatDisplayDate(item.borrowed_date || item.picked_up_at))}</td>
                <td data-label="Due Date">${esc(formatDisplayDate(item.due_date))}</td>
                <td data-label="Returned Date">${esc(formatDisplayDate(returnedVal))}</td>
                <td data-label="Status"><span class="status-returned">Returned</span></td>
            </tr>
        `;
    }).join("");
}

function renderCompactReservations(items) {
    if (!compactReservationsList) return;
    const activeReservations = items.filter(isActiveBorrowerReservation);

    if (!activeReservations.length) {
        compactReservationsList.innerHTML = `<div style="font-size:12px; color:#6b7280;">No active reservations. Picked-up books appear in My Active Loans.</div>`;
        return;
    }

    compactReservationsList.innerHTML = activeReservations.map((res, i) => {
        const info = getPickupReadinessInfo(res.status, res.status_reason);
        const title = res.title || res.book_title || "Untitled";
        const availableDate = res.available_to_pickup_date || res.pickup_date;
        const key = String(res.id || i);
        const isExpanded = expandedReservationIds.has(key);

        return `
            <div class="compact-res-item ${isExpanded ? "expanded" : ""}" id="compactResItem_${i}">
                <button type="button" class="compact-res-trigger" data-idx="${i}" data-key="${esc(key)}" aria-expanded="${isExpanded ? "true" : "false"}">
                    <span class="compact-res-left">
                        <span class="compact-res-caret">${isExpanded ? "▾" : "▸"}</span>
                        <span class="compact-res-title">${esc(title)}</span>
                    </span>
                    <span class="res-badge ${info.cls}">${esc(info.badgeText)}</span>
                </button>
                <div class="compact-res-details">
                    <div><strong>${esc(info.pickupLabel)}:</strong> ${esc(formatDisplayDate(availableDate))}</div>
                    <div><strong>Accession No.:</strong> ${esc(res.accession_no || "-")}</div>
                    <div style="margin-top:4px; color:#4b5563;">${esc(info.guideText)}</div>
                </div>
            </div>
        `;
    }).join("");

    compactReservationsList.querySelectorAll(".compact-res-trigger").forEach((btn) => {
        btn.addEventListener("click", () => {
            const idx = btn.getAttribute("data-idx");
            const key = String(btn.getAttribute("data-key") || idx);
            const card = document.getElementById(`compactResItem_${idx}`);
            const caret = btn.querySelector(".compact-res-caret");
            if (!card) return;

            const nowExpanded = card.classList.toggle("expanded");
            if (nowExpanded) {
                expandedReservationIds.add(key);
            } else {
                expandedReservationIds.delete(key);
            }
            btn.setAttribute("aria-expanded", nowExpanded ? "true" : "false");
            if (caret) caret.textContent = nowExpanded ? "▾" : "▸";
        });
    });
}

function updateStats(items) {
    let onLoan = 0;
    let dueTomorrow = 0;
    let overdue = 0;
    let returned = 0;

    for (const item of items) {
        const st = resolveLoanStatus(item);
        if (st.key === "returned") {
            returned++;
        } else {
            onLoan++;
            if (st.key === "overdue") {
                overdue++;
            }
            if (st.isDueTomorrow) {
                dueTomorrow++;
            }
        }
    }

    if (statOnLoan) statOnLoan.textContent = String(onLoan);
    if (statDueTomorrow) statDueTomorrow.textContent = String(dueTomorrow);
    if (statOverdue) statOverdue.textContent = String(overdue);
    if (statReturned) statReturned.textContent = String(returned);
}

function syncLoansAndReservationsUI() {
    const existingLoanResIds = new Set(
        rawLoansData.map((l) => l.reservation_id).filter(Boolean)
    );

    const movedFromReservations = rawReservationsData
        .filter((r) => isPickedUpReservation(r) && !existingLoanResIds.has(r.id))
        .map((r) => ({
            id: `res_${r.id}`,
            reservation_id: r.id,
            user_id: r.user_id,
            accession_no: r.accession_no || "-",
            title: r.title || r.book_title || "Untitled",
            borrowed_date: r.picked_up_at || r.pickup_date || new Date(),
            due_date: r.due_date || null,
            status: "borrowed"
        }));

    const combinedLoans = [...rawLoansData, ...movedFromReservations];

    activeLoansList = combinedLoans.filter((item) => resolveLoanStatus(item).key !== "returned");
    returnedLoansList = combinedLoans.filter((item) => resolveLoanStatus(item).key === "returned");
    myReservations = rawReservationsData.filter(isActiveBorrowerReservation);

    updateStats(combinedLoans);
    renderHistoryLoans(returnedLoansList);
    applySearchFilter();
}

function renderSearchResults() {
    const q = String(searchInput?.value || "").trim();
    if (!q) {
        searchResultsPanel?.classList.remove("open");
        if (searchResultsList) searchResultsList.innerHTML = "";
        return;
    }

    const ql = q.toLowerCase();
    currentSearchMatches = allBooks.filter((book) => {
        const hay = `${book.title || ""} ${book.book_title || ""} ${book.subject || ""} ${book.author || ""} ${book.accession_no || ""}`.toLowerCase();
        return hay.includes(ql);
    });

    searchResultsPanel?.classList.add("open");
    if (searchResultsLabel) searchResultsLabel.textContent = `Search Results for "${q}"`;
    if (searchResultsCount) searchResultsCount.textContent = `${currentSearchMatches.length} found`;

    if (!searchResultsList) return;

    if (!currentSearchMatches.length) {
        searchResultsList.innerHTML = `<div style="font-size:13px; color:#4b5563;">No books matched your search.</div>`;
        return;
    }

    const defaultDate = formatDateISO(new Date());

    searchResultsList.innerHTML = currentSearchMatches.map((book, idx) => {
        const title = book.title || book.book_title || "Untitled";
        const copies = Number(book.available_copies ?? book.total_copies ?? 0);
        const rawSt = String(book.status || "available").toLowerCase();
        const isAvail = (rawSt === "available" || book.available === true) && copies > 0;
        const existingRes = getReservationForBook(book.id);

        let actionBlock = "";
        if (existingRes) {
            const info = getPickupReadinessInfo(existingRes.status, existingRes.status_reason);
            const pickupText = existingRes.pickup_date ? formatDisplayDate(existingRes.pickup_date) : "-";
            actionBlock = `
                <span class="res-badge ${info.cls}">${esc(info.badgeText)}</span>
                <span style="font-size:12px; color:#374151;">Pick up: <strong>${esc(pickupText)}</strong></span>
            `;
        } else if (isAvail) {
            actionBlock = `
                <label for="pickupDate_${idx}" style="font-size:11px; font-weight:700; color:#374151;">Pick up date:</label>
                <input type="date" class="pickup-input" id="pickupDate_${idx}" value="${esc(defaultDate)}" min="${esc(defaultDate)}">
                <button type="button" class="btn-reserve" data-idx="${idx}">Reserve</button>
            `;
        } else {
            actionBlock = `<span class="res-badge res-rejected">Unavailable</span>`;
        }

        return `
            <div class="result-card">
                <div>
                    <div class="result-title">${esc(title)}</div>
                    <div class="result-meta">
                        Author: <strong>${esc(book.author || "-")}</strong> •
                        Subject: <strong>${esc(book.subject || "General")}</strong> •
                        Acc No.: <strong>${esc(book.accession_no || "-")}</strong> •
                        <span class="${isAvail ? "status-returned" : "status-overdue"}">${isAvail ? `Available (${copies})` : "Unavailable"}</span>
                    </div>
                </div>
                <div class="result-actions">
                    ${actionBlock}
                </div>
            </div>
        `;
    }).join("");

    searchResultsList.querySelectorAll(".btn-reserve").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!currentUser) return;
            const idx = Number(btn.getAttribute("data-idx"));
            const book = currentSearchMatches[idx];
            if (!book) return;

            const dateEl = document.getElementById(`pickupDate_${idx}`);
            const pickupDateStr = String(dateEl?.value || "").trim();
            if (!pickupDateStr) {
                showPopupNotification({
                    type: "warn",
                    title: "Pickup Date Required",
                    message: "Please select a pickup date before reserving this book."
                });
                return;
            }

            const studentEmail = getActiveEmail();
            if (!studentEmail) {
                showPopupNotification({
                    type: "warn",
                    title: "Email Required",
                    message: "No email address is linked to your account for reservation reminders."
                });
                return;
            }

            const bookTitle = book.title || book.book_title || "Untitled";
            const pickupTimestamp = Timestamp.fromDate(new Date(`${pickupDateStr}T09:00:00`));

            btn.disabled = true;
            btn.textContent = "Reserving...";

            try {
                const docRef = await addDoc(collection(db, "reservations"), {
                    user_id: currentUser.uid,
                    full_name: String(currentProfile.full_name || studentEmail),
                    email: studentEmail,
                    department: String(currentProfile.department || "General"),
                    book_id: book.id,
                    title: bookTitle,
                    accession_no: book.accession_no || "",
                    pickup_date: pickupTimestamp,
                    status: "Pending",
                    created_at: serverTimestamp()
                });

                knownResStatusMap.set(docRef.id, "pending");

                showPopupNotification({
                    type: "success",
                    title: "Reservation Submitted!",
                    message: `"${bookTitle}" has been reserved for pickup on ${formatDisplayDate(pickupDateStr)} (Status: Pending).`
                });
            } catch (err) {
                console.error("Reserve error:", err);
                showPopupNotification({
                    type: "warn",
                    title: "Reservation Failed",
                    message: err.message || "Failed to save reservation. Please try again."
                });
                btn.disabled = false;
                btn.textContent = "Reserve";
            }
        });
    });
}

function applySearchFilter() {
    const q = String(searchInput?.value || "").trim().toLowerCase();
    if (!q) {
        renderActiveLoans(activeLoansList);
        renderCompactReservations(myReservations);
        renderSearchResults();
        return;
    }

    const filteredLoans = activeLoansList.filter((item) => {
        const stLabel = resolveLoanStatus(item).label.toLowerCase();
        const hay = `${item.title || ""} ${item.book_title || ""} ${item.subject || ""} ${item.author || ""} ${item.accession_no || ""} ${stLabel}`.toLowerCase();
        return hay.includes(q);
    });

    const filteredReservations = myReservations.filter((res) => {
        if (!isActiveBorrowerReservation(res)) return false;
        const hay = `${res.title || ""} ${res.book_title || ""} ${res.accession_no || ""} ${res.status || ""}`.toLowerCase();
        return hay.includes(q);
    });

    renderActiveLoans(filteredLoans);
    renderCompactReservations(filteredReservations);
    renderSearchResults();
}

searchForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    applySearchFilter();
});

searchInput?.addEventListener("input", () => {
    applySearchFilter();
});

clearSearchBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    renderActiveLoans(activeLoansList);
    renderCompactReservations(myReservations);
    renderSearchResults();
});

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.replace(LOGIN_URL);
        return;
    }

    currentUser = user;

    try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        currentProfile = userSnap.exists() ? userSnap.data() : {};
        if (navUserName) navUserName.textContent = currentProfile.full_name || user.email || "User";
        if (navUserMeta) {
            navUserMeta.textContent = `${String(currentProfile.role || "student").toUpperCase()}${currentProfile.id_number ? " • " + currentProfile.id_number : ""}`;
        }
        populateAccountDetails();

        const booksSnap = await getDocs(collection(db, "books"));
        allBooks = booksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        if (unsubscribeLoans) unsubscribeLoans();
        const loansQuery = query(collection(db, "loans"), where("user_id", "==", user.uid));
        unsubscribeLoans = onSnapshot(loansQuery, (snapshot) => {
            rawLoansData = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
            syncLoansAndReservationsUI();
        }, (err) => {
            console.error("Loans listener error:", err);
            if (loansTbody) {
                loansTbody.innerHTML = `<tr><td colspan="5">Unable to load loans right now.</td></tr>`;
            }
        });

        if (unsubscribeReservations) unsubscribeReservations();
        initialResLoaded = false;
        knownResStatusMap.clear();

        const resQuery = query(collection(db, "reservations"), where("user_id", "==", user.uid));
        unsubscribeReservations = onSnapshot(resQuery, (snapshot) => {
            rawReservationsData = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

            snapshot.docs.forEach((docSnap) => {
                const data = docSnap.data();
                const resId = docSnap.id;
                const newStatus = normalizeResStatus(data.status);
                const prevStatus = knownResStatusMap.get(resId);
                const bookTitle = data.title || data.book_title || "your reserved book";
                const pickupDate = formatDisplayDate(data.available_to_pickup_date || data.pickup_date);

                if (initialResLoaded && prevStatus !== undefined && prevStatus !== newStatus) {
                    if (!isApprovedStatus(prevStatus) && isApprovedStatus(newStatus)) {
                        expandedReservationIds.add(resId);
                        showPopupNotification({
                            type: "success",
                            title: "Reservation Approved — Ready to Pickup!",
                            message: `"${bookTitle}" has been approved by the admin and is ready for pickup (${pickupDate}) at the Learning Commons Center counter.`
                        });
                    } else if (!isPickedUpStatus(prevStatus) && isPickedUpStatus(newStatus)) {
                        showPopupNotification({
                            type: "info",
                            title: "Book Picked Up — Added to My Loans",
                            message: `"${bookTitle}" has been marked as picked up and moved to your My Active Loans list.`
                        });
                    } else if (!isUnavailableStatus(prevStatus) && isUnavailableStatus(newStatus)) {
                        expandedReservationIds.add(resId);
                        showPopupNotification({
                            type: "warn",
                            title: "Reservation Unavailable",
                            message: data.status_reason || `"${bookTitle}" is now Unavailable because no copies are currently available.`
                        });
                    } else if (newStatus === "rejected") {
                        showPopupNotification({
                            type: "warn",
                            title: "Reservation Rejected",
                            message: `Your reservation for "${bookTitle}" was declined by the admin. Please check with the Learning Commons desk.`
                        });
                    }
                } else if (!initialResLoaded && isUnavailableStatus(newStatus)) {
                    expandedReservationIds.add(resId);
                }

                knownResStatusMap.set(resId, newStatus);
            });

            initialResLoaded = true;
            syncLoansAndReservationsUI();
        }, (err) => {
            console.error("Reservations listener error:", err);
            if (compactReservationsList) {
                compactReservationsList.innerHTML = `<div style="font-size:12px; color:#dc2626;">Unable to load reservations right now.</div>`;
            }
        });

    } catch (err) {
        console.error(err);
        if (loansTbody) {
            loansTbody.innerHTML = `<tr><td colspan="5">Unable to load loans right now.</td></tr>`;
        }
        if (compactReservationsList) {
            compactReservationsList.innerHTML = `<div style="font-size:12px; color:#dc2626;">Unable to load reservations right now.</div>`;
        }
    }
});