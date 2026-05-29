import { apiFetch } from "./api.js";
import { loadI18n, toggleLang, t, getLang, formatBDT } from "./i18n.js";
import { BD_DISTRICTS } from "./data/districts.js";

const elApp = document.getElementById("app");
const elModalRoot = document.getElementById("modalRoot");
const elAuthBtn = document.getElementById("authBtn");
const elLangToggle = document.getElementById("langToggle");
const elAdminNav = document.getElementById("adminNav");
const elDoctorNav = document.getElementById("doctorNav");
const elOfflineBanner = document.getElementById("offlineBanner");

const state = {
  user: null,
  stats: null
};

function toast(msg, ms = 2600) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function showOfflineBanner(show) {
  elOfflineBanner.classList.toggle("hidden", !show);
}

async function safeApi(fn) {
  try {
    return await fn();
  } catch (e) {
    if (String(e.message || "") === "OFFLINE") {
      showOfflineBanner(true);
      toast("Please check your internet connection");
      return null;
    }
    toast(e.message || "Something went wrong");
    return null;
  }
}

function passwordStrength(pw) {
  const s = String(pw || "");
  let score = 0;
  if (s.length >= 8) score++;
  if (/[A-Z]/.test(s)) score++;
  if (/[0-9]/.test(s)) score++;
  if (/[^A-Za-z0-9]/.test(s)) score++;
  return score; // 0-4
}

function route() {
  const hash = location.hash || "#/";
  const [path, queryStr] = hash.slice(1).split("?");
  const query = Object.fromEntries(new URLSearchParams(queryStr || ""));
  return { path: path || "/", query };
}

function navTo(path) {
  location.hash = `#${path}`;
}

function postLoginRedirect() {
  if (!state.user) return navTo("/login");
  if (state.user.role === "doctor") return navTo("/doctor");
  if (isAdmin()) return navTo("/admin");
  return navTo("/my");
}

function isIndividualUser() {
  return state.user && state.user.role === "user" && !isAdmin();
}

function requireAuth() {
  if (!state.user) {
    navTo("/login");
    return false;
  }
  return true;
}

function isAdmin() {
  return state.user && state.user.email === "admin@shushthoai.com";
}

function isDoctor() {
  return state.user && state.user.role === "doctor";
}

function modal(html, { onClose } = {}) {
  elModalRoot.innerHTML = `
    <div class="modal">
      <div class="modal__head">
        <div class="modal__title">ShushthoAI</div>
        <button class="btn btn--ghost" id="closeModalBtn" type="button">✕</button>
      </div>
      <div class="modal__body">${html}</div>
    </div>
  `;
  elModalRoot.classList.remove("hidden");
  document.getElementById("closeModalBtn").onclick = () => closeModal(onClose);
  elModalRoot.onclick = (e) => {
    if (e.target === elModalRoot) closeModal(onClose);
  };
}

function closeModal(onClose) {
  elModalRoot.classList.add("hidden");
  elModalRoot.innerHTML = "";
  if (onClose) onClose();
}

function districtOptions(selected = "Dhaka") {
  return BD_DISTRICTS.map((d) => `<option value="${d}" ${d === selected ? "selected" : ""}>${d}</option>`).join("");
}

function viewHome() {
  const s = state.stats || { hospitalsListed: 0, usersHelped: 0, postsShared: 0 };
  return `
    <section class="hero">
      <div>
        <div class="hero__tag">🇧🇩 ${t("tagline")}</div>
        <h1>${t("home_title")}</h1>
        <p>${t("home_sub")}</p>
        <div class="hero__cta">
          <button class="btn btn--primary" id="ctaStart">${t("get_started")}</button>
          <a class="btn btn--ghost" href="/#/about" data-link>${t("about")}</a>
        </div>
        <div class="statbar">
          <div class="stat"><div class="stat__num">${s.hospitalsListed}</div><div class="stat__label">Hospitals listed</div></div>
          <div class="stat"><div class="stat__num">${s.usersHelped}</div><div class="stat__label">Users helped</div></div>
          <div class="stat"><div class="stat__num">${s.postsShared}</div><div class="stat__label">Posts shared</div></div>
          <div class="stat"><div class="stat__num">8</div><div class="stat__label">Sections</div></div>
        </div>
      </div>
      <div class="card">
        <div class="card__title">Quick Actions</div>
        <p class="card__muted">Jump into key tools with one tap.</p>
        <div class="row" style="margin-top:10px">
          <button class="btn btn--blue" data-go="/hospital">${t("hospital_finder")}</button>
          <button class="btn btn--ghost" data-go="/community">${t("community_feed")}</button>
          <button class="btn btn--ghost" data-go="/consult">${t("ai_doctor")}</button>
        </div>
        <p class="help">Tip: create an account to save hospitals, posts, and consultations.</p>
      </div>
    </section>

    <section class="grid">
      ${featureCard("/hospital", t("hospital_finder"), "Search tests, compare prices, and get an AI budget recommendation.")}
      ${featureCard("/community", t("community_feed"), "Share real costs and recovery tips. AI finds similar experiences.")}
      ${featureCard("/consult", t("ai_doctor"), "Chat like WhatsApp. Save history and share summary with a doctor.")}
      ${featureCard("/pharmacy", t("pharmacy"), "Compare drug prices across approved pharmacies. AI suggests generics.")}
      ${featureCard("/safety", t("med_safety"), t("med_safety_desc"))}
      ${featureCard("/blood", t("blood_donors"), t("blood_donors_desc"))}
      ${featureCard("/pet", t("pet"), "Pet care advisor + adoption board with AI matching.")}
      ${featureCard("/nutrition", t("nutrition"), "Affordable Bangladeshi meal plans tailored to condition & budget.")}
    </section>
  `;
}

function featureCard(path, title, desc) {
  return `
    <div class="card">
      <div class="card__title">${title}</div>
      <p class="card__muted">${desc}</p>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" data-go="${path}">Open</button>
      </div>
    </div>
  `;
}

function viewLogin() {
  const googleEnabled = Boolean(window.SHUSHTHOAI_CONFIG.googleClientId);
  const accountType = sessionStorage.getItem("accountType") || "individual";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("login")}</h2>
      <div class="row" style="gap:8px;margin-bottom:12px">
        <button type="button" class="btn ${accountType === "individual" ? "btn--primary" : "btn--ghost"}" id="loginTypeIndividual">${t("account_individual")}</button>
        <button type="button" class="btn ${accountType === "partner" ? "btn--primary" : "btn--ghost"}" id="loginTypePartner">${t("account_partner")}</button>
      </div>
      <p class="help" id="loginTypeHelp">${accountType === "partner" ? t("login_partner_help") : t("login_individual_help")}</p>
      <div class="label">${t("email")}</div>
      <input class="input" id="loginEmail" type="email" placeholder="name@example.com" />
      <div class="label">${t("password")}</div>
      <input class="input" id="loginPassword" type="password" placeholder="********" />
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="loginBtn">${t("login")}</button>
        <button class="btn btn--ghost" id="toRegisterBtn">${t("register")}</button>
        <button class="btn btn--ghost" id="forgotBtn" type="button">Forgot password?</button>
      </div>
      ${googleEnabled ? `<div style="margin-top:14px"><div id="gSignIn"></div><p class="help">Google Sign-In</p></div>` : ""}
      <p class="help">Admin login email is fixed: admin@shushthoai.com</p>
    </div>
  `;
}

function viewRegister() {
  const accountType = sessionStorage.getItem("accountType") || "individual";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("register")}</h2>
      <div class="row" style="gap:8px;margin-bottom:12px">
        <button type="button" class="btn ${accountType === "individual" ? "btn--primary" : "btn--ghost"}" id="regTypeIndividual">${t("account_individual")}</button>
        <button type="button" class="btn ${accountType === "partner" ? "btn--primary" : "btn--ghost"}" id="regTypePartner">${t("account_partner")}</button>
      </div>
      <p class="help" id="regTypeHelp">${accountType === "partner" ? t("login_partner_help") : t("login_individual_help")}</p>
      <div class="grid" style="grid-template-columns:1fr; margin-top:0">
        <div>
          <div class="label">${t("full_name")}</div>
          <input class="input" id="regName" placeholder="Your name" />
        </div>
        <div>
          <div class="label">${t("email")}</div>
          <input class="input" id="regEmail" type="email" placeholder="name@example.com" />
        </div>
        <div>
          <div class="label">${t("password")} <span id="pwMeter" class="pill">Weak</span></div>
          <input class="input" id="regPassword" type="password" placeholder="Min 8 chars" />
          <div class="help">Use 8+ chars, a number, and a symbol for best strength.</div>
        </div>
        <div>
          <div class="label">${t("phone")}</div>
          <input class="input" id="regPhone" placeholder="01XXXXXXXXX" />
        </div>
        <div>
          <div class="label">${t("district")}</div>
          <select id="regDistrict">${districtOptions()}</select>
        </div>
        <div class="row">
          <div style="flex:1">
            <div class="label">${t("age")}</div>
            <input class="input" id="regAge" type="number" min="0" max="120" value="25" />
          </div>
          <div style="flex:1">
            <div class="label">${t("gender")}</div>
            <select id="regGender">
              <option value="Male">${t("male")}</option>
              <option value="Female">${t("female")}</option>
              <option value="Other">${t("other")}</option>
            </select>
          </div>
        </div>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="regBtn">${t("register")}</button>
        <button class="btn btn--ghost" id="backLoginBtn">${t("login")}</button>
      </div>
    </div>
  `;
}

function viewResetPassword(query) {
  const token = query.token || "";
  const email = query.email || "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">Reset password</h2>
      <div class="label">Email</div>
      <input class="input" id="rpEmail" type="email" value="${escapeHtml(email)}" />
      <div class="label">Token</div>
      <input class="input" id="rpToken" value="${escapeHtml(token)}" />
      <div class="label">New password</div>
      <input class="input" id="rpNewPassword" type="password" placeholder="Min 8 chars" />
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="rpBtn">Reset</button>
        <button class="btn btn--ghost" id="rpBack">Back</button>
      </div>
    </div>
  `;
}

function viewHospital() {
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("hospital_finder")}</h2>
      <div class="help">Everyone can view hospital prices. Login is needed for AI budget + saving.</div>
      <div class="row">
        <input class="input" id="hQuery" placeholder="Search test name (e.g., CBC, Thyroid, Blood Sugar)" style="flex:1" />
        <select id="hDistrict" style="width:min(240px, 100%)">${districtOptions(state.user?.district || "Dhaka")}</select>
      </div>
      <div class="row" style="margin-top:10px">
        <select id="hServiceType" style="width:min(220px, 100%)">
          <option value="">All</option>
          <option value="test">Tests</option>
          <option value="treatment">Treatments</option>
        </select>
        <select id="hType" style="width:min(220px, 100%)">
          <option value="">All</option>
          <option value="govt">Govt</option>
          <option value="private">Private</option>
        </select>
        <select id="hSort" style="width:min(220px, 100%)">
          <option value="price">Price (low to high)</option>
          <option value="rating">Rating</option>
          <option value="distance">Distance</option>
        </select>
        <button class="btn btn--primary" id="hSearchBtn">Search</button>
      </div>
      <div id="hResults" style="margin-top:12px"></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">AI Budget Recommender</h3>
      <div class="help">Login required. (AI works when GROQ_API_KEY, OPENROUTER_API_KEY, or GEMINI_API_KEY is configured on the server.)</div>
      <div class="label">Tests needed (comma separated)</div>
      <input class="input" id="aiTests" placeholder="CBC, Thyroid, Blood Sugar" />
      <div class="row">
        <div style="flex:1">
          <div class="label">Budget (BDT)</div>
          <input class="input" id="aiBudget" type="number" min="0" value="2000" />
        </div>
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="aiDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
        </div>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="aiBudgetBtn">Ask AI</button>
        <div id="aiBudgetSpin" class="spinner hidden"></div>
      </div>
      <div id="aiBudgetOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">AI Suggest (from ShushthoAI database)</h3>
      <div class="help">Login required. Type multiple tests (comma separated). AI will compare across all stored hospitals.</div>
      <div class="label">Tests needed (comma separated)</div>
      <input class="input" id="dbTests" placeholder="CBC, Blood Sugar, Lipid Profile" />
      <div class="row">
        <div style="flex:1">
          <div class="label">Budget (BDT)</div>
          <input class="input" id="dbBudget" type="number" min="0" value="2000" />
        </div>
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="dbDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
        </div>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="dbRecBtn">Ask AI</button>
        <div id="dbRecSpin" class="spinner hidden"></div>
      </div>
      <div id="dbRecOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">AI Compare (paste your own hospital prices)</h3>
      <div class="help">Login required. Paste lines like: <b>Square Hospital|test|CBC|900|Dhaka</b></div>
      <div class="label">Needed tests/treatments (comma separated)</div>
      <input class="input" id="manNeeded" placeholder="CBC, Thyroid Profile, Doctor Visit (OPD)" />
      <div class="row">
        <div style="flex:1">
          <div class="label">Budget (BDT)</div>
          <input class="input" id="manBudget" type="number" min="0" value="2000" />
        </div>
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="manDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
        </div>
      </div>
      <div class="label">Paste price list</div>
      <textarea id="manData" placeholder="Hospital|test|CBC|650|Dhaka&#10;Hospital|treatment|Doctor Visit (OPD)|800|Dhaka"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="manCompareBtn">Ask AI</button>
        <div id="manSpin" class="spinner hidden"></div>
      </div>
      <div id="manOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">AI Web Scan (paste hospital website URLs)</h3>
      <div class="help">Login required. Paste official pages or PDF links that contain pricing. One URL per line.</div>
      <div class="label">Needed tests/treatments (comma separated)</div>
      <input class="input" id="wsNeeded" placeholder="CBC, Thyroid Profile, Doctor Visit (OPD)" />
      <div class="row">
        <div style="flex:1">
          <div class="label">Budget (BDT)</div>
          <input class="input" id="wsBudget" type="number" min="0" value="2000" />
        </div>
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="wsDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
        </div>
      </div>
      <div class="label">Hospital pricing URLs (one per line)</div>
      <textarea id="wsUrls" placeholder="https://example.com/pricing&#10;https://example.com/test-price.pdf"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="wsBtn">Scan & Ask AI</button>
        <div id="wsSpin" class="spinner hidden"></div>
      </div>
      <div id="wsOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>
  `;
}

function viewCommunity() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("community_feed")}</h2>
      <div class="row">
        <select id="postCategory" style="width:min(260px,100%)">
          ${[
            "Cancer",
            "Diabetes",
            "Heart",
            "Kidney",
            "Liver",
            "Maternal",
            "Child Health",
            "Eye",
            "Dental",
            "Orthopedic",
            "General",
            "Other"
          ]
            .map((c) => `<option value="${c}">${c}</option>`)
            .join("")}
        </select>
        <button class="btn btn--primary" id="loadFeedBtn">Load feed</button>
        <button class="btn btn--ghost" id="trendBtn">Trending</button>
        <button class="btn btn--ghost" id="summCatBtn">AI summary (category)</button>
        <div id="sumSpin" class="spinner hidden"></div>
      </div>
      <div id="catSummary" style="white-space:pre-wrap;margin-top:10px"></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Create post</h3>
      <div class="label">Diagnosis / disease name</div>
      <input class="input" id="pDiag" placeholder="e.g., Dengue, Diabetes, Thyroid" />
      <div class="row">
        <div style="flex:1">
          <div class="label">Hospital visited</div>
          <input class="input" id="pHosp" placeholder="Hospital name" />
        </div>
        <div style="width:min(220px,100%)">
          <div class="label">Total cost (BDT)</div>
          <input class="input" id="pCost" type="number" min="0" value="0" />
        </div>
      </div>
      <div class="label">Recovery experience</div>
      <textarea id="pExp" placeholder="Share what happened..."></textarea>
      <div class="label">Tips for others</div>
      <textarea id="pTips" placeholder="What would you advise?"></textarea>
      <div class="row">
        <label class="pill"><input type="checkbox" id="pAnon" /> Anonymous</label>
        <input type="file" id="pReport" accept="image/*" />
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="createPostBtn">Post</button>
      </div>

      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">AI Symptom Matcher</h3>
      <input class="input" id="symText" placeholder="Type symptoms or diagnosis..." />
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="symBtn">Find similar</button>
        <div id="symSpin" class="spinner hidden"></div>
      </div>
      <div id="symOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>
    <div id="feed" style="margin-top:12px"></div>
  `;
}

function viewConsult() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("ai_doctor")}</h2>
      <div class="row">
        <select id="cTab" style="width:min(240px,100%)">
          ${["General Health", "Maternal Health", "Child Health", "Mental Health", "Nutrition"]
            .map((x) => `<option value="${x}">${x}</option>`)
            .join("")}
        </select>
        <button class="btn btn--primary" id="cStartBtn">Start new chat</button>
        <button class="btn btn--ghost" id="cLoadBtn">Load latest</button>
      </div>
      <div id="maternalBox" class="card hidden" style="margin-top:12px;background:#ffffff">
        <div class="row" style="justify-content:space-between">
          <b>Maternal Health Companion</b>
          <span class="pill">Pregnancy tracker</span>
        </div>
        <div class="row" style="margin-top:10px">
          <div style="flex:1">
            <div class="label">Last period date</div>
            <input class="input" id="lmpDate" type="date" />
            <div class="help" id="pregWeekOut"></div>
          </div>
          <div style="flex:1">
            <div class="label">${t("district")}</div>
            <select id="mDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
            <div class="row" style="margin-top:10px">
              <button class="btn btn--ghost" id="mClinicBtn" type="button">Nearest clinic</button>
              <div id="mClinicSpin" class="spinner hidden"></div>
            </div>
          </div>
        </div>
        <div id="mClinicOut" style="white-space:pre-wrap;margin-top:10px"></div>
        <p class="help">Danger signs: heavy bleeding, severe headache, blurred vision, severe abdominal pain, fainting — seek emergency care.</p>
      </div>
      <div id="chat" class="card" style="margin-top:12px;background:#fbfdff"></div>
      <div class="row" style="margin-top:10px">
        <input class="input" id="cInput" placeholder="Type your message..." style="flex:1" />
        <button class="btn btn--blue" id="cSendBtn">Send</button>
        <div id="cSpin" class="spinner hidden"></div>
      </div>
      <div class="row" style="margin-top:10px">
        <button class="btn btn--ghost" id="cSummaryBtn">Share summary for doctor</button>
        <div id="cSumSpin" class="spinner hidden"></div>
      </div>
      <div id="cSummaryOut" style="white-space:pre-wrap;margin-top:10px"></div>
      <p class="help">${t("ai_disclaimer")}</p>
      <div id="emergencyBox" class="card hidden" style="border-color:#fecaca;background:#fff1f2">
        <strong>Emergency detected.</strong> Call: <b>999</b> or <b>16000</b>.
      </div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">Real Doctor Chat</h3>
      <div class="help">Choose a doctor and chat (not AI). Response depends on doctor availability.</div>
      <div class="row">
        <select id="docSelect" style="flex:1"></select>
        <button class="btn btn--primary" id="docStartBtn" type="button">Start / Open chat</button>
      </div>
      <div id="docChat" class="card" style="margin-top:12px;background:#fbfdff"></div>
      <div class="row" style="margin-top:10px">
        <input class="input" id="docInput" placeholder="Type your message..." style="flex:1" />
        <button class="btn btn--blue" id="docSendBtn">Send</button>
        <div id="docSpin" class="spinner hidden"></div>
      </div>
    </div>
  `;
}

function viewDoctorPortal() {
  if (!requireAuth()) return "";
  if (!isDoctor()) return `<div class="card"><h2 style="margin:0">Forbidden</h2><p class="card__muted">Doctor only.</p></div>`;
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">Doctor Portal</h2>
      <div class="help">Reply to patient chats.</div>
      <div class="row">
        <select id="dchatSelect" style="flex:1"></select>
        <button class="btn btn--ghost" id="dchatRefresh">Refresh</button>
      </div>
      <div id="dchatBox" class="card" style="margin-top:12px;background:#fbfdff"></div>
      <div class="row" style="margin-top:10px">
        <input class="input" id="dchatInput" placeholder="Reply..." style="flex:1" />
        <button class="btn btn--primary" id="dchatSend">Send</button>
      </div>
    </div>
  `;
}

function viewPharmacy() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("pharmacy")}</h2>
      <div class="row">
        <input class="input" id="dQuery" placeholder="Search drug by brand/generic" style="flex:1" />
        <select id="dDistrict" style="width:min(240px,100%)">${districtOptions(state.user?.district || "Dhaka")}</select>
        <button class="btn btn--primary" id="dSearchBtn">Search</button>
      </div>
      <div id="dResults" style="margin-top:12px"></div>
      <div class="card" style="margin-top:12px;background:#ffffff">
        <div class="row" style="justify-content:space-between;align-items:center">
          <b>Stock alerts</b>
          <button class="btn btn--ghost" id="alertCheckBtn" type="button">Check now</button>
        </div>
        <div class="help" id="alertHelp">Save a drug name — we show matches when in stock and email you if SMTP is configured on the server.</div>
        <div class="row" style="margin-top:10px">
          <input class="input" id="alertQuery" placeholder="e.g., Napa, Metformin, Cefixime" style="flex:1" />
          <button class="btn btn--ghost" id="alertAddBtn" type="button">Save alert</button>
        </div>
        <div id="alertList" style="margin-top:10px"></div>
      </div>
      <div class="card" style="margin-top:12px;background:#ffffff">
        <div class="row" style="justify-content:space-between">
          <b>AI Compare (paste your own medicine prices)</b>
          <span class="pill">Manual</span>
        </div>
        <div class="help">Paste lines like: <b>Lazz Pharma|Napa 500mg|2|1|Dhaka</b> (pharmacy|medicine|price|inStock(0/1)|district)</div>
        <div class="label">Needed medicines (comma separated)</div>
        <input class="input" id="manMedNeeded" placeholder="Napa 500mg, Metformin 500mg" />
        <div class="label">Paste price list</div>
        <textarea id="manMedData" placeholder="Pharmacy|Medicine|Price|InStock|District&#10;Pharmacy|Medicine|Price|1|Dhaka"></textarea>
        <div class="row" style="margin-top:12px">
          <button class="btn btn--blue" id="manMedBtn">Ask AI</button>
          <div id="manMedSpin" class="spinner hidden"></div>
        </div>
        <div id="manMedOut" style="white-space:pre-wrap;margin-top:10px"></div>
      </div>
      <div class="card" style="margin-top:12px;background:#ffffff">
        <div class="row" style="justify-content:space-between">
          <b>AI Web Scan (paste pharmacy website URLs)</b>
          <span class="pill">URLs</span>
        </div>
        <div class="help">Paste official product/price pages or PDFs. One URL per line.</div>
        <div class="label">Needed medicines (comma separated)</div>
        <input class="input" id="wsMedNeeded" placeholder="Napa 500mg, Metformin 500mg" />
        <div class="label">Pharmacy pricing URLs (one per line)</div>
        <textarea id="wsMedUrls" placeholder="https://example.com/napa-500mg&#10;https://example.com/price-list.pdf"></textarea>
        <div class="row" style="margin-top:12px">
          <button class="btn btn--blue" id="wsMedBtn">Scan & Ask AI</button>
          <div id="wsMedSpin" class="spinner hidden"></div>
        </div>
        <div id="wsMedOut" style="white-space:pre-wrap;margin-top:10px"></div>
      </div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Gemini AI Drug Advisor</h3>
      <div class="row">
        <input class="input" id="drugNameAI" placeholder="Drug name..." style="flex:1" />
        <button class="btn btn--blue" id="drugAIbtn">Ask AI</button>
        <div id="drugAISpin" class="spinner hidden"></div>
      </div>
      <div id="drugAIOut" style="white-space:pre-wrap;margin-top:10px"></div>
      <p class="help">Consult your doctor before taking any medication</p>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">Pharmacy Partner</h3>
      <div id="partnerBox"></div>
    </div>
  `;
}

function viewPet() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("pet")}</h2>
      <h3 style="margin:0 0 10px">Pet Care Advisor</h3>
      <div class="row">
        <div style="flex:1">
          <div class="label">Monthly budget (BDT)</div>
          <input class="input" id="petBudget" type="number" min="0" value="3000" />
        </div>
        <div style="flex:1">
          <div class="label">Living situation</div>
          <select id="petLiving">
            <option value="Apartment">Apartment</option>
            <option value="House">House</option>
            <option value="Village">Village</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="petDistrict">${districtOptions(state.user?.district || "Dhaka")}</select>
        </div>
        <div style="flex:1">
          <div class="label">Family size</div>
          <input class="input" id="petFamily" type="number" min="1" value="4" />
        </div>
      </div>
      <div class="label">Experience</div>
      <select id="petExp">
        <option value="Beginner">Beginner</option>
        <option value="Some experience">Some experience</option>
        <option value="Experienced">Experienced</option>
      </select>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="petAIbtn">Ask AI</button>
        <div id="petAISpin" class="spinner hidden"></div>
      </div>
      <div id="petAIOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">Pet Adoption Board</h3>
      <div class="row">
        <select id="adDistrict" style="width:min(240px,100%)">${districtOptions(state.user?.district || "Dhaka")}</select>
        <select id="adType" style="width:min(220px,100%)">
          <option value="">Any</option>
          <option value="Dog">Dog</option>
          <option value="Cat">Cat</option>
          <option value="Bird">Bird</option>
          <option value="Fish">Fish</option>
          <option value="Rabbit">Rabbit</option>
          <option value="Other">Other</option>
        </select>
        <button class="btn btn--primary" id="loadAdBtn">Load</button>
        <button class="btn btn--ghost" id="adMatchBtn">AI match</button>
        <div id="adMatchSpin" class="spinner hidden"></div>
      </div>
      <div id="adMatchOut" style="white-space:pre-wrap;margin-top:10px"></div>
      <div id="adList" style="margin-top:10px"></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h4 style="margin:0 0 10px">Post a pet for adoption</h4>
      <div class="row">
        <select id="newPetType" style="width:min(220px,100%)">
          <option value="Dog">Dog</option>
          <option value="Cat">Cat</option>
          <option value="Bird">Bird</option>
          <option value="Fish">Fish</option>
          <option value="Rabbit">Rabbit</option>
          <option value="Other">Other</option>
        </select>
        <input class="input" id="newPetAge" type="number" min="0" placeholder="Age (months)" style="width:min(220px,100%)" />
      </div>
      <div class="row">
        <input class="input" id="newPetBreed" placeholder="Breed" style="flex:1" />
        <select id="newPetDistrict" style="width:min(240px,100%)">${districtOptions(state.user?.district || "Dhaka")}</select>
      </div>
      <input class="input" id="newPetLoc" placeholder="Location details" />
      <div class="row">
        <label class="pill"><input type="checkbox" id="newPetVacc" /> Vaccinated</label>
        <input type="file" id="newPetPhoto" accept="image/*" />
      </div>
      <textarea id="newPetHealth" placeholder="Health status"></textarea>
      <textarea id="newPetReason" placeholder="Reason for adoption"></textarea>
      <input class="input" id="newPetContact" placeholder="Contact (phone/facebook)" />
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="postPetBtn">Post</button>
      </div>
    </div>
  `;
}

function viewNutrition() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("nutrition")}</h2>
      <div class="help">Compact output: BMI → health status → 1-day diet chart.</div>
      <div class="row">
        <div style="flex:1">
          <div class="label">${t("age")}</div>
          <input class="input" id="nAge" type="number" min="0" max="120" value="${state.user?.age || 25}" />
        </div>
        <div style="flex:1">
          <div class="label">Weight (kg)</div>
          <input class="input" id="nW" type="number" min="0" value="60" />
        </div>
        <div style="flex:1">
          <div class="label">Height (cm)</div>
          <input class="input" id="nH" type="number" min="0" value="165" />
        </div>
      </div>
      <div class="pill" id="bmiOut" style="margin-top:10px">BMI: —</div>
      <div class="row">
        <div style="flex:1">
          <div class="label">Special condition (optional)</div>
          <select id="nCond">
            <option value="">None</option>
            <option value="Diabetes">Diabetes</option>
            <option value="Heart">Heart</option>
            <option value="Pregnant">Pregnant</option>
            <option value="Child">Child</option>
          </select>
        </div>
        <div style="flex:1">
          <div class="label">Budget per day (BDT)</div>
          <input class="input" id="nBudget" type="number" min="0" value="250" />
        </div>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="nBtn">Generate (compact)</button>
        <div id="nSpin" class="spinner hidden"></div>
      </div>
      <div id="nOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>
  `;
}

function viewMyHealth() {
  if (!requireAuth()) return "";
  const u = state.user || {};
  const tiles = [
    { path: "/blood?tab=register", title: t("register_as_donor"), desc: "List yourself as a blood donor in your district.", accent: true },
    { path: "/blood", title: t("blood_donors"), desc: "Search donors when someone needs blood urgently." },
    { path: "/consult", title: t("ai_doctor"), desc: "Chat with AI about symptoms (not a real diagnosis)." },
    { path: "/safety", title: t("med_safety"), desc: "Medicine interactions + emergency health card with QR." },
    { path: "/pharmacy", title: t("pharmacy"), desc: "Compare medicine prices near you." },
    { path: "/hospital", title: t("hospital_finder"), desc: "Hospital test & treatment prices." },
    { path: "/nutrition", title: t("nutrition"), desc: "Affordable meal plan for your budget." },
    { path: "/profile", title: "Profile", desc: "Update phone, district, allergies, blood group." }
  ];
  return `
    <div class="card">
      <h2 style="margin:0 0 6px">${t("my_health")}</h2>
      <p class="help">${t("my_health_sub")}</p>
      <p style="margin-top:10px">Hello, <b>${escapeHtml(u.fullName)}</b> <span class="pill">${escapeHtml(u.district || "")}</span></p>
    </div>
    <div class="card" style="margin-top:12px" id="myDonorStatus">
      <div class="help">Loading your blood donor status…</div>
    </div>
    <section class="grid" style="margin-top:12px">
      ${tiles
        .map(
          (x) => `
        <div class="card" style="${x.accent ? "border:2px solid var(--primary)" : ""}">
          <div class="card__title">${escapeHtml(x.title)}</div>
          <p class="card__muted">${escapeHtml(x.desc)}</p>
          <button class="btn btn--primary" data-go="${x.path}" type="button" style="margin-top:10px">Open</button>
        </div>`
        )
        .join("")}
    </section>
  `;
}

function viewSafety() {
  if (!requireAuth()) return "";
  const u = state.user || {};
  return `
    <div class="card">
      <h2 style="margin:0 0 6px">${t("med_safety")}</h2>
      <p class="help">${t("med_safety_desc")}</p>
      <div class="pill" style="margin-top:10px;border-color:#fecaca;color:#991b1b">
        Emergency: <b>999</b> • DGDA <b>16000</b> • National Health <b>16263</b>
      </div>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">${t("interaction_checker")}</h3>
      <p class="help">Add 2+ medicines you take together (brand or generic). Uses your profile allergies & conditions automatically.</p>
      <div class="row">
        <input class="input" id="medInput" placeholder="e.g., Napa, Metformin, Seclo" style="flex:1" />
        <button class="btn btn--ghost" id="medAddBtn" type="button">Add</button>
      </div>
      <div id="medChips" class="row" style="margin-top:8px;flex-wrap:wrap;gap:8px"></div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="medCheckBtn" type="button">Check interactions (AI)</button>
        <div id="medCheckSpin" class="spinner hidden"></div>
      </div>
      <div id="medCheckOut" style="white-space:pre-wrap;margin-top:10px"></div>
      <p class="help">${t("ai_disclaimer")}</p>
    </div>

    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">${t("emergency_health_card")}</h3>
      <p class="help">For accidents or emergencies — doctors can scan QR to see blood group, allergies, and emergency contact (no login required).</p>
      <div class="row">
        <div style="flex:1"><div class="label">Blood group</div><input class="input" id="hcBlood" value="${escapeHtml(u.bloodGroup || "")}" placeholder="O+"/></div>
        <div style="flex:1"><div class="label">Emergency contact name</div><input class="input" id="hcEmName" value="${escapeHtml(u.emergencyContactName || "")}"/></div>
        <div style="flex:1"><div class="label">Emergency contact phone</div><input class="input" id="hcEmPhone" value="${escapeHtml(u.emergencyContactPhone || "")}"/></div>
      </div>
      <div class="label">Allergies (comma separated)</div>
      <input class="input" id="hcAllergies" value="${escapeHtml((u.allergies || []).join(", "))}"/>
      <div class="label">Known conditions</div>
      <input class="input" id="hcConditions" value="${escapeHtml((u.knownConditions || []).join(", "))}"/>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="hcSaveBtn" type="button">Save card</button>
        <button class="btn btn--blue" id="hcShareBtn" type="button">Enable share link</button>
        <button class="btn btn--ghost hidden" id="hcDisableShareBtn" type="button">Disable sharing</button>
      </div>
      <div id="hcShareBox" style="margin-top:12px"></div>
      <div id="hcPreview" class="health-card-preview" style="margin-top:12px"></div>
    </div>
  `;
}

function viewBlood() {
  if (!requireAuth()) return "";
  const u = state.user || {};
  const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
  const tab = route().query.tab === "register" ? "register" : "find";
  return `
    <div class="card">
      <h2 style="margin:0 0 6px">${t("blood_donors")}</h2>
      <p class="help">${t("blood_donors_desc")}</p>
      <div class="pill" style="margin-top:10px;border-color:#fecaca;color:#991b1b">
        Life-threatening emergency? Call <b>999</b> first. Use hospital blood banks for transfusions.
      </div>
      <div class="row" style="margin-top:14px;gap:8px">
        <button type="button" class="btn ${tab === "find" ? "btn--primary" : "btn--ghost"}" id="bdTabFind">${t("donor_tab_find")}</button>
        <button type="button" class="btn ${tab === "register" ? "btn--primary" : "btn--ghost"}" id="bdTabRegister">${t("donor_tab_register")}</button>
        <a class="btn btn--ghost" href="/#/my" data-link>${t("my_health")}</a>
      </div>
    </div>

    <div id="bdPanelFind" class="${tab === "find" ? "" : "hidden"}">
    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 10px">${t("donor_tab_find")}</h3>
      <div class="row">
        <div style="flex:1">
          <div class="label">Blood group needed</div>
          <select id="bdNeedGroup">${groups.map((g) => `<option value="${g}">${g}</option>`).join("")}</select>
        </div>
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="bdNeedDistrict">${districtOptions(u.district || "Dhaka")}</select>
        </div>
        <button class="btn btn--primary" id="bdSearchBtn" type="button">Search</button>
      </div>
      <div id="bdCompat" class="help" style="margin-top:10px"></div>
      <div id="bdResults" style="margin-top:12px"></div>
    </div>

    <div class="card" style="margin-top:12px;background:#ffffff">
      <h3 style="margin:0 0 10px">Urgent blood guide (AI)</h3>
      <p class="help">Step-by-step help for families — compatible groups, hospital tips, and listed donors.</p>
      <div class="row">
        <div style="flex:1"><div class="label">Blood group</div><select id="bdAiGroup">${groups.map((g) => `<option value="${g}">${g}</option>`).join("")}</select></div>
        <div style="flex:1"><div class="label">${t("district")}</div><select id="bdAiDistrict">${districtOptions(u.district || "Dhaka")}</select></div>
      </div>
      <div class="row">
        <input class="input" id="bdAiAge" placeholder="Patient age (optional)" style="flex:1" />
        <input class="input" id="bdAiUnits" placeholder="Units needed (optional)" style="flex:1" />
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="bdAiBtn" type="button">Get urgent guide</button>
        <div id="bdAiSpin" class="spinner hidden"></div>
      </div>
      <div id="bdAiOut" style="white-space:pre-wrap;margin-top:10px"></div>
    </div>
    </div>

    <div id="bdPanelRegister" class="${tab === "register" ? "" : "hidden"}">
    <div class="card" style="margin-top:12px;border:2px solid var(--primary)">
      <h3 style="margin:0 0 10px">${t("register_as_donor")}</h3>
      <p class="help">Fill the form below. Families in your district can call you when they need your blood group.</p>
      <div id="bdMyListing"></div>
    </div>
    </div>
  `;
}

function viewEmergencyCardPublic(token) {
  return `
    <div class="card health-card-preview" id="publicCardWrap">
      <div class="help">Loading emergency card…</div>
    </div>
    <p class="help" style="text-align:center;margin-top:12px">ShushthoAI — ${t("tagline")}</p>
  `;
}

function viewProfile() {
  if (!requireAuth()) return "";
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">Profile</h2>
      <div class="row">
        <div style="flex:1">
          <div class="label">${t("full_name")}</div>
          <input class="input" id="prName" value="${escapeHtml(state.user.fullName || "")}" />
        </div>
        <div style="flex:1">
          <div class="label">${t("phone")}</div>
          <input class="input" id="prPhone" value="${escapeHtml(state.user.phone || "")}" />
        </div>
      </div>
      <div class="row">
        <div style="flex:1">
          <div class="label">${t("district")}</div>
          <select id="prDistrict">${districtOptions(state.user.district || "Dhaka")}</select>
        </div>
        <div style="flex:1">
          <div class="label">${t("age")}</div>
          <input class="input" id="prAge" type="number" min="0" max="120" value="${Number(state.user.age || 0)}" />
        </div>
        <div style="flex:1">
          <div class="label">${t("gender")}</div>
          <select id="prGender">
            <option value="Male" ${state.user.gender === "Male" ? "selected" : ""}>${t("male")}</option>
            <option value="Female" ${state.user.gender === "Female" ? "selected" : ""}>${t("female")}</option>
            <option value="Other" ${state.user.gender === "Other" ? "selected" : ""}>${t("other")}</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div style="flex:1">
          <div class="label">Blood group</div>
          <input class="input" id="prBlood" value="${escapeHtml(state.user.bloodGroup || "")}" placeholder="e.g., O+" />
        </div>
        <div style="flex:2">
          <div class="label">Known conditions (comma separated)</div>
          <input class="input" id="prCond" value="${escapeHtml((state.user.knownConditions || []).join(", "))}" />
        </div>
      </div>
      <div class="label">Allergies (comma separated)</div>
      <input class="input" id="prAll" value="${escapeHtml((state.user.allergies || []).join(", "))}" />
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="prSaveBtn">Save</button>
        <button class="btn btn--ghost" id="prUploadBtn">Upload photo</button>
      </div>
      <div id="prPhotoBox" style="margin-top:12px"></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <div class="row">
        <button class="btn btn--ghost" id="prPostsBtn">My posts</button>
        <button class="btn btn--ghost" id="prConsBtn">My consultations</button>
      </div>
      <div id="prOut" style="margin-top:10px"></div>
    </div>
  `;
}

function viewAdmin() {
  if (!requireAuth()) return "";
  if (!isAdmin()) return `<div class="card"><h2 style="margin:0">Forbidden</h2><p class="card__muted">Admin only.</p></div>`;
  return `
    <div class="card">
      <h2 style="margin:0 0 10px">${t("admin")}</h2>
      <div class="row">
        <button class="btn btn--primary" id="admLoadStats">Load statistics</button>
        <button class="btn btn--ghost" id="admLoadUsers">Users</button>
        <button class="btn btn--ghost" id="admLoadPosts">Posts</button>
        <button class="btn btn--ghost" id="admLoadPets">Pets</button>
        <button class="btn btn--ghost" id="admLoadDoctors">Doctors</button>
        <button class="btn btn--ghost" id="admLoadHosp">Hospitals</button>
        <button class="btn btn--ghost" id="admLoadPharm">Pharmacies</button>
        <button class="btn btn--ghost" id="admLoadAct">Activity</button>
      </div>
      <div id="admOut" style="margin-top:12px"></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Add hospital test + treatment prices (all at once)</h3>
      <div class="row">
        <input class="input" id="bulkHospName" placeholder="Hospital name" style="flex:1" />
        <select id="bulkHospType" style="width:min(220px,100%)">
          <option value="private">Private</option>
          <option value="govt">Govt</option>
        </select>
      </div>
      <div class="row">
        <select id="bulkHospDistrict" style="width:min(260px,100%)">${districtOptions("Dhaka")}</select>
        <input class="input" id="bulkHospAddr" placeholder="Address" style="flex:1" />
      </div>
      <div class="help">Services format (one per line): <b>test|CBC|650</b> or <b>treatment|Doctor Visit (OPD)|800</b></div>
      <textarea id="bulkHospServices" placeholder="test|CBC|650&#10;test|Thyroid Profile|2200&#10;treatment|Doctor Visit (OPD)|800"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="bulkHospBtn">Add all</button>
      </div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Import hospital test price list (paste)</h3>
      <div class="help">Paste the big list format with #1, #2... Hospital name, tier, location, then test + ৳ price lines.</div>
      <textarea id="importHospText" placeholder="#1&#10;Square Hospital&#10;Premium&#10;📍 Panthapath, Dhaka  |  📞 10616&#10;CBC&#10;৳ 800"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--primary" id="importHospBtn">Import to MongoDB</button>
      </div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Real doctors (create + manage)</h3>
      <div class="help">Create a doctor login that can reply in the Doctor Portal.</div>
      <div class="row">
        <input class="input" id="docName" placeholder="Doctor name" style="flex:1" />
        <input class="input" id="docEmail" placeholder="doctor@email.com" style="flex:1" />
      </div>
      <div class="row">
        <input class="input" id="docPass" placeholder="Password (min 8 chars)" style="flex:1" />
        <input class="input" id="docPhone" placeholder="Phone" style="flex:1" />
      </div>
      <div class="row">
        <select id="docDistrict" style="width:min(260px,100%)">${districtOptions("Dhaka")}</select>
        <input class="input" id="docSpec" placeholder="Specialty (e.g., Medicine, Gynae)" style="flex:1" />
      </div>
      <div class="row">
        <input class="input" id="docFee" type="number" min="0" placeholder="Fee BDT (optional)" style="width:min(220px,100%)" />
        <input class="input" id="docAvail" placeholder="Availability (e.g., 6pm-10pm)" style="flex:1" />
      </div>
      <textarea id="docBio" placeholder="Short bio (optional)"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="docCreateBtn">Create doctor</button>
        <button class="btn btn--ghost" id="docRefreshBtn">Refresh list</button>
      </div>
      <div id="docList" style="margin-top:12px"></div>
      <hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />
      <h3 style="margin:0 0 10px">Send announcement</h3>
      <input class="input" id="annTitle" placeholder="Title" />
      <textarea id="annMsg" placeholder="Message"></textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--blue" id="annBtn">Send</button>
      </div>
    </div>
  `;
}

function viewStatic(title, body) {
  return `<div class="card"><h2 style="margin:0 0 10px">${title}</h2><div style="color:var(--muted);line-height:1.7">${body}</div></div>`;
}

function escapeHtml(s) {
  return String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function render() {
  const { path, query } = route();
  showOfflineBanner(!navigator.onLine);

  // public routes
  if (path === "/" || path === "") {
    elApp.innerHTML = viewHome();
    bindCommon();
    bindHome();
    return;
  }

  if (path === "/about") {
    elApp.innerHTML = viewStatic(
      t("about"),
      `Mission: fair, accessible healthcare info for Bangladesh.<br/>Vision: reduce healthcare inequality with community data + responsible AI.<br/><br/>ShushthoAI is not a replacement for professional medical care.`
    );
    bindCommon();
    return;
  }
  if (path === "/contact") {
    elApp.innerHTML = viewStatic(
      t("contact"),
      `Send us a message at <b>support@shushthoai.com</b> (replace with your real email).<br/><br/>You can also add a contact form endpoint later.`
    );
    bindCommon();
    return;
  }
  if (path === "/privacy") {
    elApp.innerHTML = viewStatic(
      t("privacy"),
      `Health data is never sold. Anonymous posting is supported. You may deactivate your account from your profile. Uploaded documents are stored securely and used only for verification.`
    );
    bindCommon();
    return;
  }
  if (path === "/terms") {
    elApp.innerHTML = viewStatic(
      t("terms"),
      `By using ShushthoAI you agree not to share illegal content and understand AI responses are informational. Always consult a qualified doctor for diagnosis and treatment decisions.`
    );
    bindCommon();
    return;
  }

  // auth routes
  if (path === "/login") {
    elApp.innerHTML = viewLogin();
    bindCommon();
    bindLogin();
    return;
  }
  if (path === "/register") {
    elApp.innerHTML = viewRegister();
    bindCommon();
    bindRegister();
    return;
  }
  if (path === "/reset-password") {
    elApp.innerHTML = viewResetPassword(query);
    bindCommon();
    bindResetPassword();
    return;
  }

  // protected
  if (path === "/hospital") {
    elApp.innerHTML = viewHospital();
    bindCommon();
    bindHospital();
    return;
  }
  if (path === "/community") {
    elApp.innerHTML = viewCommunity();
    bindCommon();
    bindCommunity();
    return;
  }
  if (path === "/consult") {
    elApp.innerHTML = viewConsult();
    bindCommon();
    bindConsult();
    return;
  }
  if (path === "/doctor") {
    elApp.innerHTML = viewDoctorPortal();
    bindCommon();
    bindDoctorPortal();
    return;
  }
  if (path === "/pharmacy") {
    elApp.innerHTML = viewPharmacy();
    bindCommon();
    bindPharmacy();
    return;
  }
  if (path === "/pet") {
    elApp.innerHTML = viewPet();
    bindCommon();
    bindPet();
    return;
  }
  if (path === "/nutrition") {
    elApp.innerHTML = viewNutrition();
    bindCommon();
    bindNutrition();
    return;
  }
  if (path === "/my") {
    elApp.innerHTML = viewMyHealth();
    bindCommon();
    bindMyHealth();
    return;
  }
  if (path === "/safety") {
    elApp.innerHTML = viewSafety();
    bindCommon();
    bindSafety();
    return;
  }
  if (path === "/blood") {
    elApp.innerHTML = viewBlood();
    bindCommon();
    bindBlood();
    return;
  }
  if (path.startsWith("/emergency-card/")) {
    const token = path.slice("/emergency-card/".length).split("/")[0];
    elApp.innerHTML = viewEmergencyCardPublic(token);
    bindCommon();
    bindEmergencyCardPublic(token);
    return;
  }
  if (path === "/profile") {
    elApp.innerHTML = viewProfile();
    bindCommon();
    bindProfile();
    return;
  }
  if (path === "/admin") {
    elApp.innerHTML = viewAdmin();
    bindCommon();
    bindAdmin();
    return;
  }

  elApp.innerHTML = viewStatic("404", "Friendly 404: the page you are looking for does not exist.");
  bindCommon();
}

function bindCommon() {
  document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => navTo(b.getAttribute("data-go"))));
  const cta = document.getElementById("ctaStart");
  if (cta) cta.onclick = () => (state.user ? postLoginRedirect() : navTo("/login"));
}

function bindHome() {
  // noop
}

function setAccountType(type) {
  sessionStorage.setItem("accountType", type);
  const loginHelp = document.getElementById("loginTypeHelp");
  const regHelp = document.getElementById("regTypeHelp");
  const msg = type === "partner" ? t("login_partner_help") : t("login_individual_help");
  if (loginHelp) loginHelp.textContent = msg;
  if (regHelp) regHelp.textContent = msg;
  ["loginTypeIndividual", "regTypeIndividual"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.className = `btn ${type === "individual" ? "btn--primary" : "btn--ghost"}`;
  });
  ["loginTypePartner", "regTypePartner"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.className = `btn ${type === "partner" ? "btn--primary" : "btn--ghost"}`;
  });
}

function bindLogin() {
  const li = document.getElementById("loginTypeIndividual");
  const lp = document.getElementById("loginTypePartner");
  if (li) li.onclick = () => setAccountType("individual");
  if (lp) lp.onclick = () => setAccountType("partner");

  document.getElementById("loginBtn").onclick = async () => {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const r = await safeApi(() => apiFetch("/auth/login", { method: "POST", body: { email, password } }));
    if (r?.user) {
      state.user = r.user;
      syncAuthUi();
      toast("Logged in");
      const isPartner = sessionStorage.getItem("accountType") === "partner";
      if (isPartner && state.user.role === "user") navTo("/pharmacy");
      else postLoginRedirect();
    }
  };
  document.getElementById("toRegisterBtn").onclick = () => navTo("/register");
  document.getElementById("forgotBtn").onclick = () => {
    modal(`
      <div class="label">Email</div>
      <input class="input" id="fpEmail" type="email" placeholder="name@example.com" />
      <div class="modal__foot">
        <button class="btn btn--ghost" id="fpCancel">Cancel</button>
        <button class="btn btn--primary" id="fpSend">Send reset email</button>
      </div>
    `);
    document.getElementById("fpCancel").onclick = () => closeModal();
    document.getElementById("fpSend").onclick = async () => {
      const email = document.getElementById("fpEmail").value.trim();
      const r = await safeApi(() => apiFetch("/auth/request-password-reset", { method: "POST", body: { email } }));
      if (r) {
        toast("If the email exists, a reset link was sent.");
        closeModal();
      }
    };
  };

  // Google Sign-In (optional)
  if (window.google && window.SHUSHTHOAI_CONFIG.googleClientId) {
    window.google.accounts.id.initialize({
      client_id: window.SHUSHTHOAI_CONFIG.googleClientId,
      callback: async (resp) => {
        const r = await safeApi(() => apiFetch("/auth/google", { method: "POST", body: { idToken: resp.credential } }));
        if (r?.user) {
          state.user = r.user;
          syncAuthUi();
          toast("Logged in with Google");
          postLoginRedirect();
        }
      }
    });
    window.google.accounts.id.renderButton(document.getElementById("gSignIn"), { theme: "outline", size: "large" });
  }
}

function bindRegister() {
  const ri = document.getElementById("regTypeIndividual");
  const rp = document.getElementById("regTypePartner");
  if (ri) ri.onclick = () => setAccountType("individual");
  if (rp) rp.onclick = () => setAccountType("partner");

  const meter = document.getElementById("pwMeter");
  const pw = document.getElementById("regPassword");
  pw.oninput = () => {
    const score = passwordStrength(pw.value);
    meter.textContent = score >= 3 ? "Strong" : score >= 2 ? "Medium" : "Weak";
  };
  document.getElementById("regBtn").onclick = async () => {
    const fullName = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const phone = document.getElementById("regPhone").value.trim();
    const district = document.getElementById("regDistrict").value;
    const age = Number(document.getElementById("regAge").value);
    const gender = document.getElementById("regGender").value;

    if (password.length < 8) return toast("Password must be at least 8 characters");
    const r = await safeApi(() =>
      apiFetch("/auth/register", { method: "POST", body: { fullName, email, password, phone, district, age, gender } })
    );
    if (r?.user) {
      state.user = r.user;
      syncAuthUi();
      toast("Registered");
      const isPartner = sessionStorage.getItem("accountType") === "partner";
      if (isPartner) navTo("/pharmacy");
      else navTo("/my");
    }
  };
  document.getElementById("backLoginBtn").onclick = () => navTo("/login");
}

function bindResetPassword() {
  document.getElementById("rpBtn").onclick = async () => {
    const email = document.getElementById("rpEmail").value.trim();
    const token = document.getElementById("rpToken").value.trim();
    const newPassword = document.getElementById("rpNewPassword").value;
    const r = await safeApi(() => apiFetch("/auth/reset-password", { method: "POST", body: { email, token, newPassword } }));
    if (r?.ok) {
      toast("Password updated");
      navTo("/login");
    }
  };
  document.getElementById("rpBack").onclick = () => navTo("/login");
}

function bindHospital() {
  document.getElementById("hSearchBtn").onclick = async () => {
    const q = document.getElementById("hQuery").value.trim();
    const district = document.getElementById("hDistrict").value;
    const serviceType = document.getElementById("hServiceType").value;
    const type = document.getElementById("hType").value;
    const sort = document.getElementById("hSort").value;
    const r = await safeApi(() =>
      apiFetch(
        `/hospitals/search?q=${encodeURIComponent(q)}&district=${encodeURIComponent(district)}&serviceType=${encodeURIComponent(
          serviceType
        )}&type=${encodeURIComponent(type)}&sort=${encodeURIComponent(sort)}`
      )
    );
    if (!r) return;
    const out = document.getElementById("hResults");
    out.innerHTML = (r.results || [])
      .slice(0, 40)
      .map(
        (x) => `
        <div class="card" style="margin-top:10px">
          <div class="row" style="justify-content:space-between">
            <div><b>${escapeHtml(x.hospitalName)}</b> <span class="pill">${escapeHtml(x.district)}</span></div>
            <div class="row">
              <div class="pill">${formatBDT(x.priceBDT)}</div>
              <button class="btn btn--ghost" data-save-hospital="${escapeHtml(x.hospitalName)}" type="button">Save</button>
            </div>
          </div>
          <div class="help">${escapeHtml(x.serviceType || "test")} • ${escapeHtml(x.testName)} • ${
            x.available ? "Available" : "Not available"
          } • Distance: ${x.distanceKm ?? "N/A"} km • Rating: ${x.communityRating}</div>
        </div>
      `
      )
      .join("");

    document.querySelectorAll("[data-save-hospital]").forEach((b) => {
      b.onclick = async () => {
        if (!state.user) {
          toast("Login required to save");
          return navTo("/login");
        }
        const hospitalName = b.getAttribute("data-save-hospital");
        const rr = await safeApi(() => apiFetch("/users/me/save-hospital", { method: "POST", body: { hospitalName } }));
        if (rr) toast(rr.saved ? "Saved hospital" : "Removed");
      };
    });
  };

  document.getElementById("aiBudgetBtn").onclick = async () => {
    if (!requireAuth()) return;
    const testsNeeded = document.getElementById("aiTests").value;
    const budgetBDT = Number(document.getElementById("aiBudget").value);
    const district = document.getElementById("aiDistrict").value;
    const spin = document.getElementById("aiBudgetSpin");
    const out = document.getElementById("aiBudgetOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/hospitals/ai-budget", { method: "POST", body: { testsNeeded, budgetBDT, district } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("dbRecBtn").onclick = async () => {
    if (!requireAuth()) return;
    const testsNeeded = document.getElementById("dbTests").value;
    const budgetBDT = Number(document.getElementById("dbBudget").value);
    const district = document.getElementById("dbDistrict").value;
    const spin = document.getElementById("dbRecSpin");
    const out = document.getElementById("dbRecOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/hospitals/ai-recommend", { method: "POST", body: { testsNeeded, budgetBDT, district } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("manCompareBtn").onclick = async () => {
    if (!requireAuth()) return;
    const neededServices = document.getElementById("manNeeded").value;
    const budgetBDT = Number(document.getElementById("manBudget").value);
    const district = document.getElementById("manDistrict").value;
    const dataText = document.getElementById("manData").value;
    const spin = document.getElementById("manSpin");
    const out = document.getElementById("manOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() =>
      apiFetch("/hospitals/ai-compare-manual", { method: "POST", body: { neededServices, budgetBDT, district, dataText } })
    );
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("wsBtn").onclick = async () => {
    if (!requireAuth()) return;
    const neededServices = document.getElementById("wsNeeded").value;
    const budgetBDT = Number(document.getElementById("wsBudget").value);
    const district = document.getElementById("wsDistrict").value;
    const urls = document.getElementById("wsUrls").value;
    const spin = document.getElementById("wsSpin");
    const out = document.getElementById("wsOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/webscan/hospital", { method: "POST", body: { neededServices, budgetBDT, district, urls } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };
}

function renderPostCard(p) {
  const name = p.isAnonymous ? "Anonymous User" : "User";
  const verified = p.verified ? `<span class="pill" style="border-color:#bbf7d0;color:#166534">Verified</span>` : "";
  const report = p.reportFileId ? `<a class="pill" href="/api/files/${p.reportFileId}" target="_blank" rel="noreferrer">Report</a>` : "";
  return `
    <div class="card" data-post="${p._id}">
      <div class="row" style="justify-content:space-between">
        <div><b>${escapeHtml(p.diagnosisName)}</b> <span class="pill">${escapeHtml(p.category)}</span> ${verified}</div>
        <div class="pill">${formatBDT(p.totalCostBDT || 0)}</div>
      </div>
      <div class="help">By ${escapeHtml(name)} • Hospital: ${escapeHtml(p.hospitalVisited || "-")}</div>
      <div style="margin-top:10px;white-space:pre-wrap">${escapeHtml(p.recoveryExperience || "")}</div>
      <div style="margin-top:8px;color:var(--muted);white-space:pre-wrap">${escapeHtml(p.tips || "")}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn btn--ghost" data-like="${p._id}">Like (${(p.likedBy || []).length})</button>
        <button class="btn btn--ghost" data-save="${p._id}">Save</button>
        <button class="btn btn--ghost" data-comment="${p._id}">Comments (${p.commentsCount || 0})</button>
        <button class="btn btn--ghost" data-report="${p._id}">Report</button>
        ${report}
      </div>
      <div class="hidden" id="comments_${p._id}" style="margin-top:10px"></div>
    </div>
  `;
}

function bindCommunity() {
  const load = async ({ trending = false } = {}) => {
    const category = document.getElementById("postCategory").value;
    const r = await safeApi(() => apiFetch(`/posts?category=${encodeURIComponent(category)}&trending=${trending ? "1" : "0"}`));
    if (!r) return;
    const feed = document.getElementById("feed");
    feed.innerHTML = (r.posts || []).map(renderPostCard).join("");
    bindPostActions();
  };
  document.getElementById("loadFeedBtn").onclick = () => load({ trending: false });
  document.getElementById("trendBtn").onclick = () => load({ trending: true });
  load({ trending: false });

  document.getElementById("createPostBtn").onclick = async () => {
    const diagnosisName = document.getElementById("pDiag").value.trim();
    const category = document.getElementById("postCategory").value;
    const hospitalVisited = document.getElementById("pHosp").value.trim();
    const totalCostBDT = Number(document.getElementById("pCost").value || 0);
    const recoveryExperience = document.getElementById("pExp").value;
    const tips = document.getElementById("pTips").value;
    const isAnonymous = document.getElementById("pAnon").checked;
    const file = document.getElementById("pReport").files?.[0];

    const fd = new FormData();
    fd.append("diagnosisName", diagnosisName);
    fd.append("category", category);
    fd.append("hospitalVisited", hospitalVisited);
    fd.append("totalCostBDT", String(totalCostBDT));
    fd.append("recoveryExperience", recoveryExperience);
    fd.append("tips", tips);
    fd.append("isAnonymous", String(isAnonymous));
    if (file) fd.append("report", file);

    const r = await safeApi(() => apiFetch("/posts", { method: "POST", body: fd, isForm: true }));
    if (r?.post) {
      toast("Posted");
      await load({ trending: false });
    }
  };

  document.getElementById("symBtn").onclick = async () => {
    const text = document.getElementById("symText").value.trim();
    const spin = document.getElementById("symSpin");
    const out = document.getElementById("symOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/posts/ai/symptom-match", { method: "POST", body: { text } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("summCatBtn").onclick = async () => {
    const category = document.getElementById("postCategory").value;
    const spin = document.getElementById("sumSpin");
    const out = document.getElementById("catSummary");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/posts/ai/category-summary", { method: "POST", body: { category } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };
}

function bindPostActions() {
  document.querySelectorAll("[data-like]").forEach((b) => {
    b.onclick = async () => {
      const id = b.getAttribute("data-like");
      const r = await safeApi(() => apiFetch(`/posts/${id}/like`, { method: "POST", body: {} }));
      if (r) toast(r.liked ? "Liked" : "Unliked");
    };
  });
  document.querySelectorAll("[data-save]").forEach((b) => {
    b.onclick = async () => {
      const id = b.getAttribute("data-save");
      const r = await safeApi(() => apiFetch(`/posts/${id}/save`, { method: "POST", body: {} }));
      if (r) toast(r.saved ? "Saved" : "Unsaved");
    };
  });
  document.querySelectorAll("[data-report]").forEach((b) => {
    b.onclick = async () => {
      const id = b.getAttribute("data-report");
      modal(`
        <div class="label">Why are you reporting this post?</div>
        <textarea id="repReason" placeholder="Reason..."></textarea>
        <div class="modal__foot">
          <button class="btn btn--ghost" id="repCancel">Cancel</button>
          <button class="btn btn--primary" id="repSend">Report</button>
        </div>
      `);
      document.getElementById("repCancel").onclick = () => closeModal();
      document.getElementById("repSend").onclick = async () => {
        const reason = document.getElementById("repReason").value;
        const r = await safeApi(() => apiFetch(`/posts/${id}/report`, { method: "POST", body: { reason } }));
        if (r) {
          toast("Reported. Thank you.");
          closeModal();
        }
      };
    };
  });

  document.querySelectorAll("[data-comment]").forEach((b) => {
    b.onclick = async () => {
      const id = b.getAttribute("data-comment");
      const box = document.getElementById(`comments_${id}`);
      if (!box.classList.contains("hidden")) {
        box.classList.add("hidden");
        return;
      }
      const r = await safeApi(() => apiFetch(`/posts/${id}/comments`));
      if (!r) return;
      box.classList.remove("hidden");
      box.innerHTML = `
        <div class="label">Comments</div>
        ${(r.comments || [])
          .map((c) => {
            const mine = state.user && String(c.userId) === String(state.user.id || state.user._id);
            const when = c.createdAt ? new Date(c.createdAt).toLocaleString() : "";
            return `<div class="pill" style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;margin-top:8px">
              <span style="white-space:pre-wrap">${escapeHtml(c.text)} <span style="color:var(--muted)">${escapeHtml(when)}</span></span>
              ${mine || isAdmin() ? `<button class="btn btn--ghost" data-cdel="${c._id}" type="button">Delete</button>` : ""}
            </div>`;
          })
          .join("")}
        <div class="row" style="margin-top:10px">
          <input class="input" id="cmt_${id}" placeholder="Write a comment..." style="flex:1" />
          <button class="btn btn--primary" id="cmtBtn_${id}">Send</button>
        </div>
      `;
      document.getElementById(`cmtBtn_${id}`).onclick = async () => {
        const text = document.getElementById(`cmt_${id}`).value.trim();
        const rr = await safeApi(() => apiFetch(`/posts/${id}/comments`, { method: "POST", body: { text } }));
        if (rr) {
          toast("Commented");
          b.click();
          b.click();
        }
      };

      box.querySelectorAll("[data-cdel]").forEach((delBtn) => {
        delBtn.onclick = async () => {
          const cid = delBtn.getAttribute("data-cdel");
          const rr = await safeApi(() => apiFetch(`/posts/${id}/comments/${cid}`, { method: "DELETE" }));
          if (rr?.ok) {
            toast("Deleted");
            b.click();
            b.click();
          }
        };
      });
    };
  });
}

let currentConsultationId = null;
let currentDoctorChatId = null;

function renderChat(messages = []) {
  if (!messages.length) return `<div class="help">Start a chat to get AI medical assistance.</div>`;
  return messages
    .map((m) => {
      const align = m.role === "user" ? "flex-end" : "flex-start";
      const bg = m.role === "user" ? "rgba(0,166,81,.12)" : "rgba(75,163,255,.12)";
      return `<div style="display:flex;justify-content:${align};margin-top:10px">
        <div style="max-width:85%;padding:10px 12px;border-radius:14px;background:${bg};white-space:pre-wrap">${escapeHtml(
        m.text
      )}</div>
      </div>`;
    })
    .join("");
}

function bindConsult() {
  const chat = document.getElementById("chat");
  const emergencyBox = document.getElementById("emergencyBox");
  const maternalBox = document.getElementById("maternalBox");
  const tabSel = document.getElementById("cTab");

  const updatePregWeek = () => {
    const out = document.getElementById("pregWeekOut");
    const v = document.getElementById("lmpDate").value;
    if (!v) return (out.textContent = "");
    const lmp = new Date(v);
    const diffDays = Math.floor((Date.now() - lmp.getTime()) / (1000 * 60 * 60 * 24));
    const week = Math.max(0, Math.floor(diffDays / 7) + 1);
    out.textContent = `Estimated pregnancy week: ${week}`;
  };

  const updateMaternalVisibility = () => {
    const isMat = tabSel.value === "Maternal Health";
    maternalBox.classList.toggle("hidden", !isMat);
  };

  tabSel.onchange = () => {
    updateMaternalVisibility();
  };
  updateMaternalVisibility();

  const lmpInput = document.getElementById("lmpDate");
  if (lmpInput) lmpInput.onchange = updatePregWeek;

  const clinicBtn = document.getElementById("mClinicBtn");
  if (clinicBtn) {
    clinicBtn.onclick = async () => {
      const district = document.getElementById("mDistrict").value;
      const spin = document.getElementById("mClinicSpin");
      const out = document.getElementById("mClinicOut");
      spin.classList.remove("hidden");
      out.textContent = "";
      const r = await safeApi(() => apiFetch("/consultations/maternal/clinic-finder", { method: "POST", body: { district } }));
      spin.classList.add("hidden");
      if (r?.text) out.textContent = r.text;
    };
  }

  const loadLatest = async () => {
    const r = await safeApi(() => apiFetch("/consultations"));
    if (!r) return;
    const latest = r.consultations?.[0];
    if (!latest) {
      currentConsultationId = null;
      chat.innerHTML = renderChat([]);
      return;
    }
    currentConsultationId = latest._id;
    chat.innerHTML = renderChat(latest.messages || []);
    emergencyBox.classList.toggle("hidden", !latest.emergencyFlag);
  };

  document.getElementById("cStartBtn").onclick = async () => {
    const topicTab = document.getElementById("cTab").value;
    const r = await safeApi(() => apiFetch("/consultations/start", { method: "POST", body: { topicTab } }));
    if (r?.consultation) {
      currentConsultationId = r.consultation._id;
      chat.innerHTML = renderChat([]);
      toast("Chat started");
    }
  };
  document.getElementById("cLoadBtn").onclick = loadLatest;

  document.getElementById("cSendBtn").onclick = async () => {
    if (!currentConsultationId) return toast("Start a chat first");
    const input = document.getElementById("cInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    chat.innerHTML += `<div style="display:flex;justify-content:flex-end;margin-top:10px"><div style="max-width:85%;padding:10px 12px;border-radius:14px;background:rgba(0,166,81,.12);white-space:pre-wrap">${escapeHtml(
      text
    )}</div></div>`;
    const spin = document.getElementById("cSpin");
    spin.classList.remove("hidden");
    const r = await safeApi(() => apiFetch(`/consultations/${currentConsultationId}/message`, { method: "POST", body: { text } }));
    spin.classList.add("hidden");
    if (!r) return;
    chat.innerHTML += `<div style="display:flex;justify-content:flex-start;margin-top:10px"><div style="max-width:85%;padding:10px 12px;border-radius:14px;background:rgba(75,163,255,.12);white-space:pre-wrap">${escapeHtml(
      r.aiText
    )}</div></div>`;
    emergencyBox.classList.toggle("hidden", !r.emergency);
    chat.scrollTop = chat.scrollHeight;
  };

  document.getElementById("cSummaryBtn").onclick = async () => {
    if (!currentConsultationId) return toast("Start a chat first");
    const spin = document.getElementById("cSumSpin");
    const out = document.getElementById("cSummaryOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch(`/consultations/${currentConsultationId}/doctor-summary`, { method: "POST", body: {} }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  loadLatest();

  // Real doctor chat
  const docSelect = document.getElementById("docSelect");
  const docChat = document.getElementById("docChat");
  const docSpin = document.getElementById("docSpin");

  const renderDocChat = (messages = []) => {
    if (!messages.length) return `<div class="help">Start a doctor chat to talk with a real doctor.</div>`;
    return messages
      .map((m) => {
        const align = m.role === "user" ? "flex-end" : "flex-start";
        const bg = m.role === "user" ? "rgba(0,166,81,.12)" : "rgba(99,102,241,.12)";
        return `<div style="display:flex;justify-content:${align};margin-top:10px">
          <div style="max-width:85%;padding:10px 12px;border-radius:14px;background:${bg};white-space:pre-wrap">${escapeHtml(m.text)}</div>
        </div>`;
      })
      .join("");
  };

  const loadDoctors = async () => {
    const r = await safeApi(() => apiFetch("/doctors"));
    if (!r) return;
    const docs = r.doctors || [];
    docSelect.innerHTML =
      docs.length === 0
        ? `<option value="">No doctors available</option>`
        : docs
            .map((d) => `<option value="${d.userId}">${escapeHtml(d.fullName)} — ${escapeHtml(d.specialty)} (${escapeHtml(d.district || "")})</option>`)
            .join("");
  };

  const loadChat = async (id) => {
    if (!id) return (docChat.innerHTML = renderDocChat([]));
    const r = await safeApi(() => apiFetch(`/doctor-chats/${id}`));
    if (!r) return;
    docChat.innerHTML = renderDocChat(r.chat.messages || []);
  };

  document.getElementById("docStartBtn").onclick = async () => {
    const doctorUserId = docSelect.value;
    if (!doctorUserId) return toast("Select a doctor");
    const r = await safeApi(() => apiFetch("/doctor-chats/start", { method: "POST", body: { doctorUserId } }));
    if (r?.chat?._id) {
      currentDoctorChatId = r.chat._id;
      await loadChat(currentDoctorChatId);
      toast("Doctor chat opened");
    }
  };

  document.getElementById("docSendBtn").onclick = async () => {
    if (!currentDoctorChatId) return toast("Start a doctor chat first");
    const input = document.getElementById("docInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    docSpin.classList.remove("hidden");
    const r = await safeApi(() => apiFetch(`/doctor-chats/${currentDoctorChatId}/message`, { method: "POST", body: { text } }));
    docSpin.classList.add("hidden");
    if (r?.chat) docChat.innerHTML = renderDocChat(r.chat.messages || []);
  };

  loadDoctors();
}

function bindDoctorPortal() {
  const sel = document.getElementById("dchatSelect");
  const box = document.getElementById("dchatBox");

  const renderDocChat = (messages = []) => {
    if (!messages.length) return `<div class="help">No messages yet.</div>`;
    return messages
      .map((m) => {
        const align = m.role === "doctor" ? "flex-end" : "flex-start";
        const bg = m.role === "doctor" ? "rgba(99,102,241,.12)" : "rgba(0,166,81,.12)";
        return `<div style="display:flex;justify-content:${align};margin-top:10px">
          <div style="max-width:85%;padding:10px 12px;border-radius:14px;background:${bg};white-space:pre-wrap">${escapeHtml(m.text)}</div>
        </div>`;
      })
      .join("");
  };

  const loadAssigned = async () => {
    const r = await safeApi(() => apiFetch("/doctor-chats/assigned"));
    if (!r) return;
    const chats = r.chats || [];
    sel.innerHTML =
      chats.length === 0
        ? `<option value="">No chats</option>`
        : chats.map((c) => `<option value="${c._id}">${c._id} • ${escapeHtml(c.status)} • ${new Date(c.updatedAt).toLocaleString()}</option>`).join("");
    if (chats[0]?._id) {
      sel.value = sel.value || chats[0]._id;
      await loadChat(sel.value);
    } else {
      box.innerHTML = renderDocChat([]);
    }
  };

  const loadChat = async (id) => {
    if (!id) return;
    const r = await safeApi(() => apiFetch(`/doctor-chats/${id}`));
    if (!r) return;
    box.innerHTML = renderDocChat(r.chat.messages || []);
  };

  sel.onchange = () => loadChat(sel.value);
  document.getElementById("dchatRefresh").onclick = loadAssigned;

  document.getElementById("dchatSend").onclick = async () => {
    const id = sel.value;
    const text = document.getElementById("dchatInput").value.trim();
    if (!id) return toast("No chat selected");
    if (!text) return;
    document.getElementById("dchatInput").value = "";
    const r = await safeApi(() => apiFetch(`/doctor-chats/${id}/message`, { method: "POST", body: { text } }));
    if (r?.chat) box.innerHTML = renderDocChat(r.chat.messages || []);
  };

  loadAssigned();
}

function bindPharmacy() {
  const renderResults = (items) => {
    return (items || [])
      .slice(0, 40)
      .map((x) => {
        const p = x.pharmacy || {};
        const stock = x.quantityAvailable > 0 ? `<span class="pill" style="border-color:#bbf7d0;color:#166534">In stock</span>` : `<span class="pill" style="border-color:#fecaca;color:#991b1b">Out of stock</span>`;
        return `
          <div class="card" style="margin-top:10px">
            <div class="row" style="justify-content:space-between">
              <div><b>${escapeHtml(x.drugName)}</b> ${stock}</div>
              <div class="pill">${formatBDT(x.pricePerUnitBDT)} / ${escapeHtml(x.unit || "unit")}</div>
            </div>
            <div class="help">${escapeHtml(p.shopName || "")} • ${escapeHtml(p.district || "")} • ${escapeHtml(p.contactNumber || "")}</div>
            <div class="help">Generic: ${escapeHtml(x.genericName || "-")} • Brand: ${escapeHtml(x.brandName || "-")}</div>
          </div>
        `;
      })
      .join("");
  };

  document.getElementById("dSearchBtn").onclick = async () => {
    const q = document.getElementById("dQuery").value.trim();
    const district = document.getElementById("dDistrict").value;
    const r = await safeApi(() => apiFetch(`/drugs/search?q=${encodeURIComponent(q)}&district=${encodeURIComponent(district)}&inStock=0`));
    if (!r) return;
    document.getElementById("dResults").innerHTML = renderResults(r.results);
  };

  document.getElementById("drugAIbtn").onclick = async () => {
    const drugName = document.getElementById("drugNameAI").value.trim();
    const spin = document.getElementById("drugAISpin");
    const out = document.getElementById("drugAIOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/drugs/ai/advisor", { method: "POST", body: { drugName } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("manMedBtn").onclick = async () => {
    const neededMedicines = document.getElementById("manMedNeeded").value;
    const district = document.getElementById("dDistrict").value;
    const dataText = document.getElementById("manMedData").value;
    const spin = document.getElementById("manMedSpin");
    const out = document.getElementById("manMedOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() =>
      apiFetch("/drugs/ai-compare-manual", { method: "POST", body: { neededMedicines, district, dataText } })
    );
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("wsMedBtn").onclick = async () => {
    const neededMedicines = document.getElementById("wsMedNeeded").value;
    const district = document.getElementById("dDistrict").value;
    const urls = document.getElementById("wsMedUrls").value;
    const spin = document.getElementById("wsMedSpin");
    const out = document.getElementById("wsMedOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/webscan/pharmacy", { method: "POST", body: { neededMedicines, district, urls } }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  const renderAlertRow = (a) => {
    const stockBadge = a.inStock
      ? `<span class="pill" style="border-color:#bbf7d0;color:#166534">In stock</span>`
      : `<span class="pill" style="border-color:#fecaca;color:#991b1b">Not in stock</span>`;
    const matchLines = (a.matches || [])
      .slice(0, 3)
      .map(
        (m) =>
          `<div class="help">→ ${escapeHtml(m.drugName)} at ${escapeHtml(m.pharmacyName || "Pharmacy")} (${formatBDT(m.pricePerUnitBDT)})</div>`
      )
      .join("");
    return `<div class="card" style="margin-top:8px;padding:10px">
      <div class="row" style="justify-content:space-between;align-items:center">
        <span><b>${escapeHtml(a.drugQuery)}</b> ${a.district ? "• " + escapeHtml(a.district) : ""} ${stockBadge}</span>
        <button class="btn btn--ghost" data-delalert="${a._id}" type="button">Remove</button>
      </div>
      ${matchLines}
    </div>`;
  };

  const loadAlerts = async () => {
    const r = await safeApi(() => apiFetch("/drugs/alerts"));
    if (!r) return;
    const help = document.getElementById("alertHelp");
    if (help) {
      help.textContent = r.emailConfigured
        ? "Matches shown below. Email sent once when a medicine becomes available."
        : "Matches shown below. Configure SMTP on the server to enable email alerts.";
    }
    const list = document.getElementById("alertList");
    list.innerHTML =
      (r.alerts || []).length === 0
        ? `<div class="help">No alerts yet.</div>`
        : (r.alerts || []).map(renderAlertRow).join("");
    document.querySelectorAll("[data-delalert]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-delalert");
        const rr = await safeApi(() => apiFetch(`/drugs/alerts/${id}`, { method: "DELETE" }));
        if (rr?.ok) loadAlerts();
      };
    });
  };

  document.getElementById("alertCheckBtn").onclick = async () => {
    const r = await safeApi(() => apiFetch("/drugs/alerts/check", { method: "POST", body: {} }));
    if (!r) return;
    if (r.emailedCount > 0) toast(`Checked alerts — ${r.emailedCount} email(s) sent`);
    else toast("Alerts updated");
    const list = document.getElementById("alertList");
    list.innerHTML =
      (r.alerts || []).length === 0
        ? `<div class="help">No alerts yet.</div>`
        : (r.alerts || []).map(renderAlertRow).join("");
    document.querySelectorAll("[data-delalert]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-delalert");
        const rr = await safeApi(() => apiFetch(`/drugs/alerts/${id}`, { method: "DELETE" }));
        if (rr?.ok) loadAlerts();
      };
    });
  };

  document.getElementById("alertAddBtn").onclick = async () => {
    const drugQuery = document.getElementById("alertQuery").value.trim();
    const district = document.getElementById("dDistrict").value;
    if (!drugQuery) return toast("Type a drug name first");
    const r = await safeApi(() => apiFetch("/drugs/alerts", { method: "POST", body: { drugQuery, district } }));
    if (r?.alert) {
      toast(r.alert.inStock ? (r.emailed ? "Alert saved — in stock, email sent" : "Alert saved — already in stock") : "Alert saved");
      document.getElementById("alertQuery").value = "";
      loadAlerts();
    }
  };

  const loadPartnerBox = async () => {
    const box = document.getElementById("partnerBox");
    const r = await safeApi(() => apiFetch("/pharmacies/my"));
    if (!r) return;
    if (!r.pharmacy) {
      box.innerHTML = `
        <p class="card__muted">Register as a Pharmacy Partner (requires admin approval).</p>
        <div class="label">Shop name</div><input class="input" id="ppName"/>
        <div class="label">Address</div><input class="input" id="ppAddr"/>
        <div class="row">
          <div style="flex:1"><div class="label">${t("district")}</div><select id="ppDistrict">${districtOptions(
        state.user?.district || "Dhaka"
      )}</select></div>
          <div style="flex:1"><div class="label">Contact</div><input class="input" id="ppContact"/></div>
        </div>
        <div class="label">Opening hours</div><input class="input" id="ppHours" placeholder="10am - 10pm"/>
        <div class="row" style="margin-top:12px"><button class="btn btn--primary" id="ppRegBtn">Submit</button></div>
      `;
      document.getElementById("ppRegBtn").onclick = async () => {
        const body = {
          shopName: document.getElementById("ppName").value.trim(),
          address: document.getElementById("ppAddr").value.trim(),
          district: document.getElementById("ppDistrict").value,
          contactNumber: document.getElementById("ppContact").value.trim(),
          openingHours: document.getElementById("ppHours").value.trim()
        };
        const rr = await safeApi(() => apiFetch("/pharmacies/register", { method: "POST", body }));
        if (rr?.pharmacy) {
          toast("Submitted for admin approval");
          loadPartnerBox();
        }
      };
      return;
    }

    const DRUG_CATEGORIES = ["Antibiotic", "Diabetes", "Heart", "Painkiller", "Vitamin", "Maternal", "Child", "Skin", "Eye", "Other"];
    box.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <div><b>${escapeHtml(r.pharmacy.shopName)}</b> <span class="pill">${escapeHtml(r.pharmacy.district)}</span></div>
        <div class="pill">${r.pharmacy.approved ? "Approved" : "Pending approval"}</div>
      </div>
      ${r.pharmacy.approved ? "" : `<p class="help">Your pharmacy is pending admin approval. Your inventory won't appear in public search until approved.</p>`}
      <div class="card" style="margin-top:12px;background:#ffffff">
        <b>Add / update inventory</b>
        <div class="row" style="margin-top:8px">
          <div style="flex:1"><div class="label">Drug name</div><input class="input" id="invName" placeholder="Napa 500mg"/></div>
          <div style="flex:1"><div class="label">Category</div><select id="invCategory">${DRUG_CATEGORIES.map(
            (c) => `<option value="${c}">${c}</option>`
          ).join("")}</select></div>
        </div>
        <div class="row">
          <div style="flex:1"><div class="label">Generic name</div><input class="input" id="invGeneric" placeholder="Paracetamol"/></div>
          <div style="flex:1"><div class="label">Brand name</div><input class="input" id="invBrand" placeholder="Napa"/></div>
        </div>
        <div class="row">
          <div style="flex:1"><div class="label">Price (BDT)</div><input class="input" id="invPrice" type="number" min="0" step="0.01" value="0"/></div>
          <div style="flex:1"><div class="label">Unit</div><input class="input" id="invUnit" placeholder="tablet"/></div>
          <div style="flex:1"><div class="label">Quantity in stock</div><input class="input" id="invQty" type="number" min="0" value="0"/></div>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn--primary" id="invAddBtn" type="button">Add drug</button>
          <button class="btn btn--ghost hidden" id="invCancelEditBtn" type="button">Cancel edit</button>
        </div>
      </div>
      <div id="invList" style="margin-top:12px"></div>
    `;

    let editingDrugId = null;

    const fillInvForm = (d) => {
      document.getElementById("invName").value = d?.drugName || "";
      document.getElementById("invGeneric").value = d?.genericName || "";
      document.getElementById("invBrand").value = d?.brandName || "";
      document.getElementById("invCategory").value = d?.category || DRUG_CATEGORIES[0];
      document.getElementById("invPrice").value = d?.pricePerUnitBDT ?? 0;
      document.getElementById("invUnit").value = d?.unit || "";
      document.getElementById("invQty").value = d?.quantityAvailable ?? 0;
    };

    const clearInvForm = () => {
      editingDrugId = null;
      fillInvForm(null);
      document.getElementById("invAddBtn").textContent = "Add drug";
      document.getElementById("invCancelEditBtn").classList.add("hidden");
    };

    document.getElementById("invCancelEditBtn").onclick = clearInvForm;

    const loadInventory = async () => {
      const listEl = document.getElementById("invList");
      const inv = await safeApi(() => apiFetch("/drugs/mine"));
      if (!inv) return;
      const drugs = inv.drugs || [];
      listEl.innerHTML = drugs.length === 0
        ? `<div class="help">No drugs in your inventory yet. Add your first medicine above.</div>`
        : drugs
            .map((d) => {
              const stock = d.quantityAvailable > 0
                ? `<span class="pill" style="border-color:#bbf7d0;color:#166534">In stock (${d.quantityAvailable})</span>`
                : `<span class="pill" style="border-color:#fecaca;color:#991b1b">Out of stock</span>`;
              return `
                <div class="card" style="margin-top:10px" data-invrow="${d._id}">
                  <div class="row" style="justify-content:space-between">
                    <div><b>${escapeHtml(d.drugName)}</b> ${stock}</div>
                    <div class="row" style="gap:8px">
                      <span class="pill">${formatBDT(d.pricePerUnitBDT)} / ${escapeHtml(d.unit || "unit")}</span>
                      <button class="btn btn--ghost" data-editinv="${d._id}" type="button">Edit</button>
                      <button class="btn btn--ghost" data-delinv="${d._id}" type="button">Delete</button>
                    </div>
                  </div>
                  <div class="help">${escapeHtml(d.category || "")} • Generic: ${escapeHtml(d.genericName || "-")} • Brand: ${escapeHtml(d.brandName || "-")}</div>
                </div>`;
            })
            .join("");
      listEl.querySelectorAll("[data-delinv]").forEach((b) => {
        b.onclick = async () => {
          const id = b.getAttribute("data-delinv");
          const rr = await safeApi(() => apiFetch(`/drugs/${id}`, { method: "DELETE" }));
          if (rr?.ok) {
            toast("Drug removed");
            if (editingDrugId === id) clearInvForm();
            loadInventory();
          }
        };
      });
      listEl.querySelectorAll("[data-editinv]").forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute("data-editinv");
          const drug = drugs.find((x) => String(x._id) === String(id));
          if (!drug) return;
          editingDrugId = id;
          fillInvForm(drug);
          document.getElementById("invAddBtn").textContent = "Save changes";
          document.getElementById("invCancelEditBtn").classList.remove("hidden");
          document.getElementById("invName").focus();
        };
      });
    };

    document.getElementById("invAddBtn").onclick = async () => {
      const body = {
        drugName: document.getElementById("invName").value.trim(),
        genericName: document.getElementById("invGeneric").value.trim(),
        brandName: document.getElementById("invBrand").value.trim(),
        category: document.getElementById("invCategory").value,
        pricePerUnitBDT: Number(document.getElementById("invPrice").value),
        unit: document.getElementById("invUnit").value.trim() || "unit",
        quantityAvailable: Number(document.getElementById("invQty").value)
      };
      if (!body.drugName) return toast("Enter a drug name");
      if (!Number.isFinite(body.pricePerUnitBDT) || body.pricePerUnitBDT < 0) return toast("Enter a valid price");
      const rr = await safeApi(() =>
        editingDrugId
          ? apiFetch(`/drugs/${editingDrugId}`, { method: "PATCH", body })
          : apiFetch("/drugs", { method: "POST", body })
      );
      if (rr?.drug) {
        toast(editingDrugId ? "Drug updated" : "Drug added");
        clearInvForm();
        loadInventory();
      }
    };

    loadInventory();
  };

  loadPartnerBox();
  loadAlerts();
}

function bindPet() {
  document.getElementById("petAIbtn").onclick = async () => {
    const body = {
      monthlyBudgetBDT: Number(document.getElementById("petBudget").value),
      livingSituation: document.getElementById("petLiving").value,
      district: document.getElementById("petDistrict").value,
      familySize: Number(document.getElementById("petFamily").value),
      experience: document.getElementById("petExp").value
    };
    const spin = document.getElementById("petAISpin");
    const out = document.getElementById("petAIOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/pets/ai/pet-advisor", { method: "POST", body }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  const load = async () => {
    const district = document.getElementById("adDistrict").value;
    const petType = document.getElementById("adType").value;
    const r = await safeApi(() => apiFetch(`/pets/adoptions?district=${encodeURIComponent(district)}&petType=${encodeURIComponent(petType)}`));
    if (!r) return;
    const list = document.getElementById("adList");
    list.innerHTML = (r.posts || [])
      .map((p) => {
        const img = p.photoFileId ? `<img src="/api/files/${p.photoFileId}" alt="pet" style="width:100%;border-radius:14px;border:1px solid var(--border);max-height:240px;object-fit:cover" />` : "";
        return `
          <div class="card" style="margin-top:10px">
            ${img}
            <div class="row" style="justify-content:space-between;margin-top:10px">
              <div><b>${escapeHtml(p.petType)}</b> <span class="pill">${escapeHtml(p.district)}</span></div>
              <div class="pill">${p.vaccinated ? "Vaccinated" : "Not vaccinated"}</div>
            </div>
            <div class="help">Age: ${Number(p.ageMonths || 0)} months • Breed: ${escapeHtml(p.breed || "-")}</div>
            <div class="help">Health: ${escapeHtml(p.healthStatus || "-")}</div>
            <div class="help">Contact: ${escapeHtml(p.contact)}</div>
          </div>
        `;
      })
      .join("");
  };
  document.getElementById("loadAdBtn").onclick = load;
  load();

  document.getElementById("adMatchBtn").onclick = async () => {
    const body = {
      district: document.getElementById("adDistrict").value,
      monthlyBudgetBDT: Number(document.getElementById("petBudget").value),
      lifestyle: document.getElementById("petLiving").value,
      petPreference: document.getElementById("adType").value || "Any"
    };
    const spin = document.getElementById("adMatchSpin");
    const out = document.getElementById("adMatchOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/pets/ai/adoption-match", { method: "POST", body }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  document.getElementById("postPetBtn").onclick = async () => {
    const fd = new FormData();
    fd.append("petType", document.getElementById("newPetType").value);
    fd.append("ageMonths", document.getElementById("newPetAge").value);
    fd.append("breed", document.getElementById("newPetBreed").value.trim());
    fd.append("district", document.getElementById("newPetDistrict").value);
    fd.append("locationDetails", document.getElementById("newPetLoc").value.trim());
    fd.append("vaccinated", String(document.getElementById("newPetVacc").checked));
    fd.append("healthStatus", document.getElementById("newPetHealth").value);
    fd.append("reasonForAdoption", document.getElementById("newPetReason").value);
    fd.append("contact", document.getElementById("newPetContact").value.trim());
    const f = document.getElementById("newPetPhoto").files?.[0];
    if (f) fd.append("photo", f);
    const r = await safeApi(() => apiFetch("/pets/adoptions", { method: "POST", body: fd, isForm: true }));
    if (r?.post) {
      toast("Posted for adoption");
      load();
    }
  };
}

function renderHealthCardHtml(card, { showQr = false, shareUrl = "" } = {}) {
  const cond = (card.knownConditions || []).join(", ") || "—";
  const allergy = (card.allergies || []).join(", ") || "—";
  const qr =
    showQr && shareUrl
      ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
          shareUrl
        )}" alt="QR" width="160" height="160" style="border-radius:8px"/>` 
      : "";
  return `
    <div class="health-card-inner">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-size:1.25rem;font-weight:800;color:var(--primary)">🩺 Emergency Health Card</div>
          <div style="font-size:1.1rem;font-weight:700;margin-top:6px">${escapeHtml(card.fullName || "")}</div>
          <div class="help">${escapeHtml(card.district || "")} • ${escapeHtml(String(card.age || ""))} • ${escapeHtml(card.gender || "")}</div>
        </div>
        ${qr}
      </div>
      <div class="row" style="margin-top:12px;gap:12px;flex-wrap:wrap">
        <div class="pill" style="font-size:1rem"><b>Blood:</b> ${escapeHtml(card.bloodGroup || "—")}</div>
      </div>
      <div style="margin-top:10px"><b>Allergies:</b> ${escapeHtml(allergy)}</div>
      <div style="margin-top:6px"><b>Conditions:</b> ${escapeHtml(cond)}</div>
      <div style="margin-top:10px;padding:10px;background:#fef2f2;border-radius:10px;border:1px solid #fecaca">
        <b>Emergency contact:</b> ${escapeHtml(card.emergencyContactName || "—")} — ${escapeHtml(card.emergencyContactPhone || "—")}
      </div>
      <div class="help" style="margin-top:10px">Call <b>999</b> for national emergency • <b>16000</b> DGDA hotline</div>
    </div>`;
}

function bindSafety() {
  const medicines = [];

  const renderChips = () => {
    const el = document.getElementById("medChips");
    el.innerHTML = medicines.length
      ? medicines
          .map(
            (m, i) =>
              `<span class="pill" style="display:inline-flex;align-items:center;gap:6px">${escapeHtml(m)} <button type="button" data-rmmed="${i}" class="btn btn--ghost" style="padding:2px 6px">×</button></span>`
          )
          .join("")
      : `<span class="help">No medicines added yet.</span>`;
    el.querySelectorAll("[data-rmmed]").forEach((b) => {
      b.onclick = () => {
        medicines.splice(Number(b.getAttribute("data-rmmed")), 1);
        renderChips();
      };
    });
  };

  document.getElementById("medAddBtn").onclick = () => {
    const v = document.getElementById("medInput").value.trim();
    if (!v) return;
    medicines.push(v);
    document.getElementById("medInput").value = "";
    renderChips();
  };
  document.getElementById("medInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("medAddBtn").click();
  });
  renderChips();

  document.getElementById("medCheckBtn").onclick = async () => {
    if (medicines.length < 2) return toast("Add at least 2 medicines");
    const spin = document.getElementById("medCheckSpin");
    const out = document.getElementById("medCheckOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() =>
      apiFetch("/safety/interactions", { method: "POST", body: { medicines, useProfileContext: true } })
    );
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };

  const loadHealthCard = async () => {
    const r = await safeApi(() => apiFetch("/safety/health-card"));
    if (!r?.healthCard) return;
    const hc = r.healthCard;
    const preview = document.getElementById("hcPreview");
    const shareBox = document.getElementById("hcShareBox");
    const shareBtn = document.getElementById("hcShareBtn");
    const disableBtn = document.getElementById("hcDisableShareBtn");

    preview.innerHTML = renderHealthCardHtml(
      {
        fullName: state.user?.fullName,
        district: state.user?.district,
        age: state.user?.age,
        gender: state.user?.gender,
        bloodGroup: hc.bloodGroup,
        allergies: hc.allergies,
        knownConditions: hc.knownConditions,
        emergencyContactName: hc.emergencyContactName,
        emergencyContactPhone: hc.emergencyContactPhone
      },
      { showQr: hc.enabled, shareUrl: hc.shareUrl }
    );

    if (hc.enabled && hc.shareUrl) {
      shareBox.innerHTML = `
        <div class="label">Share link (show QR to hospital staff)</div>
        <input class="input" readonly value="${escapeHtml(hc.shareUrl)}" id="hcShareUrl"/>
        <div class="row" style="margin-top:8px">
          <button class="btn btn--ghost" id="hcCopyBtn" type="button">Copy link</button>
          <button class="btn btn--ghost" id="hcPrintBtn" type="button">Print card</button>
        </div>`;
      document.getElementById("hcCopyBtn").onclick = () => {
        navigator.clipboard.writeText(hc.shareUrl).then(() => toast("Link copied"));
      };
      document.getElementById("hcPrintBtn").onclick = () => window.print();
      shareBtn.classList.add("hidden");
      disableBtn.classList.remove("hidden");
    } else {
      shareBox.innerHTML = `<div class="help">Enable sharing to generate a QR code link for emergencies.</div>`;
      shareBtn.classList.remove("hidden");
      disableBtn.classList.add("hidden");
    }
  };

  const saveHealthCard = async () => {
    const body = {
      bloodGroup: document.getElementById("hcBlood").value.trim(),
      emergencyContactName: document.getElementById("hcEmName").value.trim(),
      emergencyContactPhone: document.getElementById("hcEmPhone").value.trim(),
      allergies: document.getElementById("hcAllergies").value.trim(),
      knownConditions: document.getElementById("hcConditions").value.trim()
    };
    const r = await safeApi(() => apiFetch("/safety/health-card", { method: "PATCH", body }));
    if (r?.ok) {
      toast("Health card saved");
      await refreshAuth();
      loadHealthCard();
      return true;
    }
    return false;
  };

  document.getElementById("hcSaveBtn").onclick = saveHealthCard;

  document.getElementById("hcShareBtn").onclick = async () => {
    await saveHealthCard();
    const r = await safeApi(() => apiFetch("/safety/health-card/share", { method: "POST", body: {} }));
    if (r?.shareUrl) {
      toast("Share link enabled");
      loadHealthCard();
    }
  };

  document.getElementById("hcDisableShareBtn").onclick = async () => {
    const r = await safeApi(() => apiFetch("/safety/health-card/share/disable", { method: "POST", body: {} }));
    if (r) {
      toast("Sharing disabled");
      loadHealthCard();
    }
  };

  loadHealthCard();
}

function bindMyHealth() {
  const box = document.getElementById("myDonorStatus");
  if (!box) return;
  safeApi(() => apiFetch("/blood-donors/me")).then((r) => {
    if (!r) return;
    if (r.listing) {
      const d = r.listing;
      box.innerHTML = `
        <div class="row" style="justify-content:space-between;align-items:center">
          <div>
            <b>Blood donor:</b> you are listed as <span class="pill">${escapeHtml(d.bloodGroup)}</span>
            in ${escapeHtml(d.district)} — ${d.available ? "Available" : "Unavailable"}
          </div>
          <button class="btn btn--ghost" data-go="/blood?tab=register" type="button">Edit</button>
        </div>`;
    } else {
      box.innerHTML = `
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <b>Become a blood donor</b>
            <p class="help" style="margin:6px 0 0">One registration helps families in emergencies across Bangladesh.</p>
          </div>
          <button class="btn btn--primary" data-go="/blood?tab=register" type="button">${t("register_as_donor")}</button>
        </div>`;
    }
    document.querySelectorAll("#myDonorStatus [data-go]").forEach((b) => {
      b.onclick = () => navTo(b.getAttribute("data-go"));
    });
  });
}

function bindBlood() {
  const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  const showBdTab = (tab) => {
    document.getElementById("bdPanelFind")?.classList.toggle("hidden", tab !== "find");
    document.getElementById("bdPanelRegister")?.classList.toggle("hidden", tab !== "register");
    document.getElementById("bdTabFind")?.classList.toggle("btn--primary", tab === "find");
    document.getElementById("bdTabFind")?.classList.toggle("btn--ghost", tab !== "find");
    document.getElementById("bdTabRegister")?.classList.toggle("btn--primary", tab === "register");
    document.getElementById("bdTabRegister")?.classList.toggle("btn--ghost", tab !== "register");
  };
  document.getElementById("bdTabFind")?.addEventListener("click", () => showBdTab("find"));
  document.getElementById("bdTabRegister")?.addEventListener("click", () => {
    showBdTab("register");
    loadMyListing();
  });
  if (route().query.tab === "register") {
    showBdTab("register");
  }

  const renderDonors = (r) => {
    const el = document.getElementById("bdResults");
    const compatEl = document.getElementById("bdCompat");
    if (!r) return;
    if (r.compatibility?.canReceiveFrom?.length) {
      compatEl.innerHTML = `<b>Patient needs ${escapeHtml(document.getElementById("bdNeedGroup").value)}:</b> showing donors with groups ${(r.donorGroupsSearched || r.compatibility.canReceiveFrom).map((g) => `<span class="pill">${g}</span>`).join(" ")}`;
    }
    const donors = r.donors || [];
    el.innerHTML =
      donors.length === 0
        ? `<div class="help">No donors listed yet for this search. Try another district or register below to help others.</div>`
        : donors
            .map((d) => {
              const avail = d.available
                ? `<span class="pill" style="border-color:#bbf7d0;color:#166534">Available</span>`
                : `<span class="pill" style="border-color:#fecaca;color:#991b1b">Unavailable</span>`;
              return `
                <div class="card" style="margin-top:10px">
                  <div class="row" style="justify-content:space-between">
                    <div><b>${escapeHtml(d.fullName)}</b> <span class="pill">${escapeHtml(d.bloodGroup)}</span> ${avail}</div>
                  </div>
                  <div class="help">${escapeHtml(d.district)}${d.area ? " • " + escapeHtml(d.area) : ""}</div>
                  <div class="row" style="margin-top:8px">
                    <a class="btn btn--primary" href="tel:${escapeHtml(d.phone)}">Call ${escapeHtml(d.phone)}</a>
                  </div>
                  ${d.notes ? `<div class="help">${escapeHtml(d.notes)}</div>` : ""}
                </div>`;
            })
            .join("");
  };

  document.getElementById("bdSearchBtn").onclick = async () => {
    const bloodGroup = document.getElementById("bdNeedGroup").value;
    const district = document.getElementById("bdNeedDistrict").value;
    const r = await safeApi(() =>
      apiFetch(`/blood-donors/search?bloodGroup=${encodeURIComponent(bloodGroup)}&district=${encodeURIComponent(district)}`)
    );
    renderDonors(r);
  };

  document.getElementById("bdAiBtn").onclick = async () => {
    const spin = document.getElementById("bdAiSpin");
    const out = document.getElementById("bdAiOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() =>
      apiFetch("/blood-donors/ai/urgent-guide", {
        method: "POST",
        body: {
          bloodGroup: document.getElementById("bdAiGroup").value,
          district: document.getElementById("bdAiDistrict").value,
          patientAge: document.getElementById("bdAiAge").value.trim(),
          unitsNeeded: document.getElementById("bdAiUnits").value.trim()
        }
      })
    );
    spin.classList.add("hidden");
    if (r?.text) {
      out.textContent = r.text;
      if (r.donors?.length) renderDonors({ donors: r.donors, compatibility: r.compatibility });
    }
  };

  const loadMyListing = async () => {
    const box = document.getElementById("bdMyListing");
    const r = await safeApi(() => apiFetch("/blood-donors/me"));
    const u = state.user || {};
    if (!r) return;

    if (r.listing) {
      const d = r.listing;
      box.innerHTML = `
        <div class="row" style="justify-content:space-between">
          <div><b>Your listing:</b> ${escapeHtml(d.bloodGroup)} • ${escapeHtml(d.district)} ${d.available ? "• Available" : "• Unavailable"}</div>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn btn--ghost" id="bdToggleBtn" type="button">${d.available ? "Mark unavailable" : "Mark available"}</button>
          <button class="btn btn--ghost" id="bdRemoveBtn" type="button">Remove listing</button>
        </div>
        <p class="help">Update details below and save again to change phone or area.</p>`;
      document.getElementById("bdToggleBtn").onclick = async () => {
        const rr = await safeApi(() =>
          apiFetch("/blood-donors/availability", { method: "PATCH", body: { available: !d.available } })
        );
        if (rr?.listing) {
          toast("Updated");
          loadMyListing();
        }
      };
      document.getElementById("bdRemoveBtn").onclick = async () => {
        const rr = await safeApi(() => apiFetch("/blood-donors/me", { method: "DELETE" }));
        if (rr?.ok) {
          toast("Listing removed");
          loadMyListing();
        }
      };
    }

    box.innerHTML += `
      <div class="row" style="margin-top:10px">
        <div style="flex:1"><div class="label">Your blood group</div>
          <select id="bdRegGroup">${groups.map((g) => `<option value="${g}" ${r.listing?.bloodGroup === g ? "selected" : ""}>${g}</option>`).join("")}</select>
        </div>
        <div style="flex:1"><div class="label">${t("district")}</div>
          <select id="bdRegDistrict">${districtOptions(r.listing?.district || u.district || "Dhaka")}</select>
        </div>
      </div>
      <div class="row">
        <div style="flex:1"><div class="label">Contact phone</div><input class="input" id="bdRegPhone" value="${escapeHtml(r.listing?.phone || u.phone || "")}"/></div>
        <div style="flex:1"><div class="label">Area (optional)</div><input class="input" id="bdRegArea" value="${escapeHtml(r.listing?.area || "")}" placeholder="Dhanmondi, Mirpur..."/></div>
      </div>
      <div class="label">Notes (optional)</div>
      <input class="input" id="bdRegNotes" value="${escapeHtml(r.listing?.notes || "")}" placeholder="Available evenings, last donated 3 months ago"/>
      <div class="row" style="margin-top:12px"><button class="btn btn--primary" id="bdRegBtn" type="button">${r.listing ? "Update listing" : "Register as donor"}</button></div>`;

    document.getElementById("bdRegBtn").onclick = async () => {
      const body = {
        bloodGroup: document.getElementById("bdRegGroup").value,
        district: document.getElementById("bdRegDistrict").value,
        phone: document.getElementById("bdRegPhone").value.trim(),
        area: document.getElementById("bdRegArea").value.trim(),
        notes: document.getElementById("bdRegNotes").value.trim(),
        available: true
      };
      if (!body.phone) return toast("Phone required");
      const rr = await safeApi(() => apiFetch("/blood-donors/register", { method: "POST", body }));
      if (rr?.listing) {
        toast("Donor listing saved — thank you!");
        loadMyListing();
      }
    };
  };

  loadMyListing();
  if (route().query.tab !== "register") document.getElementById("bdSearchBtn")?.click();
}

async function bindEmergencyCardPublic(token) {
  const wrap = document.getElementById("publicCardWrap");
  try {
    const r = await apiFetch(`/public/health-card/${encodeURIComponent(token)}`);
    const c = r.card;
    const origin = location.origin;
    const shareUrl = `${origin}/#/emergency-card/${token}`;
    wrap.innerHTML = renderHealthCardHtml(c, { showQr: true, shareUrl });
  } catch (e) {
    wrap.innerHTML = `<div class="help">This emergency card is unavailable or sharing was disabled.</div>`;
  }
}

function bindNutrition() {
  const calcBmi = () => {
    const w = Number(document.getElementById("nW").value);
    const h = Number(document.getElementById("nH").value);
    const out = document.getElementById("bmiOut");
    if (!w || !h) return (out.textContent = "BMI: —");
    const bmi = w / Math.pow(h / 100, 2);
    const bmiRounded = Math.round(bmi * 10) / 10;
    let cat = "Normal";
    if (bmi < 18.5) cat = "Underweight";
    else if (bmi < 25) cat = "Normal";
    else if (bmi < 30) cat = "Overweight";
    else cat = "Obese";
    out.textContent = `BMI: ${bmiRounded} (${cat})`;
  };

  document.getElementById("nW").oninput = calcBmi;
  document.getElementById("nH").oninput = calcBmi;
  calcBmi();

  document.getElementById("nBtn").onclick = async () => {
    const body = {
      age: Number(document.getElementById("nAge").value),
      weightKg: Number(document.getElementById("nW").value),
      heightCm: Number(document.getElementById("nH").value),
      healthCondition: document.getElementById("nCond").value,
      budgetPerDayBDT: Number(document.getElementById("nBudget").value)
    };
    const spin = document.getElementById("nSpin");
    const out = document.getElementById("nOut");
    spin.classList.remove("hidden");
    out.textContent = "";
    const r = await safeApi(() => apiFetch("/nutrition/plan", { method: "POST", body }));
    spin.classList.add("hidden");
    if (r?.text) out.textContent = r.text;
  };
}

function bindProfile() {
  const showPhoto = () => {
    const box = document.getElementById("prPhotoBox");
    if (state.user.profilePhotoFileId) {
      box.innerHTML = `<img src="/api/files/${state.user.profilePhotoFileId}" alt="profile photo" style="width:90px;height:90px;border-radius:18px;border:1px solid var(--border);object-fit:cover" />`;
    } else box.innerHTML = `<div class="help">No profile photo yet.</div>`;
  };
  showPhoto();

  document.getElementById("prSaveBtn").onclick = async () => {
    const body = {
      fullName: document.getElementById("prName").value.trim(),
      phone: document.getElementById("prPhone").value.trim(),
      district: document.getElementById("prDistrict").value,
      age: Number(document.getElementById("prAge").value),
      gender: document.getElementById("prGender").value,
      bloodGroup: document.getElementById("prBlood").value.trim(),
      knownConditions: document
        .getElementById("prCond")
        .value.split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      allergies: document
        .getElementById("prAll")
        .value.split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    };
    const r = await safeApi(() => apiFetch("/users/me", { method: "PATCH", body }));
    if (r?.user) {
      state.user = r.user;
      syncAuthUi();
      toast("Saved");
    }
  };

  document.getElementById("prUploadBtn").onclick = () => {
    modal(`
      <div class="label">Choose a profile photo</div>
      <input type="file" id="pfFile" accept="image/*" />
      <div class="modal__foot">
        <button class="btn btn--ghost" id="pfCancel">Cancel</button>
        <button class="btn btn--primary" id="pfUpload">Upload</button>
      </div>
    `);
    document.getElementById("pfCancel").onclick = () => closeModal();
    document.getElementById("pfUpload").onclick = async () => {
      const f = document.getElementById("pfFile").files?.[0];
      if (!f) return toast("Select a file");
      const fd = new FormData();
      fd.append("photo", f);
      const r = await safeApi(() => apiFetch("/users/me/photo", { method: "POST", body: fd, isForm: true }));
      if (r?.user) {
        state.user = r.user;
        closeModal(() => {
          showPhoto();
          toast("Uploaded");
        });
      }
    };
  };

  document.getElementById("prPostsBtn").onclick = async () => {
    const r = await safeApi(() => apiFetch("/users/me/posts"));
    if (!r) return;
    document.getElementById("prOut").innerHTML = `<h4 style="margin:0 0 10px">My posts</h4>${(r.posts || [])
      .map((p) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(p.diagnosisName)} • ${escapeHtml(
        p.category
      )} • ${formatBDT(p.totalCostBDT || 0)}</div>`)
      .join("")}`;
  };

  document.getElementById("prConsBtn").onclick = async () => {
    const r = await safeApi(() => apiFetch("/users/me/consultations"));
    if (!r) return;
    document.getElementById("prOut").innerHTML = `<h4 style="margin:0 0 10px">My consultations</h4>${(r.consultations || [])
      .map((c) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(c.topicTab)} • ${new Date(
        c.updatedAt
      ).toLocaleString()}</div>`)
      .join("")}`;
  };
}

function bindAdmin() {
  if (!isAdmin()) return;
  const out = document.getElementById("admOut");

  const parseBulkServices = (raw) => {
    return String(raw || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [serviceType, name, priceStr] = line.split("|").map((x) => (x || "").trim());
        return { serviceType, name, priceBDT: Number(priceStr || 0), available: true };
      })
      .filter((s) => s.name);
  };

  const bulkBtn = document.getElementById("bulkHospBtn");
  if (bulkBtn) {
    bulkBtn.onclick = async () => {
      const hospital = {
        hospitalName: document.getElementById("bulkHospName").value.trim(),
        hospitalType: document.getElementById("bulkHospType").value,
        district: document.getElementById("bulkHospDistrict").value,
        address: document.getElementById("bulkHospAddr").value.trim()
      };
      const services = parseBulkServices(document.getElementById("bulkHospServices").value);
      if (!hospital.hospitalName) return toast("Hospital name required");
      if (services.length === 0) return toast("Add at least one service line");

      const r = await safeApi(() => apiFetch("/admin/hospitals/bulk", { method: "POST", body: { hospital, services } }));
      if (r?.insertedCount) {
        toast(`Added ${r.insertedCount} prices`);
        document.getElementById("bulkHospServices").value = "";
      }
    };
  }

  const importBtn = document.getElementById("importHospBtn");
  if (importBtn) {
    importBtn.onclick = async () => {
      const rawText = document.getElementById("importHospText").value;
      if (!rawText.trim()) return toast("Paste the hospital list first");
      const r = await safeApi(() => apiFetch("/admin/hospitals/import-text", { method: "POST", body: { rawText } }));
      if (r?.insertedCount) {
        toast(`Imported ${r.insertedCount} prices`);
      }
    };
  }

  const loadDoctorsAdmin = async () => {
    const r = await safeApi(() => apiFetch("/admin/doctors"));
    if (!r) return;
    const box = document.getElementById("docList");
    box.innerHTML =
      (r.doctors || []).length === 0
        ? `<div class="help">No doctors yet.</div>`
        : (r.doctors || [])
            .map((d) => {
              const u = d.user || {};
              return `<div class="pill" style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
                <span><b>${escapeHtml(u.fullName)}</b> • ${escapeHtml(u.email)} • ${escapeHtml(d.specialty)} • ${
                d.active ? "active" : "inactive"
              }</span>
                <button class="btn btn--ghost" data-doctog="${u.id}" type="button">${d.active ? "Disable" : "Enable"}</button>
              </div>`;
            })
            .join("");

    box.querySelectorAll("[data-doctog]").forEach((b) => {
      b.onclick = async () => {
        const userId = b.getAttribute("data-doctog");
        const rr = await safeApi(() => apiFetch(`/admin/doctors/${userId}/toggle`, { method: "POST", body: {} }));
        if (rr?.profile) loadDoctorsAdmin();
      };
    });
  };

  const docCreateBtn = document.getElementById("docCreateBtn");
  if (docCreateBtn) {
    docCreateBtn.onclick = async () => {
      const body = {
        fullName: document.getElementById("docName").value.trim(),
        email: document.getElementById("docEmail").value.trim(),
        password: document.getElementById("docPass").value,
        phone: document.getElementById("docPhone").value.trim(),
        district: document.getElementById("docDistrict").value,
        specialty: document.getElementById("docSpec").value.trim(),
        bio: document.getElementById("docBio").value.trim(),
        feeBDT: Number(document.getElementById("docFee").value || 0),
        availability: document.getElementById("docAvail").value.trim()
      };
      const r = await safeApi(() => apiFetch("/admin/doctors", { method: "POST", body }));
      if (r?.doctor) {
        toast("Doctor created");
        loadDoctorsAdmin();
      }
    };
  }

  const docRefreshBtn = document.getElementById("docRefreshBtn");
  if (docRefreshBtn) docRefreshBtn.onclick = loadDoctorsAdmin;

  const admLoadDoctors = document.getElementById("admLoadDoctors");
  if (admLoadDoctors) admLoadDoctors.onclick = loadDoctorsAdmin;

  document.getElementById("admLoadStats").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/stats"));
    if (!r) return;
    out.innerHTML = `
      <div class="statbar">
        <div class="stat"><div class="stat__num">${r.totalUsers}</div><div class="stat__label">Total Users</div></div>
        <div class="stat"><div class="stat__num">${r.totalPosts}</div><div class="stat__label">Total Posts</div></div>
        <div class="stat"><div class="stat__num">${r.totalConsultations}</div><div class="stat__label">Total Consultations</div></div>
        <div class="stat"><div class="stat__num">${r.totalHospitals}</div><div class="stat__label">Hospitals listed</div></div>
        <div class="stat"><div class="stat__num">${r.totalPharmacies}</div><div class="stat__label">Pharmacies listed</div></div>
      </div>
    `;
  };

  document.getElementById("admLoadUsers").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/users"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Users</h3>${(r.users || [])
      .slice(0, 120)
      .map(
        (u) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(u.email)} • ${escapeHtml(
          u.district || ""
        )} • ${u.isActive ? "active" : "inactive"} <button class="btn btn--ghost" data-deact="${u._id}" style="margin-left:10px">Deactivate</button></div>`
      )
      .join("")}`;
    document.querySelectorAll("[data-deact]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-deact");
        const rr = await safeApi(() => apiFetch(`/admin/users/${id}/deactivate`, { method: "POST", body: {} }));
        if (rr) toast("Deactivated");
      };
    });
  };

  document.getElementById("admLoadPosts").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/posts"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Posts</h3>${(r.posts || [])
      .slice(0, 80)
      .map(
        (p) => `<div class="card" style="margin-top:10px">
          <div class="row" style="justify-content:space-between">
            <div><b>${escapeHtml(p.diagnosisName)}</b> <span class="pill">${escapeHtml(p.category)}</span></div>
            <div class="row">
              <button class="btn btn--ghost" data-verify="${p._id}">Verify</button>
              <button class="btn btn--ghost" data-delpost="${p._id}">Delete</button>
            </div>
          </div>
          <div class="help">${escapeHtml(p.hospitalVisited || "-")} • ${formatBDT(p.totalCostBDT || 0)}</div>
        </div>`
      )
      .join("")}`;
    document.querySelectorAll("[data-verify]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-verify");
        const rr = await safeApi(() => apiFetch(`/admin/posts/${id}/verify`, { method: "POST", body: {} }));
        if (rr) toast("Verified");
      };
    });
    document.querySelectorAll("[data-delpost]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-delpost");
        const rr = await safeApi(() => apiFetch(`/admin/posts/${id}`, { method: "DELETE" }));
        if (rr) toast("Deleted");
      };
    });
  };

  document.getElementById("admLoadPets").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/pets/adoptions"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Pet adoption posts</h3>${(r.posts || [])
      .slice(0, 80)
      .map((p) => {
        const img = p.photoFileId
          ? `<img src="/api/files/${p.photoFileId}" alt="pet" style="width:100%;border-radius:14px;border:1px solid var(--border);max-height:220px;object-fit:cover" />`
          : "";
        return `<div class="card" style="margin-top:10px">
          ${img}
          <div class="row" style="justify-content:space-between;margin-top:10px">
            <div><b>${escapeHtml(p.petType)}</b> <span class="pill">${escapeHtml(p.district)}</span> <span class="pill">${escapeHtml(
          p.status || "available"
        )}</span></div>
            <div class="row">
              <button class="btn btn--ghost" data-petadopt="${p._id}">Mark adopted</button>
              <button class="btn btn--ghost" data-petdel="${p._id}">Delete</button>
            </div>
          </div>
          <div class="help">Breed: ${escapeHtml(p.breed || "-")} • Age: ${Number(p.ageMonths || 0)} months • Vaccinated: ${
          p.vaccinated ? "Yes" : "No"
        }</div>
          <div class="help">Contact: ${escapeHtml(p.contact || "")}</div>
        </div>`;
      })
      .join("")}`;

    document.querySelectorAll("[data-petadopt]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-petadopt");
        const rr = await safeApi(() => apiFetch(`/admin/pets/adoptions/${id}/mark-adopted`, { method: "POST", body: {} }));
        if (rr?.post) {
          toast("Marked adopted");
          b.closest(".card")?.remove();
        }
      };
    });
    document.querySelectorAll("[data-petdel]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-petdel");
        const rr = await safeApi(() => apiFetch(`/admin/pets/adoptions/${id}`, { method: "DELETE" }));
        if (rr?.ok) {
          toast("Deleted");
          b.closest(".card")?.remove();
        }
      };
    });
  };

  document.getElementById("admLoadHosp").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/hospitals"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Hospital prices (tests + treatments)</h3>${(r.items || [])
      .slice(0, 120)
      .map(
        (h) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(h.hospitalName)} • ${escapeHtml(
          h.serviceType || "test"
        )} • ${escapeHtml(h.testName)} • ${escapeHtml(h.district)} • ${formatBDT(h.priceBDT)} • ${
          h.approved ? "approved" : "pending"
        }
        <button class="btn btn--ghost" data-happ="${h._id}" style="margin-left:10px">Approve</button>
        <button class="btn btn--ghost" data-hdel="${h._id}" style="margin-left:10px">Delete</button>
        </div>`
      )
      .join("")}`;
    document.querySelectorAll("[data-happ]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-happ");
        const rr = await safeApi(() => apiFetch(`/admin/hospitals/${id}/approve`, { method: "POST", body: {} }));
        if (rr) toast("Approved");
      };
    });
    document.querySelectorAll("[data-hdel]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-hdel");
        const rr = await safeApi(() => apiFetch(`/admin/hospitals/${id}`, { method: "DELETE" }));
        if (rr) toast("Deleted");
      };
    });
  };

  document.getElementById("admLoadPharm").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/pharmacies"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Pharmacies</h3>${(r.pharmacies || [])
      .slice(0, 120)
      .map(
        (p) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(p.shopName)} • ${escapeHtml(
          p.district
        )} • ${p.approved ? "approved" : "pending"}
        <button class="btn btn--ghost" data-papp="${p._id}" style="margin-left:10px">Approve</button>
        <button class="btn btn--ghost" data-prej="${p._id}" style="margin-left:10px">Reject</button></div>`
      )
      .join("")}`;
    document.querySelectorAll("[data-papp]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-papp");
        const rr = await safeApi(() => apiFetch(`/admin/pharmacies/${id}/approve`, { method: "POST", body: {} }));
        if (rr) toast("Approved");
      };
    });
    document.querySelectorAll("[data-prej]").forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute("data-prej");
        const rr = await safeApi(() => apiFetch(`/admin/pharmacies/${id}/reject`, { method: "POST", body: {} }));
        if (rr) toast("Rejected");
      };
    });
  };

  document.getElementById("admLoadAct").onclick = async () => {
    const r = await safeApi(() => apiFetch("/admin/activity"));
    if (!r) return;
    out.innerHTML = `<h3 style="margin:0 0 10px">Activity log</h3>${(r.items || [])
      .slice(0, 120)
      .map((a) => `<div class="pill" style="display:block;margin-top:8px">${escapeHtml(a.action)} • ${new Date(a.createdAt).toLocaleString()}</div>`)
      .join("")}`;
  };

  document.getElementById("annBtn").onclick = async () => {
    const title = document.getElementById("annTitle").value.trim();
    const message = document.getElementById("annMsg").value.trim();
    const r = await safeApi(() => apiFetch("/admin/announcements", { method: "POST", body: { title, message } }));
    if (r?.announcement) toast("Announcement sent");
  };
}

async function refreshAuth() {
  const r = await safeApi(() => apiFetch("/auth/me"));
  state.user = r?.user || null;
  syncAuthUi();
}

function syncAuthUi() {
  elAuthBtn.textContent = state.user ? t("logout", "Logout") : t("login", "Login");
  elAdminNav.classList.toggle("hidden", !isAdmin());
  if (elDoctorNav) elDoctorNav.classList.toggle("hidden", !isDoctor());
  const myNav = document.getElementById("myHealthNav");
  if (myNav) myNav.classList.toggle("hidden", !isIndividualUser());
}

async function boot() {
  document.getElementById("year").textContent = String(new Date().getFullYear());
  await loadI18n();
  elLangToggle.textContent = getLang() === "en" ? "বাংলা" : "EN";

  elLangToggle.onclick = async () => {
    await toggleLang();
    elLangToggle.textContent = getLang() === "en" ? "বাংলা" : "EN";
    await render();
  };

  elAuthBtn.onclick = async () => {
    if (!state.user) return navTo("/login");
    const r = await safeApi(() => apiFetch("/auth/logout", { method: "POST", body: {} }));
    if (r?.ok) {
      state.user = null;
      syncAuthUi();
      toast("Logged out");
      navTo("/");
    }
  };

  window.addEventListener("online", () => showOfflineBanner(false));
  window.addEventListener("offline", () => showOfflineBanner(true));
  window.addEventListener("hashchange", render);

  await refreshAuth();
  state.stats = (await safeApi(() => apiFetch("/public/stats"))) || null;
  await render();

  // Register service worker (PWA)
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {});
  }
}

boot();
