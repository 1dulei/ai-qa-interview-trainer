(function () {
  "use strict";

  const STORAGE_KEY = "ai_qa_trainer_progress_v1";
  const AI_CFG_KEY = "ai_qa_trainer_llm_cfg_v1";
  const UI_PREF_KEY = "ai_qa_trainer_ui_pref_v1";

  const CORE_MUST_IDS = new Set([
    "M7-01", "M7-02", "M7-03", "M7-04", "M7-05", "M7-06", "M7-07", "M7-08", "M7-09",
    "M7-11", "M7-12", "M7-13", "M7-14", "M7-15", "M7-16", "M7-17", "M7-18", "M7-19", "M7-20", "M7-21",
    "M4-01", "M4-04", "M4-06", "M4-09", "M4-14",
    "M5-02", "M5-13", "M5-15",
    "M3-11",
    "M1-01", "M1-16", "M2-12",
    "M6-01", "M6-07", "M6-15"
  ]);

  function isCoreQuestion(qid) {
    return CORE_MUST_IDS.has(qid);
  }

  const MODULE_META = [
    { id: "ALL", name: "全部模块", short: "全部 141 题" },
    { id: "CORE", name: "🔥 核心必背 35 题（决定 80% Offer）", short: "🔥 核心必背 35 题（优先背！）" },
    { id: "M7", name: "M7 新简历深挖与靶向必考", short: "🔥 M7 简历/基本功" },
    { id: "M1", name: "M1 代码逻辑挑错", short: "M1 代码挑错" },
    { id: "M2", name: "M2 算法与SQL逻辑", short: "M2 算法/SQL" },
    { id: "M3", name: "M3 6年+通用底座", short: "M3 工程底座" },
    { id: "M4", name: "M4 大模型与RAG", short: "M4 LLM/RAG" },
    { id: "M5", name: "M5 Agent/压测/AI提效", short: "M5 Agent/提效" },
    { id: "M6", name: "M6 CTO终面与期权", short: "M6 终面/期权" }
  ];

  const AI_PRESETS = {
    deepseek: { baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    moonshot: { baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
    qwen: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
    siliconflow: { baseUrl: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V3" }
  };

  const questions = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];

  const state = {
    activeModule: "ALL",
    activeStatus: "all",
    searchQuery: "",
    mockIds: null,
    currentId: questions.length > 0 ? questions[0].id : null,
    progress: loadProgress(),
    aiConfig: loadAiConfig(),
    aiHistory: [],
    recognition: null,
    isRecording: false,
    hintLevel: 0, // 主界面递梯子提示层级 (0=隐藏, 1=仅4个破题方向, 2=展开一句话原理)
    // 语音电话面试舱状态
    call: {
      active: false,
      queue: [],
      index: 0,
      round: 1, // 1 = 主提问, 2 = 连环追问
      rate: 1.0,
      showSubtitle: false,
      coachMode: true,
      callHintLevel: 0,
      startedAt: 0,
      timerId: null,
      lastSpokenText: "",
      currentFollowUpQ: "",
      results: [],
      recognition: null,
      isMicOn: false,
      lastSavedSessionId: null
    },
    ttsVoices: []
  };

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          parsed.records = parsed.records || {};
          parsed.daily = parsed.daily || {};
          parsed.callSessions = Array.isArray(parsed.callSessions) ? parsed.callSessions : [];
          return parsed;
        }
      }
    } catch (e) {
      // ignore corrupted storage
    }
    return { records: {}, daily: {}, callSessions: [] };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (e) {
      showToast("本地保存失败，请检查浏览器存储权限");
    }
  }

  function loadAiConfig() {
    try {
      const raw = localStorage.getItem(AI_CFG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { baseUrl: "", model: "", apiKey: "" };
  }

  function saveAiConfig(cfg) {
    state.aiConfig = cfg;
    try {
      localStorage.setItem(AI_CFG_KEY, JSON.stringify(cfg));
    } catch (e) {}
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[\s，。！？、；：“”‘’（）()【】\[\],.!?;:'"\-_]/g, "");
  }

  function getRecord(qid) {
    return state.progress.records[qid] || { status: "todo", answer: "", lastScore: null };
  }

  function setRecord(qid, patch) {
    const prev = getRecord(qid);
    state.progress.records[qid] = Object.assign({}, prev, patch, { updatedAt: Date.now() });
    saveProgress();
  }

  function bumpTodayCount(qid) {
    const today = getTodayKey();
    if (!Array.isArray(state.progress.daily[today])) {
      state.progress.daily[today] = [];
    }
    if (!state.progress.daily[today].includes(qid)) {
      state.progress.daily[today].push(qid);
    }
    saveProgress();
  }

  function evaluateOffline(question, userText) {
    const cleanAnswer = normalizeText(userText);
    const details = question.rubric.map((item) => {
      if (!cleanAnswer) {
        return { item, hit: false, matched: [] };
      }
      const matched = [];
      for (const kw of item.keywords) {
        const cleanKw = normalizeText(kw);
        if (cleanKw && cleanAnswer.includes(cleanKw)) {
          matched.push(kw);
        }
      }
      return { item, hit: matched.length > 0, matched };
    });
    const hitCount = details.filter((d) => d.hit).length;
    const total = details.length || 1;
    const score = Math.round((hitCount / total) * 100);
    return { score, hitCount, total, details };
  }

  // 追问作答离线评估（按参考要点的中文双字/英文词元重叠度与内容充实度打分）
  function evaluateFollowUpOffline(refAnswer, userText) {
    const clean = normalizeText(userText);
    if (!clean || clean.length < 6) return 0;
    const refClean = normalizeText(refAnswer);
    const tokens = new Set();
    const engWords = String(refAnswer || "").match(/[a-zA-Z0-9_]{2,}/g) || [];
    engWords.forEach((w) => tokens.add(w.toLowerCase()));
    for (let i = 0; i < refClean.length - 1; i += 2) {
      tokens.add(refClean.slice(i, i + 2));
    }
    let hits = 0;
    tokens.forEach((tk) => {
      if (tk && clean.includes(tk)) hits++;
    });
    const ratio = tokens.size > 0 ? hits / Math.min(tokens.size, 8) : 0;
    const lenBonus = clean.length >= 25 ? 25 : Math.round((clean.length / 25) * 25);
    return Math.min(100, Math.round(ratio * 75 + lenBonus));
  }

  function getFilteredQuestions() {
    let list = questions;
    if (state.mockIds) {
      const idSet = new Set(state.mockIds);
      list = questions.filter((q) => idSet.has(q.id));
    } else if (state.activeModule === "CORE") {
      list = list.filter((q) => isCoreQuestion(q.id));
    } else if (state.activeModule !== "ALL") {
      list = list.filter((q) => q.module === state.activeModule);
    }

    if (state.activeStatus !== "all") {
      list = list.filter((q) => getRecord(q.id).status === state.activeStatus);
    }

    const kw = state.searchQuery.trim().toLowerCase();
    if (kw) {
      list = list.filter((q) => {
        const hay = `${q.id} ${q.title} ${q.category} ${q.scenario}`.toLowerCase();
        return hay.includes(kw);
      });
    }
    return list;
  }

  function getCurrentQuestion() {
    return questions.find((q) => q.id === state.currentId) || questions[0] || null;
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function copyTextSafely(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error("copy failed"));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  function renderStats() {
    let mastered = 0;
    let wrong = 0;
    let coreMastered = 0;
    for (const q of questions) {
      const st = getRecord(q.id).status;
      if (st === "mastered") {
        mastered++;
        if (isCoreQuestion(q.id)) coreMastered++;
      }
      if (st === "wrong") wrong++;
    }
    const todayArr = state.progress.daily[getTodayKey()] || [];
    const coreEl = document.getElementById("stat-core");
    if (coreEl) coreEl.textContent = `${coreMastered} / ${CORE_MUST_IDS.size}`;
    const coreBtn = document.getElementById("btn-quick-core");
    if (coreBtn) coreBtn.classList.toggle("active", !state.mockIds && state.activeModule === "CORE");
    document.getElementById("stat-mastered").textContent = `${mastered} / ${questions.length}`;
    document.getElementById("stat-today").textContent = `${todayArr.length} 题`;
    document.getElementById("stat-wrong").textContent = `${wrong} 题`;
    document.getElementById("stat-calls").textContent = String(state.progress.callSessions.length);
    const bar = document.getElementById("top-progress-fill");
    if (bar && questions.length > 0) {
      const pct = Math.max(2, Math.round((mastered / questions.length) * 100));
      bar.style.width = `${pct}%`;
    }
  }

  function renderModuleTabs() {
    const container = document.getElementById("module-tabs");
    container.innerHTML = MODULE_META.map((m) => {
      const modQs =
        m.id === "ALL"
          ? questions
          : m.id === "CORE"
            ? questions.filter((q) => isCoreQuestion(q.id))
            : questions.filter((q) => q.module === m.id);
      const done = modQs.filter((q) => getRecord(q.id).status === "mastered").length;
      const pct = modQs.length ? Math.round((done / modQs.length) * 100) : 0;
      const active = !state.mockIds && state.activeModule === m.id ? "active" : "";
      const full = m.id === "ALL" || m.id === "CORE" ? "full-width" : "";
      const coreCls = m.id === "CORE" ? "core-tab" : "";
      return `
        <button class="module-tab ${active} ${full} ${coreCls}" data-module="${m.id}">
          <div class="module-tab-top">
            <span>${escapeHtml(m.short)}</span>
            <span>${done}/${modQs.length}</span>
          </div>
          <div class="module-progress-bar">
            <div class="module-progress-fill" style="width:${pct}%"></div>
          </div>
        </button>
      `;
    }).join("");

    container.querySelectorAll(".module-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mockIds = null;
        state.activeModule = btn.dataset.module;
        const list = getFilteredQuestions();
        if (list.length > 0 && !list.some((q) => q.id === state.currentId)) {
          state.currentId = list[0].id;
        }
        renderAll();
      });
    });
  }

  function statusLabel(st) {
    if (st === "mastered") return "✅ 已掌握";
    if (st === "review") return "🤔 需复习";
    if (st === "wrong") return "❌ 错题本";
    return "未刷";
  }

  function renderQuestionList() {
    const mockBanner = document.getElementById("mock-banner");
    if (state.mockIds) mockBanner.classList.remove("hidden");
    else mockBanner.classList.add("hidden");

    const list = getFilteredQuestions();
    const container = document.getElementById("question-list");
    if (list.length === 0) {
      container.innerHTML = `<div style="padding:20px;text-align:center;color:#64748b;font-size:13px;">当前筛选条件下暂无题目</div>`;
      return;
    }

    container.innerHTML = list.map((q) => {
      const rec = getRecord(q.id);
      const active = q.id === state.currentId ? "active" : "";
      return `
        <div class="q-item ${active}" data-qid="${q.id}">
          <div class="q-item-top">
            <span>${escapeHtml(q.id)} · ${escapeHtml(q.category)}</span>
            <span>${statusLabel(rec.status)}</span>
          </div>
          <div class="q-item-title">${isCoreQuestion(q.id) ? "🔥 " : ""}${escapeHtml(q.title)}</div>
        </div>
      `;
    }).join("");

    container.querySelectorAll(".q-item").forEach((el) => {
      el.addEventListener("click", () => {
        state.currentId = el.dataset.qid;
        renderQuestionStage(false);
        renderQuestionList();
        // 单栏沉浸模式或手机端：选完题自动收起抽屉，回到纯净作答舞台
        if (!document.body.classList.contains("sidebar-pinned") || window.innerWidth <= 960) {
          setDrawerOpen(false);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    });
  }

  function loadUiPref() {
    try {
      const raw = localStorage.getItem(UI_PREF_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { dark: false, pinned: false, lastId: null };
  }

  function saveUiPref(patch) {
    const next = Object.assign(loadUiPref(), patch);
    try {
      localStorage.setItem(UI_PREF_KEY, JSON.stringify(next));
    } catch (e) {}
  }

  function setDrawerOpen(open) {
    document.body.classList.toggle("drawer-open", !!open);
    const backdrop = document.getElementById("drawer-backdrop");
    if (backdrop) backdrop.classList.toggle("hidden", !open);
  }

  function setSidebarPinned(pinned) {
    document.body.classList.toggle("sidebar-pinned", !!pinned);
    const pinBtn = document.getElementById("btn-pin-sidebar");
    if (pinBtn) {
      pinBtn.classList.toggle("pinned", !!pinned);
      pinBtn.title = pinned ? "取消钉住（回到单栏沉浸模式）" : "钉住题单为双栏模式";
    }
    if (pinned) setDrawerOpen(false);
    saveUiPref({ pinned: !!pinned });
  }

  function applyTheme(dark) {
    document.body.classList.toggle("dark-mode", !!dark);
    const btn = document.getElementById("btn-theme-toggle");
    if (btn) btn.textContent = dark ? "☀️" : "🌙";
    saveUiPref({ dark: !!dark });
  }

  function setMobileSidebarOpen(open) {
    const sb = document.getElementById("sidebar");
    const arrow = document.getElementById("mobile-sidebar-arrow");
    if (!sb) return;
    sb.classList.toggle("mobile-collapsed", !open);
    if (arrow) arrow.textContent = open ? "▲" : "▼";
  }

  function resetCoachHelpers() {
    state.hintLevel = 0;
    stopTts();
    const learnCard = document.getElementById("learn-card");
    const hintBox = document.getElementById("step-hint-box");
    if (learnCard) learnCard.classList.add("hidden");
    if (hintBox) {
      hintBox.classList.add("hidden");
      hintBox.innerHTML = "";
    }
    const hintBtn = document.getElementById("btn-step-hint");
    if (hintBtn) hintBtn.textContent = "💡 提示思路";
  }

  function formatSpokenAnswerHtml(rawText) {
    const raw = String(rawText || "").trim();
    if (!raw) return "";
    const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (lines.length === 1) {
      return `<p class="spoken-fallback">${escapeHtml(lines[0])}</p>`;
    }
    let thesisHtml = "";
    const points = [];
    const extras = [];
    for (const line of lines) {
      const thesisMatch = line.match(/^(?:先说结论|结论)[：:]\s*(.+)$/);
      if (thesisMatch && !thesisHtml) {
        thesisHtml = `
          <div class="spoken-thesis">
            <span class="thesis-badge">🎯 先说结论</span>
            <span class="thesis-text">${escapeHtml(thesisMatch[1])}</span>
          </div>
        `;
        continue;
      }
      const ptMatch = line.match(/^(\d+)[\.\、\)]\s*(.+)$/);
      if (ptMatch) {
        const num = ptMatch[1];
        const body = ptMatch[2];
        const colonIdx = body.search(/[：:]/);
        let bodyHtml = "";
        if (colonIdx > 0 && colonIdx <= 18) {
          const hook = body.slice(0, colonIdx);
          const rest = body.slice(colonIdx + 1).trim();
          bodyHtml = `<strong class="spoken-hook">${escapeHtml(hook)}：</strong><span class="spoken-detail">${escapeHtml(rest)}</span>`;
        } else {
          bodyHtml = `<span class="spoken-detail">${escapeHtml(body)}</span>`;
        }
        points.push(`
          <div class="spoken-point-row">
            <span class="spoken-num">${escapeHtml(num)}</span>
            <div class="spoken-point-body">${bodyHtml}</div>
          </div>
        `);
      } else {
        extras.push(`<p class="spoken-fallback">${escapeHtml(line)}</p>`);
      }
    }
    const pointsHtml = points.length ? `<div class="spoken-points">${points.join("")}</div>` : "";
    return `${thesisHtml}${pointsHtml}${extras.join("")}`;
  }

  function formatSpokenForTts(rawText) {
    const cnNums = ["", "第一，", "第二，", "第三，", "第四，", "第五，", "第六，"];
    return String(rawText || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^(\d+)[\.\、\)]\s*(.+)$/);
        if (m) {
          const n = parseInt(m[1], 10);
          const prefix = cnNums[n] || `第${n}点，`;
          return prefix + m[2].replace(/[：:]/, "，");
        }
        return line;
      })
      .join("。");
  }

  function renderLearnCard(q) {
    if (!q) return;
    document.getElementById("learn-hooks").innerHTML = q.rubric
      .map((r, idx) => `<span class="hook-pill">${idx + 1}. ${escapeHtml(r.point)}</span>`)
      .join("");
    document.getElementById("learn-points").innerHTML = q.rubric
      .map((r, idx) => `<div class="learn-point-item"><b>要点 ${idx + 1} · ${escapeHtml(r.point)}：</b>${escapeHtml(r.desc)}</div>`)
      .join("");
    document.getElementById("learn-spoken").innerHTML = `<div class="learn-spoken-title">🗣️ 40 秒大白话口述示范（先结论后论点）</div><div class="spoken-pyramid">${formatSpokenAnswerHtml(q.spokenAnswer)}</div>`;
  }

  function renderStepHint(q) {
    const box = document.getElementById("step-hint-box");
    const btn = document.getElementById("btn-step-hint");
    if (!q) return;
    state.hintLevel = state.hintLevel >= 2 ? 0 : state.hintLevel + 1;
    if (state.hintLevel === 0) {
      box.classList.add("hidden");
      btn.textContent = "💡 提示思路";
      return;
    }
    box.classList.remove("hidden");
    if (state.hintLevel === 1) {
      btn.textContent = "💡 再看原理 (2/2)";
      const hooks = q.rubric.map((r, i) => `<div>👉 <b>思考方向 ${i + 1}：</b>${escapeHtml(r.point)}</div>`).join("");
      box.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">🛟 别紧张，顺着这 4 个破题方向自己试着串两句（不看全文）：</div>${hooks}`;
    } else {
      btn.textContent = "💡 收起话头提示";
      const details = q.rubric
        .map((r, i) => `<div style="margin-bottom:4px;">👉 <b>方向 ${i + 1}（${escapeHtml(r.point)}）：</b>${escapeHtml(r.desc)}</div>`)
        .join("");
      box.innerHTML = `<div style="font-weight:700;margin-bottom:6px;">🛟 骨架原理提示（照着这个骨架用你自己的大白话复述出来）：</div>${details}`;
    }
  }

  function renderQuestionStage(keepResultOpen) {
    const q = getCurrentQuestion();
    if (!q) return;

    const rec = getRecord(q.id);
    const modInfo = MODULE_META.find((m) => m.id === q.module);

    document.getElementById("q-id").textContent = q.id;
    document.getElementById("q-module-name").textContent = modInfo ? modInfo.name : q.module;
    document.getElementById("q-category").textContent = q.category;
    const freqEl = document.getElementById("q-freq");
    const isCore = isCoreQuestion(q.id);
    freqEl.textContent = isCore ? `🔥 核心必背 (${CORE_MUST_IDS.size}题)` : "👀 熟读 / 查漏";
    freqEl.classList.toggle("is-core", isCore);

    const badge = document.getElementById("q-status-badge");
    badge.textContent = statusLabel(rec.status);
    badge.className = `q-status-badge status-${rec.status}`;

    document.getElementById("q-title").textContent = q.title;
    document.getElementById("q-scenario").textContent = q.scenario;
    const mobLbl = document.getElementById("mobile-sidebar-label");
    if (mobLbl) mobLbl.textContent = `📋 切题 / 选模块（当前：${q.id}）`;
    const drawerLbl = document.getElementById("drawer-current-label");
    if (drawerLbl) {
      const list = getFilteredQuestions();
      const pos = list.findIndex((item) => item.id === q.id);
      drawerLbl.textContent = pos >= 0 ? `${q.id} · ${pos + 1}/${list.length}` : q.id;
    }
    saveUiPref({ lastId: q.id });

    const codeWrap = document.getElementById("q-code-wrap");
    const codeEl = document.getElementById("q-code");
    if (q.code && q.code.trim()) {
      codeWrap.classList.remove("hidden");
      codeEl.textContent = q.code;
    } else {
      codeWrap.classList.add("hidden");
      codeEl.textContent = "";
    }

    document.getElementById("user-answer").value = rec.answer || "";

    if (!keepResultOpen) {
      resetCoachHelpers();
      document.getElementById("result-card").classList.add("hidden");
      document.getElementById("ai-chat-panel").classList.add("hidden");
      document.getElementById("followup-a").classList.add("hidden");
      document.getElementById("btn-toggle-followup").textContent = "展开追问应对要点";
      state.aiHistory = [];
    }
  }

  function renderGradeResult(q, evalRes, isPeek) {
    const resultCard = document.getElementById("result-card");
    resultCard.classList.remove("hidden");

    const circle = document.getElementById("score-circle");
    circle.textContent = isPeek ? "解析" : `${evalRes.score}`;
    circle.className = "score-circle " + (isPeek ? "peek" : evalRes.score >= 75 ? "high" : evalRes.score >= 50 ? "mid" : "low");

    document.getElementById("score-title").textContent = isPeek
      ? "直接查看核心逻辑解析（建议看完后自己复述一遍）"
      : evalRes.score >= 75
        ? "核心逻辑抓得很准！可以继续看追问深化"
        : evalRes.score >= 50
          ? "答中了一半逻辑，重点补齐下面标红的漏项"
          : "关键逻辑有遗漏，已自动加入错题本方便复刷";

    document.getElementById("score-sub").textContent = isPeek
      ? `本题共 ${evalRes.total} 个面试必考踩分点`
      : `离线同义词匹配命中 ${evalRes.hitCount} / ${evalRes.total} 个核心逻辑点（若大白话表达未命中关键词，可右侧手动校准状态）`;

    const rubricEl = document.getElementById("rubric-list");
    rubricEl.innerHTML = evalRes.details.map((d, idx) => {
      const cls = isPeek ? "" : d.hit ? "hit" : "miss";
      const icon = isPeek ? `📌 要点 ${idx + 1}` : d.hit ? "✅ 你答到了" : "❌ 漏掉了";
      const hitNote = d.hit
        ? `<div class="rubric-hit-words">命中关键词：${escapeHtml(d.matched.join("、"))}</div>`
        : `<div class="rubric-hit-words">参考核心词：${escapeHtml(d.item.keywords.slice(0, 4).join(" / "))}</div>`;
      return `
        <div class="rubric-item ${cls}">
          <div class="rubric-head">
            <span>${escapeHtml(d.item.point)}</span>
            <span>${icon}</span>
          </div>
          <div class="rubric-desc">${escapeHtml(d.item.desc)}</div>
          ${hitNote}
        </div>
      `;
    }).join("");

    document.getElementById("spoken-answer").innerHTML = formatSpokenAnswerHtml(q.spokenAnswer);
    document.getElementById("followup-q").textContent = q.followUp.q;
    document.getElementById("followup-a").textContent = q.followUp.a;
    document.getElementById("followup-a").classList.add("hidden");
    document.getElementById("btn-toggle-followup").textContent = "展开追问应对要点";

    resultCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handleGrade(isPeek) {
    const q = getCurrentQuestion();
    if (!q) return;
    const text = document.getElementById("user-answer").value.trim();

    if (!isPeek && !text) {
      showToast("请先口述或输入你的思路再提交，或点“直接看解析”");
      return;
    }

    const evalRes = evaluateOffline(q, text);
    let nextStatus = getRecord(q.id).status;
    if (isPeek) {
      if (nextStatus === "todo") nextStatus = "wrong";
    } else {
      nextStatus = evalRes.score >= 75 ? "mastered" : evalRes.score >= 50 ? "review" : "wrong";
      bumpTodayCount(q.id);
    }

    setRecord(q.id, { answer: text, lastScore: evalRes.score, status: nextStatus });
    renderStats();
    renderModuleTabs();
    renderQuestionList();
    renderQuestionStage(true);
    renderGradeResult(q, evalRes, isPeek);
  }

  function navigateRelative(delta) {
    const list = getFilteredQuestions();
    if (list.length === 0) return;
    const idx = list.findIndex((q) => q.id === state.currentId);
    const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length;
    state.currentId = list[nextIdx].id;
    renderQuestionStage(false);
    renderQuestionList();
  }

  function setupVoiceInput() {
    const btn = document.getElementById("btn-voice");
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    btn.addEventListener("click", () => {
      if (!SpeechRecognition) {
        showToast("当前浏览器不支持网页语音 API，请直接按键盘 Win + H 开启系统语音口述！");
        return;
      }
      if (state.isRecording && state.recognition) {
        state.recognition.stop();
        return;
      }
      try {
        const rec = new SpeechRecognition();
        rec.lang = "zh-CN";
        rec.continuous = true;
        rec.interimResults = false;
        rec.onstart = () => {
          state.isRecording = true;
          btn.classList.add("recording");
          btn.textContent = "⏹️ 正在听写（点击停止）";
        };
        rec.onresult = (event) => {
          const ta = document.getElementById("user-answer");
          let appended = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              appended += event.results[i][0].transcript;
            }
          }
          if (appended) {
            ta.value = ta.value ? `${ta.value} ${appended}` : appended;
          }
        };
        rec.onerror = () => {
          showToast("本地网页麦克风受限，建议直接点击输入框后按 Win + H 使用 Windows 语音听写！");
        };
        rec.onend = () => {
          state.isRecording = false;
          btn.classList.remove("recording");
          btn.textContent = "🎙️ 点击语音口述";
        };
        state.recognition = rec;
        rec.start();
      } catch (e) {
        showToast("无法启动网页麦克风，请直接按 Win + H 使用系统语音听写");
      }
    });
  }

  async function callAiInterviewer(messages, timeoutMs) {
    const { baseUrl, model, apiKey } = state.aiConfig;
    if (!baseUrl || !model || !apiKey) {
      return null;
    }
    const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer = null;
    if (controller && timeoutMs) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
    }
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.4
        }),
        signal: controller ? controller.signal : undefined
      });
      if (!resp.ok) {
        const errTxt = await resp.text();
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 180)}`);
      }
      const data = await resp.json();
      return data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function renderAiMessages() {
    const box = document.getElementById("ai-chat-messages");
    box.innerHTML = state.aiHistory
      .filter((m) => m.role !== "system")
      .map((m) => `<div class="ai-msg ${m.role}">${escapeHtml(m.content)}</div>`)
      .join("");
    box.scrollTop = box.scrollHeight;
  }

  async function startAiGrade() {
    const q = getCurrentQuestion();
    if (!q) return;
    if (!state.aiConfig.apiKey) {
      document.getElementById("ai-modal-mask").classList.remove("hidden");
      showToast("请先配置大模型 API，或使用左侧「一键复制」免费贴回 Antigravity 点评");
      return;
    }
    const userAns = document.getElementById("user-answer").value.trim();
    if (!userAns) {
      showToast("请先输入你的口述回答再请 AI 面试官点评");
      return;
    }
    const panel = document.getElementById("ai-chat-panel");
    panel.classList.remove("hidden");

    const rubricStr = q.rubric.map((r, i) => `${i + 1}. ${r.point}：${r.desc}`).join("\n");
    const sysPrompt =
      "你是北京一家 A~B 轮 AI 应用或成长型科技公司的质量总监/CTO，正在面试一位有 6 年+ 多端与 AI 评测实战经验、期望年总包 30~42 万（25~35k 总包）的候选人。你注重底层逻辑、工程排障思维与业务闭环，不苛求背诵代码语法。请直接给出：1) 综合打分(0-100分)；2) 答得好的点；3) 漏掉的关键逻辑或容易在面试中被挑战的漏洞；4) 向候选人抛出 1 个犀利的后续追问。语言简洁直白。";

    const firstUserMsg = `【面试题 ${q.id}】${q.title}\n【题目场景】${q.scenario}\n${q.code ? "【相关代码/日志】\n" + q.code + "\n" : ""}【参考核心踩分点】\n${rubricStr}\n\n【候选人的口述回答】\n${userAns}`;

    state.aiHistory = [
      { role: "system", content: sysPrompt },
      { role: "user", content: firstUserMsg }
    ];
    renderAiMessages();

    const btn = document.getElementById("btn-ai-grade");
    btn.disabled = true;
    btn.textContent = "🤖 AI 面试官正在批改...";
    try {
      const reply = await callAiInterviewer(state.aiHistory, 25000);
      if (reply) {
        state.aiHistory.push({ role: "assistant", content: reply });
        renderAiMessages();
      }
    } catch (err) {
      state.aiHistory.push({ role: "assistant", content: `调用失败：${err.message}\n提示：你也可以直接点击「一键复制」免费贴回 Antigravity 对话框进行深度模拟面。` });
      renderAiMessages();
    } finally {
      btn.disabled = false;
      btn.textContent = "🤖 网页内直连 AI 面试官批改 & 追问";
    }
  }

  async function sendAiFollowUp() {
    const input = document.getElementById("ai-followup-input");
    const txt = input.value.trim();
    if (!txt || state.aiHistory.length === 0) return;
    input.value = "";
    state.aiHistory.push({ role: "user", content: txt });
    renderAiMessages();

    const btn = document.getElementById("btn-ai-reply");
    btn.disabled = true;
    try {
      const reply = await callAiInterviewer(state.aiHistory, 25000);
      if (reply) {
        state.aiHistory.push({ role: "assistant", content: reply });
        renderAiMessages();
      }
    } catch (err) {
      state.aiHistory.push({ role: "assistant", content: `追问调用失败：${err.message}` });
      renderAiMessages();
    } finally {
      btn.disabled = false;
    }
  }

  // =========================================================
  // 📞 语音电话面试舱核心引擎（TTS + 自适应组卷 + 两轮追问 + 成长曲线）
  // =========================================================
  function initTtsVoices() {
    if (!("speechSynthesis" in window)) return;
    const load = () => {
      state.ttsVoices = window.speechSynthesis.getVoices() || [];
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }

  function pickBestZhVoice() {
    const voices = state.ttsVoices.length ? state.ttsVoices : (window.speechSynthesis ? window.speechSynthesis.getVoices() : []);
    if (!voices || voices.length === 0) return null;
    const preferred = ["xiaoxiao", "yunxi", "xiaoyi", "yunjian", "zh-cn", "chinese"];
    for (const key of preferred) {
      const found = voices.find((v) => `${v.name} ${v.lang}`.toLowerCase().includes(key));
      if (found) return found;
    }
    return voices.find((v) => (v.lang || "").toLowerCase().startsWith("zh")) || null;
  }

  function stopTts() {
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
    const avatar = document.getElementById("interviewer-avatar");
    if (avatar) avatar.classList.remove("speaking");
  }

  function speakInterviewer(text, rate, onEnd) {
    stopTts();
    state.call.lastSpokenText = text;
    const subEl = document.getElementById("call-subtitle");
    subEl.textContent = text;
    if (state.call.showSubtitle) subEl.classList.remove("hidden");
    else subEl.classList.add("hidden");

    const avatar = document.getElementById("interviewer-avatar");
    const phaseEl = document.getElementById("call-phase-text");

    if (!("speechSynthesis" in window)) {
      // 浏览器无语音合成能力时自动显示字幕兜底，不卡死
      state.call.showSubtitle = true;
      subEl.classList.remove("hidden");
      document.getElementById("btn-toggle-sub").textContent = "🙈 隐藏字幕";
      phaseEl.textContent = "👂 面试官已提问（当前环境无语音包，已自动开启字幕）";
      if (onEnd) onEnd();
      return;
    }

    const clauses = String(text || "")
      .split(/(?<=[。！？；\n])/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (clauses.length === 0) {
      if (onEnd) onEnd();
      return;
    }

    const voice = pickBestZhVoice();
    let idx = 0;
    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      avatar.classList.remove("speaking");
      if (state.call.active) {
        phaseEl.textContent = "🎙️ 面试官已问完，请开口作答...";
      }
      if (onEnd) onEnd();
    };

    avatar.classList.add("speaking");
    phaseEl.textContent = "🔊 面试官正在说话，请认真听题...";

    const speakNext = () => {
      if (!state.call.active || idx >= clauses.length) {
        finishOnce();
        return;
      }
      const utt = new SpeechSynthesisUtterance(clauses[idx]);
      utt.lang = "zh-CN";
      utt.rate = rate || 1.0;
      if (voice) utt.voice = voice;

      let clauseDone = false;
      const fallbackMs = Math.max(4500, clauses[idx].length * 420);
      const safeTimer = setTimeout(() => {
        if (!clauseDone) {
          clauseDone = true;
          idx++;
          speakNext();
        }
      }, fallbackMs);

      utt.onend = () => {
        if (clauseDone) return;
        clauseDone = true;
        clearTimeout(safeTimer);
        idx++;
        speakNext();
      };
      utt.onerror = () => {
        if (clauseDone) return;
        clauseDone = true;
        clearTimeout(safeTimer);
        // 语音报错时自动展开字幕兜底
        state.call.showSubtitle = true;
        subEl.classList.remove("hidden");
        document.getElementById("btn-toggle-sub").textContent = "🙈 隐藏字幕";
        finishOnce();
      };

      try {
        window.speechSynthesis.speak(utt);
      } catch (e) {
        clearTimeout(safeTimer);
        finishOnce();
      }
    };

    speakNext();
  }

  function pickCallQuestions(count, scope) {
    const picked = [];
    const usedIds = new Set();
    const addIfValid = (q) => {
      if (q && !usedIds.has(q.id) && picked.length < count) {
        usedIds.add(q.id);
        picked.push(q);
      }
    };

    if (scope === "wrong_only") {
      const weak = questions
        .filter((q) => {
          const st = getRecord(q.id).status;
          return st === "wrong" || st === "review";
        })
        .sort((a, b) => (getRecord(a.id).updatedAt || 0) - (getRecord(b.id).updatedAt || 0));
      weak.forEach(addIfValid);
      if (picked.length < count) {
        questions.filter((q) => getRecord(q.id).status === "todo").forEach(addIfValid);
      }
      if (picked.length < count) {
        questions.forEach(addIfValid);
      }
      return picked;
    }

    if (scope === "CORE") {
      const coreList = questions.filter((q) => isCoreQuestion(q.id));
      coreList
        .filter((q) => getRecord(q.id).status === "wrong" || getRecord(q.id).status === "review")
        .forEach(addIfValid);
      coreList.filter((q) => getRecord(q.id).status === "todo").forEach(addIfValid);
      coreList.forEach(addIfValid);
      return picked;
    }

    if (scope !== "adaptive") {
      const modList = questions.filter((q) => q.module === scope);
      // 模块专场：先抽错题/未刷，再补其余
      modList
        .filter((q) => getRecord(q.id).status === "wrong" || getRecord(q.id).status === "review")
        .forEach(addIfValid);
      modList.filter((q) => getRecord(q.id).status === "todo").forEach(addIfValid);
      modList.forEach(addIfValid);
      return picked;
    }

    // adaptive 智能进阶组卷：40% 历史薄弱题（最久未复考优先） + 60% 新题推进
    const weakTarget = Math.ceil(count * 0.4);
    const weakPool = questions
      .filter((q) => {
        const st = getRecord(q.id).status;
        return st === "wrong" || st === "review";
      })
      .sort((a, b) => (getRecord(a.id).updatedAt || 0) - (getRecord(b.id).updatedAt || 0));

    for (const q of weakPool) {
      if (picked.length >= weakTarget) break;
      addIfValid(q);
    }

    const todoPool = questions.filter((q) => getRecord(q.id).status === "todo");
    todoPool.forEach(addIfValid);

    if (picked.length < count) {
      const rest = questions
        .slice()
        .sort((a, b) => (getRecord(a.id).lastScore || 0) - (getRecord(b.id).lastScore || 0));
      rest.forEach(addIfValid);
    }

    return picked;
  }

  function stopCallMic() {
    if (state.call.recognition) {
      try {
        state.call.recognition.stop();
      } catch (e) {}
    }
    state.call.isMicOn = false;
    const btn = document.getElementById("btn-call-mic");
    if (btn) {
      btn.classList.remove("recording");
      btn.textContent = "🎙️ 开启网页麦克风";
    }
  }

  function toggleCallMic() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.getElementById("btn-call-mic");
    if (!SpeechRecognition) {
      showToast("当前浏览器不支持网页麦克风 API，直接点文本框按 Win + H 说话即可！");
      return;
    }
    if (state.call.isMicOn) {
      stopCallMic();
      return;
    }
    try {
      const rec = new SpeechRecognition();
      rec.lang = "zh-CN";
      rec.continuous = true;
      rec.interimResults = false;
      rec.onstart = () => {
        state.call.isMicOn = true;
        btn.classList.add("recording");
        btn.textContent = "⏹️ 收音中（点击暂停）";
      };
      rec.onresult = (ev) => {
        const ta = document.getElementById("call-answer-input");
        let chunk = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) chunk += ev.results[i][0].transcript;
        }
        if (chunk) ta.value = ta.value ? `${ta.value} ${chunk}` : chunk;
      };
      rec.onerror = () => {
        showToast("本地网页麦克风受限，推荐点击下方输入框后按 Win + H 开口说话！");
        stopCallMic();
      };
      rec.onend = () => {
        state.call.isMicOn = false;
        btn.classList.remove("recording");
        btn.textContent = "🎙️ 开启网页麦克风";
      };
      state.call.recognition = rec;
      rec.start();
    } catch (e) {
      showToast("请直接点击文本框按 Win + H 使用 Windows 语音输入");
    }
  }

  function renderCallStep() {
    const q = state.call.queue[state.call.index];
    if (!q) {
      finishPhoneCall();
      return;
    }
    const total = state.call.queue.length;
    const roundLabel = state.call.round === 1 ? "第一轮 · 主提问" : "第二轮 · 连环追问";
    document.getElementById("call-progress-text").textContent = `第 ${state.call.index + 1} / ${total} 题 · ${roundLabel}`;

    const codeBox = document.getElementById("call-code-box");
    const codeContent = document.getElementById("call-code-content");
    if (q.code && q.code.trim()) {
      codeBox.classList.remove("hidden");
      codeContent.textContent = q.code;
    } else {
      codeBox.classList.add("hidden");
      codeContent.textContent = "";
    }

    const inputEl = document.getElementById("call-answer-input");
    inputEl.value = "";
    const nextBtn = document.getElementById("btn-call-next");
    const hintEl = document.getElementById("call-round-hint");
    const callHintCard = document.getElementById("call-hint-card");
    state.call.callHintLevel = 0;
    callHintCard.classList.add("hidden");
    callHintCard.innerHTML = "";

    if (state.call.round === 1) {
      nextBtn.textContent = "✅ 主问题说完了，听面试官追问";
      hintEl.textContent = "第一轮：先分点说出核心逻辑（卡壳可点上方“💡 提示思路”），说完点右侧进入追问";
      const greeting = state.call.index === 0
        ? `你好，欢迎参加今天北京 AI 初创的模拟电话面试，我是你的面试官。我们一共聊 ${total} 道核心题，放松自然回答就行。第一题：`
        : `好，我们进入第 ${state.call.index + 1} 题：`;
      const codeHint = q.code && q.code.trim() ? "我已经在屏幕上给你共享了一段代码片段，请看着屏幕回答。" : "";
      let coachCue = "";
      if (state.call.coachMode) {
        const hookNames = q.rubric.map((r, i) => `第${i + 1}点，${r.point}`).join("；");
        coachCue = `提示一下，你可以顺着这四个方向来组织回答：${hookNames}。挑你最熟的先说说看。`;
        state.call.callHintLevel = 1;
        renderCallHintCard(q, 1);
      }
      const spoken = `${greeting}${q.title}。${codeHint}${q.scenario}${coachCue}`;
      speakInterviewer(spoken, state.call.rate);
    } else {
      nextBtn.textContent = state.call.index === total - 1
        ? "✅ 追问说完了，结束通话看诊断单"
        : "✅ 追问说完了，进入下一题";
      hintEl.textContent = "第二轮：针对面试官的追问补充你的实战应对思路（卡壳同样可点提示）";
      speakInterviewer(state.call.currentFollowUpQ, state.call.rate);
    }
  }

  function renderCallHintCard(q, level) {
    const card = document.getElementById("call-hint-card");
    if (!q || level <= 0) {
      card.classList.add("hidden");
      return;
    }
    card.classList.remove("hidden");
    if (state.call.round === 1) {
      if (level === 1) {
        const pills = q.rubric.map((r, i) => `<span class="call-hint-pill">${i + 1}. ${escapeHtml(r.point)}</span>`).join("");
        card.innerHTML = `<div><b>💡 教练破题方向（顺着这 4 个词开口说，不用背全文）：</b></div><div class="call-hint-pills">${pills}</div>`;
      } else {
        const lines = q.rubric.map((r, i) => `<div style="margin-top:4px;"><b>${i + 1}. ${escapeHtml(r.point)}：</b>${escapeHtml(r.desc)}</div>`).join("");
        card.innerHTML = `<div><b>💡 教练骨架提示（看着下面要点用自己的话串起来）：</b></div>${lines}`;
      }
    } else {
      const refText = q.followUp && q.followUp.a ? q.followUp.a : "";
      const preview = level === 1 ? `${refText.slice(0, 48)}……（再点一次提示可看完整思路）` : refText;
      card.innerHTML = `<div><b>💡 追问破题切入点：</b>${escapeHtml(preview)}</div>`;
    }
  }

  function handleCallHintClick() {
    const q = state.call.queue[state.call.index];
    if (!q) return;
    const nextLevel = state.call.callHintLevel >= 2 ? 2 : state.call.callHintLevel + 1;
    state.call.callHintLevel = nextLevel;
    renderCallHintCard(q, nextLevel);
    if (state.call.round === 1 && nextLevel === 1) {
      const hookNames = q.rubric.map((r, i) => `第${i + 1}，${r.point}`).join("；");
      speakInterviewer(`别紧张，我给你递个话头，可以顺着这四个方向说：${hookNames}。`, state.call.rate);
    } else if (state.call.round === 1 && nextLevel === 2) {
      showToast("💡 已展开每个方向的一句话白话原理，照着骨架用自己话说一遍吧！");
    } else {
      showToast("💡 已给出追问破题提示！");
    }
  }

  async function handleCallNext() {
    const q = state.call.queue[state.call.index];
    if (!q) return;
    stopTts();
    stopCallMic();

    const ansText = document.getElementById("call-answer-input").value.trim();
    const nextBtn = document.getElementById("btn-call-next");

    if (state.call.round === 1) {
      const mainEval = evaluateOffline(q, ansText);
      state.call.results.push({
        qid: q.id,
        title: q.title,
        module: q.module,
        mainAnswer: ansText,
        mainEval,
        followUpQ: q.followUp.q,
        followUpAnswer: "",
        followUpScore: 0,
        finalScore: mainEval.score
      });

      // 准备第二轮追问（如配置了在线 API Key 尝试动态追问，否则瞬时离线过渡）
      let transition = mainEval.score >= 75
        ? "嗯，核心逻辑抓得很准。那我接着往下深挖一个实战问题："
        : ansText.length > 0
          ? "好，大概思路我听到了，不过有几个关键点还可以补全。我接着追问你一下："
          : "没关系，这道题可以先记进复盘。我换个追问角度看看你平时的实战直觉：";
      let fq = `${transition}${q.followUp.q}`;

      if (state.aiConfig.apiKey && ansText.length >= 10) {
        nextBtn.disabled = true;
        document.getElementById("call-phase-text").textContent = "🤖 面试官正在根据你的回答思考追问...";
        try {
          const aiReply = await callAiInterviewer([
            {
              role: "system",
              content: "你是北京 AI 初创电话面试官。根据候选人刚才的口述回答，先用一句话简短回应（不超过20字），然后提出 1 个简短犀利的口语化追问（总字数不超过 80 字，纯口语无 Markdown）。"
            },
            {
              role: "user",
              content: `面试题：${q.title}\n候选人回答：${ansText}\n参考追问方向：${q.followUp.q}`
            }
          ], 7000);
          if (aiReply && aiReply.trim()) {
            fq = aiReply.trim();
            state.call.results[state.call.results.length - 1].followUpQ = fq;
          }
        } catch (e) {
          // 超时或失败无缝回退离线追问
        } finally {
          nextBtn.disabled = false;
        }
      }

      state.call.currentFollowUpQ = fq;
      state.call.round = 2;
      renderCallStep();
    } else {
      const currRes = state.call.results[state.call.results.length - 1];
      currRes.followUpAnswer = ansText;
      currRes.followUpScore = evaluateFollowUpOffline(q.followUp.a, ansText);
      currRes.finalScore = Math.round(currRes.mainEval.score * 0.75 + currRes.followUpScore * 0.25);

      const newStatus = currRes.finalScore >= 75 ? "mastered" : currRes.finalScore >= 50 ? "review" : "wrong";
      setRecord(q.id, {
        answer: currRes.mainAnswer || getRecord(q.id).answer,
        lastScore: currRes.finalScore,
        status: newStatus
      });
      bumpTodayCount(q.id);

      state.call.index++;
      state.call.round = 1;
      if (state.call.index >= state.call.queue.length) {
        finishPhoneCall();
      } else {
        renderCallStep();
      }
    }
  }

  function startPhoneCall() {
    const count = parseInt(document.getElementById("call-count-select").value, 10) || 3;
    const scope = document.getElementById("call-scope-select").value || "adaptive";
    const rate = parseFloat(document.getElementById("call-rate-select").value) || 1.0;
    const blindMode = document.getElementById("call-blind-select").value === "blind";
    const coachMode = document.getElementById("call-coach-select").value === "coach";

    const picked = pickCallQuestions(count, scope);
    if (picked.length === 0) {
      showToast("当前筛选没有可用题目");
      return;
    }

    document.getElementById("call-setup-modal").classList.add("hidden");
    document.getElementById("phone-cabin-overlay").classList.remove("hidden");

    state.call.active = true;
    state.call.queue = picked;
    state.call.index = 0;
    state.call.round = 1;
    state.call.rate = rate;
    state.call.showSubtitle = !blindMode;
    state.call.coachMode = coachMode;
    state.call.callHintLevel = 0;
    state.call.startedAt = Date.now();
    state.call.results = [];
    state.call.lastSavedSessionId = null;

    document.getElementById("btn-toggle-sub").textContent = state.call.showSubtitle ? "🙈 隐藏字幕" : "👁️ 显示字幕";
    document.getElementById("call-timer").textContent = "00:00";

    clearInterval(state.call.timerId);
    state.call.timerId = setInterval(() => {
      const sec = Math.floor((Date.now() - state.call.startedAt) / 1000);
      document.getElementById("call-timer").textContent = formatDuration(sec);
    }, 1000);

    renderCallStep();
  }

  function finishPhoneCall() {
    stopTts();
    stopCallMic();
    clearInterval(state.call.timerId);
    state.call.active = false;
    document.getElementById("phone-cabin-overlay").classList.add("hidden");

    // 如果中途挂断但当前输入框里有未提交的作答，尽量补录第一轮
    const results = state.call.results;
    if (results.length === 0) {
      showToast("通话已取消（未完成任何题目，未计入成长档案）");
      return;
    }

    const durationSec = Math.max(1, Math.floor((Date.now() - state.call.startedAt) / 1000));
    const totalScore = Math.round(results.reduce((acc, r) => acc + r.finalScore, 0) / results.length);
    const prevSessions = state.progress.callSessions;
    const prevScore = prevSessions.length > 0 ? prevSessions[prevSessions.length - 1].totalScore : null;

    const sessionRecord = {
      id: `CALL-${Date.now()}`,
      date: getTodayKey(),
      timestamp: Date.now(),
      durationSec,
      totalScore,
      qids: results.map((r) => r.qid),
      items: results.map((r) => ({
        qid: r.qid,
        title: r.title,
        finalScore: r.finalScore,
        mainScore: r.mainEval.score,
        followUpScore: r.followUpScore
      }))
    };

    state.progress.callSessions.push(sessionRecord);
    state.call.lastSavedSessionId = sessionRecord.id;
    saveProgress();
    renderAll();
    renderCallReportModal(sessionRecord, results, prevScore);
  }

  function renderCallReportModal(session, results, prevScore) {
    const modal = document.getElementById("call-report-modal");
    modal.classList.remove("hidden");

    const circle = document.getElementById("report-total-score");
    circle.textContent = `${session.totalScore}`;
    circle.className = "score-circle " + (session.totalScore >= 80 ? "high" : session.totalScore >= 55 ? "mid" : "low");

    const deltaStr = prevScore === null
      ? "🎉 这是你的第 1 场模拟电话面！已建立 Day 1 基线"
      : session.totalScore > prevScore
        ? `📈 较上一场进步 +${session.totalScore - prevScore} 分！`
        : session.totalScore === prevScore
          ? "➡️ 与上一场持平，攻克下方标红漏项立刻突破"
          : `📉 较上一场波动 ${session.totalScore - prevScore} 分（新题变难正常，趁热重说一遍即可提分）`;

    document.getElementById("report-headline").textContent =
      session.totalScore >= 80 ? "表现很稳！已接近北京 25~35k 电话面通过线" : "复盘黄金时间：把下面标红的漏项趁热重说一遍！";
    document.getElementById("report-meta").textContent = `通话时长 ${formatDuration(session.durationSec)} · 共 ${results.length} 题 · ${deltaStr}`;

    const container = document.getElementById("call-report-items");
    container.innerHTML = results.map((r, idx) => {
      const q = questions.find((item) => item.id === r.qid);
      const chipsHtml = r.mainEval.details.map((d) =>
        `<span class="r-chip ${d.hit ? "hit" : "miss"}">${d.hit ? "✅" : "❌"} ${escapeHtml(d.item.point)}</span>`
      ).join("");
      const needRespeak = r.finalScore < 75;
      return `
        <div class="report-q-card" data-report-idx="${idx}">
          <div class="report-q-head">
            <span class="report-q-title">${escapeHtml(r.qid)} · ${escapeHtml(r.title)}</span>
            <span class="tag ${r.finalScore >= 75 ? "tag-module" : "tag-freq"}">本题得分：${r.finalScore} 分（主问 ${r.mainEval.score} / 追问 ${r.followUpScore}）</span>
          </div>
          <div class="report-rubric-chips">${chipsHtml}</div>
          <div class="report-q-ans"><b>你当时主回答：</b>${escapeHtml(r.mainAnswer || "（未作答）")}\n<b>追问（${escapeHtml(r.followUpQ)}）：</b>${escapeHtml(r.followUpAnswer || "（未作答）")}</div>
          <div class="spoken-box" style="margin-bottom:8px;padding:10px 12px;">
            <h4 style="margin-bottom:8px;">🗣️ 40 秒大白话口述参考（先结论后论点）</h4>
            <div class="spoken-pyramid">${formatSpokenAnswerHtml(q ? q.spokenAnswer : "")}</div>
          </div>
          ${needRespeak ? `
            <div class="respeak-box" id="respeak-box-${idx}">
              <div style="font-size:12.5px;font-weight:700;color:#92400e;">🔥 刻意练习纠偏：趁热不看上面标准稿，把漏掉的点用自己话重说一遍（达 75 分当场移出错题本！）</div>
              <textarea id="respeak-input-${idx}" rows="2" placeholder="点这里按 Win+H 语音重说一遍漏掉的核心逻辑..."></textarea>
              <button class="btn btn-primary btn-sm" data-respeak-btn="${idx}">✅ 提交重说检验通关</button>
              <span id="respeak-msg-${idx}" style="font-size:12px;margin-left:8px;font-weight:600;"></span>
            </div>
          ` : `<div style="font-size:12px;color:#16a34a;font-weight:600;">✅ 本题已达标，继续保持！</div>`}
        </div>
      `;
    }).join("");

    container.querySelectorAll("[data-respeak-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.respeakBtn, 10);
        const r = results[idx];
        const q = questions.find((item) => item.id === r.qid);
        const txt = document.getElementById(`respeak-input-${idx}`).value.trim();
        const msgEl = document.getElementById(`respeak-msg-${idx}`);
        if (!txt) {
          msgEl.textContent = "请先开口说一遍再点检验！";
          msgEl.style.color = "#dc2626";
          return;
        }
        const reEval = evaluateOffline(q, txt);
        if (reEval.score >= 75) {
          setRecord(q.id, { answer: txt, lastScore: reEval.score, status: "mastered" });
          msgEl.textContent = `🎉 纠偏通关（${reEval.score} 分）！已升级为 ✅ 已掌握`;
          msgEl.style.color = "#16a34a";
          renderStats();
          renderModuleTabs();
          renderQuestionList();
        } else {
          const missed = reEval.details.filter((d) => !d.hit).map((d) => d.item.point).join("、");
          msgEl.textContent = `当前 ${reEval.score} 分，还漏了：${missed}，再补一句！`;
          msgEl.style.color = "#d97706";
        }
      });
    });
  }

  function renderGrowthModal() {
    const sessions = state.progress.callSessions || [];
    const totalCalls = sessions.length;
    const best = totalCalls ? Math.max(...sessions.map((s) => s.totalScore)) : null;
    const recent5 = sessions.slice(-5);
    const recentAvg = recent5.length ? Math.round(recent5.reduce((a, s) => a + s.totalScore, 0) / recent5.length) : null;
    const masteredCnt = questions.filter((q) => getRecord(q.id).status === "mastered").length;
    const pct = questions.length ? Math.round((masteredCnt / questions.length) * 100) : 0;

    document.getElementById("kpi-total-calls").textContent = `${totalCalls} 场`;
    document.getElementById("kpi-best-score").textContent = best === null ? "-" : `${best} 分`;
    document.getElementById("kpi-recent-avg").textContent = recentAvg === null ? "-" : `${recentAvg} 分`;
    document.getElementById("kpi-mastered-pct").textContent = `${pct}% (${masteredCnt}/${questions.length})`;

    const deltaBadge = document.getElementById("growth-delta-badge");
    if (totalCalls >= 2) {
      const diff = sessions[totalCalls - 1].totalScore - sessions[0].totalScore;
      deltaBadge.textContent = diff >= 0 ? `较第 1 场累计提升 +${diff} 分` : `较第 1 场变化 ${diff} 分`;
    } else {
      deltaBadge.textContent = "";
    }

    // 绘制原生 SVG 折线图（兼容 0 场、1 场、多场，严格防除零 NaN）
    const chartBox = document.getElementById("growth-chart-box");
    if (totalCalls === 0) {
      chartBox.innerHTML = `<div style="padding:45px 12px;text-align:center;color:#64748b;font-size:13.5px;">你还没有拨打过模拟电话面试！点击顶部绿色按钮「📞 拨通今日电话面试」，打完第 1 场就会自动生成你的每日成长曲线。</div>`;
    } else {
      const displaySessions = sessions.slice(-20); // 展示最近 20 场保持清晰
      const W = 760;
      const H = 190;
      const padL = 42;
      const padR = 24;
      const padT = 20;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const xFor = (i) => {
        if (displaySessions.length === 1) return padL + plotW / 2;
        return padL + (i / (displaySessions.length - 1)) * plotW;
      };
      const yFor = (score) => padT + ((100 - Math.max(0, Math.min(100, score))) / 100) * plotH;

      const y80 = yFor(80);
      const pts = displaySessions.map((s, i) => ({ x: xFor(i), y: yFor(s.totalScore), s, idx: i + 1 }));
      const polylinePts = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

      const gridLines = [0, 25, 50, 75, 100].map((v) => {
        const y = yFor(v).toFixed(1);
        return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
                <text x="${padL - 8}" y="${Number(y) + 4}" font-size="11" fill="#64748b" text-anchor="end">${v}</text>`;
      }).join("");

      const dots = pts.map((p) => `
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${p.s.totalScore >= 80 ? "#16a34a" : "#2563eb"}" stroke="#fff" stroke-width="2" />
        <text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(1)}" font-size="11" font-weight="700" fill="#1e293b" text-anchor="middle">${p.s.totalScore}</text>
        <text x="${p.x.toFixed(1)}" y="${H - 8}" font-size="10.5" fill="#64748b" text-anchor="middle">D${p.idx}</text>
      `).join("");

      chartBox.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
          ${gridLines}
          <line x1="${padL}" y1="${y80.toFixed(1)}" x2="${W - padR}" y2="${y80.toFixed(1)}" stroke="#16a34a" stroke-width="1.5" stroke-dasharray="6,4" />
          <text x="${W - padR}" y="${(y80 - 5).toFixed(1)}" font-size="11" font-weight="700" fill="#16a34a" text-anchor="end">80分 Offer 稳过线</text>
          ${pts.length >= 2 ? `<polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${polylinePts}" />` : ""}
          ${dots}
        </svg>
      `;
    }

    const histEl = document.getElementById("growth-history-list");
    if (totalCalls === 0) {
      histEl.innerHTML = `<div style="color:#64748b;font-size:13px;">暂无历史记录</div>`;
    } else {
      histEl.innerHTML = sessions.slice().reverse().map((s, revIdx) => {
        const no = totalCalls - revIdx;
        return `
          <div class="history-row">
            <div>
              <b>第 ${no} 场</b> · ${escapeHtml(s.date)} · 用时 ${formatDuration(s.durationSec)}
              <div style="font-size:12px;color:#64748b;margin-top:2px;">考察题号：${escapeHtml((s.qids || []).join("、"))}</div>
            </div>
            <span class="tag ${s.totalScore >= 80 ? "tag-module" : "tag-freq"}" style="font-size:14px;">${s.totalScore} 分</span>
          </div>
        `;
      }).join("");
    }

    document.getElementById("growth-modal").classList.remove("hidden");
  }

  function bindEvents() {
    document.getElementById("status-filters").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      document.querySelectorAll("#status-filters .chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      state.activeStatus = btn.dataset.status;
      renderQuestionList();
    });

    document.getElementById("search-input").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderQuestionList();
    });

    document.getElementById("btn-grade").addEventListener("click", () => handleGrade(false));
    document.getElementById("btn-peek-answer").addEventListener("click", () => handleGrade(true));

    document.getElementById("btn-clear-answer").addEventListener("click", () => {
      document.getElementById("user-answer").value = "";
      document.getElementById("user-answer").focus();
    });

    document.getElementById("btn-prev").addEventListener("click", () => navigateRelative(-1));
    document.getElementById("btn-next").addEventListener("click", () => navigateRelative(1));

    document.querySelectorAll("[data-set-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = getCurrentQuestion();
        if (!q) return;
        const st = btn.dataset.setStatus;
        setRecord(q.id, { status: st });
        renderStats();
        renderModuleTabs();
        renderQuestionList();
        renderQuestionStage(true);
        showToast(`已将 ${q.id} 标记为：${statusLabel(st)}`);
      });
    });

    document.getElementById("btn-toggle-followup").addEventListener("click", (e) => {
      const box = document.getElementById("followup-a");
      const hidden = box.classList.toggle("hidden");
      e.target.textContent = hidden ? "展开追问应对要点" : "收起追问应对要点";
    });

    document.getElementById("btn-copy-prompt").addEventListener("click", () => {
      const q = getCurrentQuestion();
      if (!q) return;
      const ans = document.getElementById("user-answer").value.trim() || "（我目前还没想到完整思路，请先提示我第一步怎么思考）";
      const prompt = [
        `【模拟面试判卷请求】请以北京 AI 初创 25~30k 面试官标准批改我的口述回答：`,
        `- 题号与标题：${q.id} ${q.title}`,
        `- 题目场景：${q.scenario}`,
        q.code ? `- 代码/日志片段：\n${q.code}` : "",
        `- 我的口述回答：${ans}`,
        `请告诉我：1) 逻辑打分(0-100)；2) 答对了哪几点；3) 漏掉的关键原理或容易被挑战的漏洞；4) 向我发起 1 个连环追问！`
      ].filter(Boolean).join("\n");

      copyTextSafely(prompt)
        .then(() => showToast("✅ 已复制！直接回 Antigravity 对话框按 Ctrl+V 粘贴即可深度点评"))
        .catch(() => showToast("复制失败，请手动选中复制"));
    });

    document.getElementById("btn-ai-grade").addEventListener("click", startAiGrade);
    document.getElementById("btn-ai-reply").addEventListener("click", sendAiFollowUp);
    document.getElementById("btn-close-ai-chat").addEventListener("click", () => {
      document.getElementById("ai-chat-panel").classList.add("hidden");
    });

    // 随机抽 5 题
    document.getElementById("btn-mock-5").addEventListener("click", () => {
      const pool = questions.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, 5).map((q) => q.id);
      state.mockIds = picked;
      state.activeStatus = "all";
      state.searchQuery = "";
      document.getElementById("search-input").value = "";
      document.querySelectorAll("#status-filters .chip").forEach((c) => {
        c.classList.toggle("active", c.dataset.status === "all");
      });
      state.currentId = picked[0];
      renderAll();
      showToast("🎲 已为你随机抽取 5 道跨模块突击面试题！");
    });

    document.getElementById("btn-exit-mock").addEventListener("click", () => {
      state.mockIds = null;
      renderAll();
    });

    // 导出 / 导入备份（含电话面试成长曲线数据）
    document.getElementById("btn-export").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.progress, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ai-qa-trainer-backup-${getTodayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("💾 学习进度与电话面试成长档案已导出");
    });

    document.getElementById("input-import").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || typeof parsed.records !== "object") throw new Error("格式无效");
          state.progress = {
            records: parsed.records || {},
            daily: parsed.daily || {},
            callSessions: Array.isArray(parsed.callSessions) ? parsed.callSessions : []
          };
          saveProgress();
          renderAll();
          showToast("📂 学习进度与通话成长档案恢复成功！");
        } catch (err) {
          showToast("导入失败：请选择之前导出的 JSON 备份文件");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    // AI 设置弹窗
    const mask = document.getElementById("ai-modal-mask");
    document.getElementById("btn-ai-settings").addEventListener("click", () => {
      document.getElementById("ai-base-url").value = state.aiConfig.baseUrl || "";
      document.getElementById("ai-model").value = state.aiConfig.model || "";
      document.getElementById("ai-api-key").value = state.aiConfig.apiKey || "";
      mask.classList.remove("hidden");
    });
    document.getElementById("btn-close-modal").addEventListener("click", () => mask.classList.add("hidden"));
    mask.addEventListener("click", (e) => {
      if (e.target === mask) mask.classList.add("hidden");
    });

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = AI_PRESETS[btn.dataset.preset];
        if (!p) return;
        document.getElementById("ai-base-url").value = p.baseUrl;
        document.getElementById("ai-model").value = p.model;
      });
    });

    document.getElementById("btn-save-ai").addEventListener("click", () => {
      saveAiConfig({
        baseUrl: document.getElementById("ai-base-url").value.trim(),
        model: document.getElementById("ai-model").value.trim(),
        apiKey: document.getElementById("ai-api-key").value.trim()
      });
      mask.classList.add("hidden");
      showToast("✅ AI 面试官配置已保存到本机浏览器");
    });

    document.getElementById("btn-clear-ai").addEventListener("click", () => {
      saveAiConfig({ baseUrl: "", model: "", apiKey: "" });
      mask.classList.add("hidden");
      showToast("已清空 API 配置");
    });

    // 📞 电话面试舱事件绑定
    const callSetupModal = document.getElementById("call-setup-modal");
    document.getElementById("btn-open-call").addEventListener("click", () => {
      callSetupModal.classList.remove("hidden");
    });
    document.getElementById("btn-close-call-setup").addEventListener("click", () => callSetupModal.classList.add("hidden"));
    document.getElementById("btn-cancel-call-setup").addEventListener("click", () => callSetupModal.classList.add("hidden"));
    document.getElementById("btn-start-call").addEventListener("click", startPhoneCall);
    document.getElementById("btn-call-hint").addEventListener("click", handleCallHintClick);

    // 📖 零基础破冰速懂卡与递梯子事件绑定
    document.getElementById("btn-toggle-learn").addEventListener("click", () => {
      const q = getCurrentQuestion();
      if (!q) return;
      const card = document.getElementById("learn-card");
      const willShow = card.classList.contains("hidden");
      if (willShow) {
        renderLearnCard(q);
        card.classList.remove("hidden");
      } else {
        stopTts();
        card.classList.add("hidden");
      }
    });
    document.getElementById("btn-hide-learn").addEventListener("click", () => {
      stopTts();
      document.getElementById("learn-card").classList.add("hidden");
      const ta = document.getElementById("user-answer");
      ta.focus();
      showToast("👏 好样的！现在凭刚才记住的 4 个关键词自己复述一遍吧");
    });
    document.getElementById("btn-speak-learn").addEventListener("click", () => {
      const q = getCurrentQuestion();
      if (!q) return;
      const hooks = q.rubric.map((r, i) => `第${i + 1}点，${r.point}`).join("；");
      const text = `这道题叫：${q.title}。记住四个核心破题口诀：${hooks}。下面听一遍 40 秒大白话口述示范：${formatSpokenForTts(q.spokenAnswer)}`;
      // 借用浏览器语音朗读（不依赖电话舱 active 状态）
      stopTts();
      if (!("speechSynthesis" in window)) {
        showToast("当前浏览器不支持语音朗读，直接阅读上方速懂卡即可");
        return;
      }
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = "zh-CN";
      utt.rate = 1.0;
      const voice = pickBestZhVoice();
      if (voice) utt.voice = voice;
      window.speechSynthesis.speak(utt);
      showToast("🔊 正在为你朗读本题速懂口诀与老兵口述示范...");
    });
    document.getElementById("btn-step-hint").addEventListener("click", () => {
      renderStepHint(getCurrentQuestion());
    });

    // 📱 移动端折叠题单开关
    document.getElementById("btn-toggle-sidebar").addEventListener("click", () => {
      const sb = document.getElementById("sidebar");
      setMobileSidebarOpen(sb.classList.contains("mobile-collapsed"));
    });

    // 📲 微信同步码弹窗（UTF-8 安全 Base64 + 智能无损合并）
    const syncModal = document.getElementById("sync-modal");
    document.getElementById("btn-open-sync").addEventListener("click", () => {
      try {
        const jsonStr = JSON.stringify(state.progress);
        const code = btoa(unescape(encodeURIComponent(jsonStr)));
        document.getElementById("sync-code-output").value = code;
      } catch (e) {
        document.getElementById("sync-code-output").value = "";
      }
      document.getElementById("sync-code-input").value = "";
      syncModal.classList.remove("hidden");
    });
    document.getElementById("btn-close-sync").addEventListener("click", () => syncModal.classList.add("hidden"));
    document.getElementById("btn-cancel-sync").addEventListener("click", () => syncModal.classList.add("hidden"));
    document.getElementById("btn-copy-sync").addEventListener("click", () => {
      const val = document.getElementById("sync-code-output").value.trim();
      if (!val) return;
      copyTextSafely(val)
        .then(() => showToast("✅ 同步码已复制！发到微信文件传输助手，在另一台设备粘贴即可"))
        .catch(() => showToast("复制失败，请长按框内全选复制"));
    });
    document.getElementById("btn-apply-sync").addEventListener("click", () => {
      const rawCode = document.getElementById("sync-code-input").value.trim();
      if (!rawCode) {
        showToast("请先粘贴另一台设备的同步码");
        return;
      }
      try {
        const jsonStr = decodeURIComponent(escape(atob(rawCode)));
        const incoming = JSON.parse(jsonStr);
        if (!incoming || typeof incoming.records !== "object") throw new Error("无效同步码");

        // 智能合并单题记录（保留更新时间更新的一方）
        const mergedRecords = Object.assign({}, state.progress.records);
        for (const [qid, incRec] of Object.entries(incoming.records || {})) {
          const localRec = mergedRecords[qid];
          if (!localRec || (incRec.updatedAt || 0) >= (localRec.updatedAt || 0)) {
            mergedRecords[qid] = incRec;
          }
        }
        // 智能合并每日计数
        const mergedDaily = Object.assign({}, state.progress.daily);
        for (const [day, arr] of Object.entries(incoming.daily || {})) {
          const set = new Set([...(mergedDaily[day] || []), ...(Array.isArray(arr) ? arr : [])]);
          mergedDaily[day] = Array.from(set);
        }
        // 智能合并电话通话档案（按 id 去重并按时间排序）
        const sessionMap = new Map();
        (state.progress.callSessions || []).forEach((s) => sessionMap.set(s.id, s));
        (incoming.callSessions || []).forEach((s) => sessionMap.set(s.id, s));
        const mergedSessions = Array.from(sessionMap.values()).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

        state.progress = { records: mergedRecords, daily: mergedDaily, callSessions: mergedSessions };
        saveProgress();
        renderAll();
        syncModal.classList.add("hidden");
        showToast(`🎉 同步成功！已合并全部错题进度与 ${mergedSessions.length} 场电话面试曲线`);
      } catch (err) {
        showToast("同步码格式无效，请确认完整复制了整串同步码");
      }
    });

    document.getElementById("btn-repeat-tts").addEventListener("click", () => {
      if (state.call.lastSpokenText) {
        speakInterviewer(state.call.lastSpokenText, state.call.rate);
      }
    });
    document.getElementById("btn-toggle-sub").addEventListener("click", (e) => {
      state.call.showSubtitle = !state.call.showSubtitle;
      document.getElementById("call-subtitle").classList.toggle("hidden", !state.call.showSubtitle);
      e.target.textContent = state.call.showSubtitle ? "🙈 隐藏字幕" : "👁️ 显示字幕";
    });
    document.getElementById("btn-call-mic").addEventListener("click", toggleCallMic);
    document.getElementById("btn-call-next").addEventListener("click", handleCallNext);
    document.getElementById("btn-hangup-call").addEventListener("click", finishPhoneCall);

    // 诊断单事件
    const reportModal = document.getElementById("call-report-modal");
    document.getElementById("btn-close-call-report").addEventListener("click", () => reportModal.classList.add("hidden"));
    document.getElementById("btn-done-call-report").addEventListener("click", () => reportModal.classList.add("hidden"));
    document.getElementById("btn-report-to-growth").addEventListener("click", () => {
      reportModal.classList.add("hidden");
      renderGrowthModal();
    });
    document.getElementById("btn-copy-call-report").addEventListener("click", () => {
      const results = state.call.results || [];
      const lines = [
        `【今日模拟电话面试总复盘请求】我刚刚完成了一场 ${results.length} 题的模拟电话面试（离线综合评分 ${document.getElementById("report-total-score").textContent} 分），请以北京 25~30k AI 初创 CTO 视角帮我做整场点评、指出我最大的表达/逻辑短板，并给出明天重点强化方向：`,
        ""
      ];
      results.forEach((r, i) => {
        lines.push(`第 ${i + 1} 题 [${r.qid}] ${r.title}（得分 ${r.finalScore}）`);
        lines.push(`- 我的主回答：${r.mainAnswer || "（未作答）"}`);
        lines.push(`- 追问：${r.followUpQ}`);
        lines.push(`- 我的追答：${r.followUpAnswer || "（未作答）"}`);
        lines.push("");
      });
      copyTextSafely(lines.join("\n"))
        .then(() => showToast("✅ 整场电话记录已复制！回 Antigravity 粘贴即可做 CTO 级深度复盘"))
        .catch(() => showToast("复制失败，请手动复制"));
    });

    // 进步曲线弹窗
    const growthModal = document.getElementById("growth-modal");
    document.getElementById("btn-open-growth").addEventListener("click", renderGrowthModal);
    document.getElementById("btn-close-growth").addEventListener("click", () => growthModal.classList.add("hidden"));
    growthModal.addEventListener("click", (e) => {
      if (e.target === growthModal) growthModal.classList.add("hidden");
    });

    // 沉浸模式：抽屉、钉住、工具下拉、深浅主题、快筛错题与解析续刷
    const toolsDropdown = document.getElementById("tools-dropdown");
    const closeToolsMenu = () => {
      if (toolsDropdown) toolsDropdown.classList.add("hidden");
    };

    document.getElementById("btn-drawer-toggle").addEventListener("click", () => {
      closeToolsMenu();
      setDrawerOpen(!document.body.classList.contains("drawer-open"));
    });
    document.getElementById("drawer-backdrop").addEventListener("click", () => setDrawerOpen(false));
    document.getElementById("btn-close-sidebar").addEventListener("click", () => setDrawerOpen(false));
    document.getElementById("btn-pin-sidebar").addEventListener("click", () => {
      const nextPinned = !document.body.classList.contains("sidebar-pinned");
      setSidebarPinned(nextPinned);
      showToast(nextPinned ? "📌 已钉住题单（双栏对照模式）" : "🧘 已切回单栏沉浸专注模式");
    });

    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      applyTheme(!document.body.classList.contains("dark-mode"));
    });

    document.getElementById("btn-tools-menu").addEventListener("click", (e) => {
      e.stopPropagation();
      toolsDropdown.classList.toggle("hidden");
    });
    toolsDropdown.addEventListener("click", () => closeToolsMenu());
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".tools-menu-wrap")) closeToolsMenu();
    });

    document.getElementById("btn-quick-core").addEventListener("click", () => {
      state.mockIds = null;
      if (state.activeModule === "CORE") {
        state.activeModule = "ALL";
        renderAll();
        showToast("📚 已切回全部 141 题完整题库");
        return;
      }
      state.activeModule = "CORE";
      state.activeStatus = "all";
      state.searchQuery = "";
      document.getElementById("search-input").value = "";
      document.querySelectorAll("#status-filters .chip").forEach((c) => {
        c.classList.toggle("active", c.dataset.status === "all");
      });
      const list = getFilteredQuestions();
      const firstTodo = list.find((q) => getRecord(q.id).status !== "mastered") || list[0];
      if (firstTodo) state.currentId = firstTodo.id;
      renderAll();
      setDrawerOpen(false);
      showToast(`🔥 已开启「核心必背 ${CORE_MUST_IDS.size} 题」专攻模式（决定 80% Offer）`);
    });

    document.getElementById("btn-quick-wrong").addEventListener("click", () => {
      state.mockIds = null;
      state.activeModule = "ALL";
      state.activeStatus = "wrong";
      document.querySelectorAll("#status-filters .chip").forEach((c) => {
        c.classList.toggle("active", c.dataset.status === "wrong");
      });
      const list = getFilteredQuestions();
      if (list.length > 0) {
        state.currentId = list[0].id;
        renderAll();
        showToast(`🔥 已切换至错题本专攻（共 ${list.length} 题）`);
      } else {
        showToast("🎉 太棒了！目前错题本是空的");
      }
    });

    document.getElementById("btn-retry-after-peek").addEventListener("click", () => {
      document.getElementById("result-card").classList.add("hidden");
      const ta = document.getElementById("user-answer");
      ta.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast("🙈 已遮住解析！趁热用自己的大白话复述一遍吧");
    });

    document.getElementById("btn-result-next").addEventListener("click", () => {
      navigateRelative(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // 沉浸键盘流快捷键
    document.addEventListener("keydown", (e) => {
      if (state.call && state.call.active) return;
      const tag = (e.target && e.target.tagName || "").toLowerCase();
      const inInput = tag === "textarea" || tag === "input" || tag === "select";

      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleGrade(false);
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        navigateRelative(-1);
        return;
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        navigateRelative(1);
        return;
      }
      if (e.altKey && (e.key === "h" || e.key === "H")) {
        e.preventDefault();
        renderStepHint(getCurrentQuestion());
        return;
      }
      if (e.key === "Escape") {
        setDrawerOpen(false);
        closeToolsMenu();
        return;
      }
      if (!inInput && e.key === "[") {
        e.preventDefault();
        setDrawerOpen(!document.body.classList.contains("drawer-open"));
      }
    });

    setupVoiceInput();
    initTtsVoices();
  }

  function initUiPreferences() {
    const pref = loadUiPref();
    if (pref.dark) applyTheme(true);
    if (pref.pinned && window.innerWidth > 960) setSidebarPinned(true);
    if (pref.lastId && questions.some((q) => q.id === pref.lastId)) {
      state.currentId = pref.lastId;
    }
  }

  function renderAll() {
    renderStats();
    renderModuleTabs();
    renderQuestionList();
    renderQuestionStage(false);
  }

  initUiPreferences();
  bindEvents();
  renderAll();
})();
