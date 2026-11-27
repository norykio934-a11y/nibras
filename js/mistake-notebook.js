// Nibras Al-Maarefah — Smart Mistake Notebook & Adaptive Drill Engine (V33)
import {
    db,
    currentLoggedInUser,
    escapeHtml,
    playGentleChime,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    increment
} from './core.js';

const MN_MAX_STORED = 120;
const MN_GEMS_PER_MASTERED = 5;
const MN_MAX_GEMS_PER_DRILL = 25;
const MN_MAX_REWARDED_DRILLS_DAY = 3;

let mnFilterStatus = 'active'; // 'active' | 'mastered' | 'all'
let mnFilterSubject = 'ALL';
let mnCloudLoadedForUid = '';

// Drill State
let mnDrillQueue = [];
let mnDrillIdx = 0;
let mnDrillMasteredNow = 0;
let mnDrillAnswered = false;

function getMnTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getMnStorageKey() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return 'nibras_mistakes_v1_' + uid;
}

function getMnRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return Number(localStorage.getItem('nibras_mn_rewards_' + uid + '_' + getMnTodayKey()) || 0);
}

function bumpMnRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    localStorage.setItem('nibras_mn_rewards_' + uid + '_' + getMnTodayKey(), String(getMnRewardCountToday() + 1));
}

function makeMistakeKey(subject, qText) {
    const norm = (String(subject || '') + '|' + String(qText || ''))
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
    let hash = 0;
    for (let i = 0; i < norm.length; i++) {
        hash = ((hash << 5) - hash) + norm.charCodeAt(i);
        hash |= 0;
    }
    return 'mk_' + Math.abs(hash).toString(36);
}

function loadMistakesLocal() {
    try {
        const raw = localStorage.getItem(getMnStorageKey());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) {
        return [];
    }
}

function saveMistakesLocal(list, syncCloud = true) {
    const trimmed = (Array.isArray(list) ? list : []).slice(0, MN_MAX_STORED);
    try {
        localStorage.setItem(getMnStorageKey(), JSON.stringify(trimmed));
    } catch (e) {}
    refreshMistakeNotebookBadges(trimmed);

    if (syncCloud && currentLoggedInUser && currentLoggedInUser.role === 'student' && currentLoggedInUser.id) {
        const uid = String(currentLoggedInUser.id);
        setDoc(doc(db, "mistake_notebooks", uid), {
            studentId: uid,
            items: trimmed,
            updatedAt: Date.now()
        }, { merge: true }).catch(() => {});
    }
}

async function syncMistakesFromCloud() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student' || !currentLoggedInUser.id) return;
    const uid = String(currentLoggedInUser.id);
    if (mnCloudLoadedForUid === uid) {
        refreshMistakeNotebookBadges();
        return;
    }
    mnCloudLoadedForUid = uid;
    try {
        const snap = await getDoc(doc(db, "mistake_notebooks", uid));
        if (snap.exists()) {
            const cloudItems = Array.isArray(snap.data().items) ? snap.data().items : [];
            const localItems = loadMistakesLocal();
            // Merge by id, keeping newer updatedAt
            const mergedMap = {};
            cloudItems.forEach(it => { if (it && it.id) mergedMap[it.id] = it; });
            localItems.forEach(it => {
                if (!it || !it.id) return;
                const prev = mergedMap[it.id];
                if (!prev || (it.updatedAt || 0) >= (prev.updatedAt || 0)) {
                    mergedMap[it.id] = it;
                }
            });
            const merged = Object.values(mergedMap).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            saveMistakesLocal(merged, false);
            if (document.getElementById('mistake-notebook-view')?.classList.contains('active')) {
                renderMistakeNotebook();
            }
        } else {
            refreshMistakeNotebookBadges();
        }
    } catch (e) {
        refreshMistakeNotebookBadges();
    }
}

function refreshMistakeNotebookBadges(cachedList) {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const list = Array.isArray(cachedList) ? cachedList : loadMistakesLocal();
    const activeCount = list.filter(m => !m.mastered).length;

    const pill = document.getElementById('stuQuickMistakesPill');
    if (pill) {
        pill.innerText = activeCount > 0 ? ('📓 أخطائي (' + activeCount + ')') : '📓 دفتر الأخطاء';
    }
    const chip = document.getElementById('stuMistakesTileChip');
    if (chip) {
        chip.innerText = activeCount > 0 ? (activeCount + ' للمراجعة') : 'سجلك نظيف ✨';
    }
}

function recordStudentMistake(entry) {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    if (!entry || !entry.q) return;

    const qText = String(entry.q).trim();
    if (!qText) return;
    const subject = String(entry.subject || 'مادة عامة').trim() || 'مادة عامة';
    const options = Array.isArray(entry.options) ? entry.options.map(o => String(o || '').trim()).filter(Boolean) : [];
    const correctIndex = typeof entry.correctIndex === 'number' ? entry.correctIndex : -1;
    const correctAnswer = entry.correctAnswer
        ? String(entry.correctAnswer).trim()
        : (correctIndex >= 0 && options[correctIndex] ? options[correctIndex] : '');
    const userAnswer = entry.userAnswer ? String(entry.userAnswer).trim() : 'لم تتم الإجابة';
    const source = entry.source || 'quiz'; // 'quiz' | 'battle' | 'anatomy' | 'manual'
    const sourceTitle = String(entry.sourceTitle || '').trim();
    const explanation = String(entry.explanation || '').trim();

    const id = makeMistakeKey(subject, qText);
    const list = loadMistakesLocal();
    const idx = list.findIndex(item => item.id === id);
    const now = Date.now();

    if (idx >= 0) {
        const existing = list[idx];
        existing.userAnswer = userAnswer;
        if (correctAnswer) existing.correctAnswer = correctAnswer;
        if (options.length >= 2) {
            existing.options = options;
            existing.correctIndex = correctIndex;
        }
        if (explanation) existing.explanation = explanation;
        existing.wrongCount = Number(existing.wrongCount || 1) + 1;
        existing.mastered = false;
        existing.updatedAt = now;
        list.splice(idx, 1);
        list.unshift(existing);
    } else {
        list.unshift({
            id: id,
            q: qText,
            subject: subject,
            options: options,
            correctIndex: correctIndex,
            userAnswer: userAnswer,
            correctAnswer: correctAnswer,
            explanation: explanation,
            source: source,
            sourceTitle: sourceTitle,
            wrongCount: 1,
            mastered: false,
            createdAt: now,
            updatedAt: now
        });
    }

    saveMistakesLocal(list, true);
}

window.openMistakeNotebook = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('mistake-notebook-view');
    }
    syncMistakesFromCloud();
    closeMistakeDrill(false);
    renderMistakeNotebook();
};

window.setMistakeFilterStatus = function(status) {
    mnFilterStatus = status || 'active';
    renderMistakeNotebook();
};

window.setMistakeFilterSubject = function(subj) {
    mnFilterSubject = subj || 'ALL';
    renderMistakeNotebook();
};

window.renderMistakeNotebook = function() {
    if (!currentLoggedInUser) return;
    const all = loadMistakesLocal();
    const activeItems = all.filter(m => !m.mastered);
    const masteredItems = all.filter(m => m.mastered);

    // Find weakest subject (most active mistakes)
    const subjCounts = {};
    activeItems.forEach(m => {
        const s = m.subject || 'مادة عامة';
        subjCounts[s] = (subjCounts[s] || 0) + 1;
    });
    let topWeakSubj = '';
    let topWeakNum = 0;
    Object.keys(subjCounts).forEach(s => {
        if (subjCounts[s] > topWeakNum) {
            topWeakNum = subjCounts[s];
            topWeakSubj = s;
        }
    });

    // Count drillable active MCQs
    const drillableCount = activeItems.filter(m =>
        (mnFilterSubject === 'ALL' || m.subject === mnFilterSubject) &&
        Array.isArray(m.options) && m.options.length >= 2 && m.correctIndex >= 0
    ).length;

    // 1. Hero Summary Card
    const heroEl = document.getElementById('mnHeroSummary');
    if (heroEl) {
        const weakPill = topWeakSubj
            ? '<span class="mn-weak-pill">🎯 أكثر مادة تحتاج تركيزاً: <b>' + escapeHtml(topWeakSubj) + '</b> (' + topWeakNum + ' أخطاء)</span>'
            : '<span class="mn-weak-pill">✨ سجلك ممتاز! لا توجد أخطاء متراكمة حالياً</span>';

        heroEl.innerHTML =
            '<div class="mn-hero-top">' +
                '<div style="min-width:0; flex:1;">' +
                    weakPill +
                    '<h3 style="margin:7px 0 4px; font-size:19px; font-weight:900; color:#fff;">حوّل أخطاءك إلى نقاط قوة قبل الامتحان</h3>' +
                    '<p style="margin:0; font-size:12.5px; opacity:0.93; line-height:1.6;">كل سؤال تخطئ فيه في الاختبارات أو تحدي 1 ضد 1 أو المشرحة يُحفظ هنا تلقائياً لتتدرب عليه أو تفهمه مع المعلم الذكي.</p>' +
                '</div>' +
                '<div class="mn-hero-counters">' +
                    '<div class="mn-cnt-box"><b>' + activeItems.length + '</b><small>قيد المراجعة</small></div>' +
                    '<div class="mn-cnt-box is-good"><b>' + masteredItems.length + '</b><small>تم إتقانها ✅</small></div>' +
                '</div>' +
            '</div>' +
            '<div class="mn-hero-actions">' +
                '<button type="button" class="mn-drill-cta" onclick="startMistakeDrill()"' + (drillableCount === 0 ? ' disabled' : '') + '>' +
                    '🎯 تدرب على أخطائي الآن (' + drillableCount + ' سؤال) • +5 💎/سؤال' +
                '</button>' +
                '<button type="button" class="mn-add-toggle-btn" onclick="toggleManualMistakeForm()">➕ أضف خطأً يدوياً</button>' +
            '</div>';
    }

    // 2. Status Tabs
    document.getElementById('mnTabActive')?.classList.toggle('active', mnFilterStatus === 'active');
    document.getElementById('mnTabMastered')?.classList.toggle('active', mnFilterStatus === 'mastered');
    document.getElementById('mnTabAll')?.classList.toggle('active', mnFilterStatus === 'all');
    const aCnt = document.getElementById('mnTabActiveCnt');
    if (aCnt) aCnt.innerText = String(activeItems.length);
    const mCnt = document.getElementById('mnTabMasteredCnt');
    if (mCnt) mCnt.innerText = String(masteredItems.length);

    // 3. Subject Filter Strip
    const subjStrip = document.getElementById('mnSubjectChips');
    if (subjStrip) {
        const allSubjs = Array.from(new Set(all.map(m => m.subject || 'مادة عامة')));
        if (mnFilterSubject !== 'ALL' && !allSubjs.includes(mnFilterSubject)) mnFilterSubject = 'ALL';
        subjStrip.innerHTML =
            '<button type="button" class="mn-subj-chip' + (mnFilterSubject === 'ALL' ? ' active' : '') + '" onclick="setMistakeFilterSubject(\'ALL\')">الكل (' + all.length + ')</button>' +
            allSubjs.map(s => {
                const cnt = all.filter(m => (m.subject || 'مادة عامة') === s).length;
                const safeS = escapeHtml(s);
                return '<button type="button" class="mn-subj-chip' + (mnFilterSubject === s ? ' active' : '') + '" onclick="setMistakeFilterSubject(\'' + safeS.replace(/'/g, '') + '\')">📘 ' + safeS + ' (' + cnt + ')</button>';
            }).join('');
    }

    // 4. Filtered List
    const filtered = all.filter(m => {
        if (mnFilterStatus === 'active' && m.mastered) return false;
        if (mnFilterStatus === 'mastered' && !m.mastered) return false;
        if (mnFilterSubject !== 'ALL' && (m.subject || 'مادة عامة') !== mnFilterSubject) return false;
        return true;
    });

    const listEl = document.getElementById('mnCardsList');
    if (!listEl) return;

    if (!filtered.length) {
        listEl.innerHTML =
            '<div class="sp-empty-card">' +
                '<div style="font-size:44px; margin-bottom:8px;">' + (mnFilterStatus === 'active' ? '🌟' : '📓') + '</div>' +
                '<h4 style="font-size:16px; font-weight:900; margin-bottom:6px; color:var(--text-dark);">' +
                    (mnFilterStatus === 'active' ? 'رائع! لا توجد أخطاء قيد المراجعة هنا' : 'لا توجد عناصر في هذا التصنيف حالياً') +
                '</h4>' +
                '<p style="font-size:13px; color:var(--text-muted); line-height:1.65;">أي سؤال تخطئ فيه في الاختبارات أو تحدي 1 ضد 1 سيظهر هنا تلقائياً لمراجعته وإتقانه، أو يمكنك إضافة ملاحظاتك يدوياً.</p>' +
            '</div>';
        return;
    }

    const sourceLabelMap = {
        quiz: '🧠 اختبار تفاعلي',
        battle: '⚔️ تحدي 1 ضد 1',
        anatomy: '🔬 المشرحة التفاعلية',
        manual: '✍️ إضافة يدوية'
    };

    listEl.innerHTML = filtered.map(m => {
        const safeId = escapeHtml(m.id);
        const srcBadge = sourceLabelMap[m.source] || '📘 مراجعة';
        const repeatBadge = Number(m.wrongCount || 1) > 1
            ? '<span class="bk-badge-rejected">🔁 تكرر ' + Number(m.wrongCount) + ' مرات</span>'
            : '';
        const statusBadge = m.mastered
            ? '<span class="bk-badge-approved">✅ تم الإتقان</span>'
            : '<span class="bk-badge-paid">⏳ قيد المراجعة</span>';

        return '<div class="mn-card' + (m.mastered ? ' is-mastered' : '') + '">' +
            '<div class="mn-card-head">' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(m.subject || 'عام') + '</span>' +
                    '<span class="bk-seats-pill">' + srcBadge + '</span>' +
                    repeatBadge +
                '</div>' +
                statusBadge +
            '</div>' +
            '<div class="mn-card-q">' + escapeHtml(m.q) + '</div>' +
            '<div class="mn-compare-grid">' +
                (m.userAnswer ? '<div class="mn-ans-pill is-wrong"><strong>❌ إجابتك السابقة:</strong> ' + escapeHtml(m.userAnswer) + '</div>' : '') +
                (m.correctAnswer ? '<div class="mn-ans-pill is-right"><strong>✅ الإجابة الصحيحة:</strong> ' + escapeHtml(m.correctAnswer) + '</div>' : '') +
            '</div>' +
            (m.explanation ? '<div class="mn-exp-note">💡 ' + escapeHtml(m.explanation) + '</div>' : '') +
            '<div class="mn-card-actions">' +
                '<button type="button" class="mn-act-btn is-ai" onclick="explainMistakeWithAi(\'' + safeId + '\', \'chat\')">🤖 اشرح لي خطئي</button>' +
                '<button type="button" class="mn-act-btn is-wb" onclick="explainMistakeWithAi(\'' + safeId + '\', \'board\')">🧑‍🏫 على السبورة</button>' +
                '<button type="button" class="mn-act-btn is-ok" onclick="toggleMistakeMastered(\'' + safeId + '\')">' + (m.mastered ? '↩️ إعادة للمراجعة' : '✅ أتقنتها') + '</button>' +
                '<button type="button" class="mn-act-btn is-del" onclick="deleteMistakeItem(\'' + safeId + '\')" title="حذف">🗑️</button>' +
            '</div>' +
        '</div>';
    }).join('');
};

window.toggleManualMistakeForm = function() {
    const box = document.getElementById('mnManualFormBox');
    if (!box) return;
    box.style.display = (box.style.display === 'none' || !box.style.display) ? 'block' : 'none';
};

window.addManualMistakeItem = function() {
    const subj = (document.getElementById('mnManualSubject')?.value || 'مراجعة عامة').trim();
    const qText = (document.getElementById('mnManualQuestion')?.value || '').trim();
    const correctAns = (document.getElementById('mnManualCorrect')?.value || '').trim();
    const wrongAns = (document.getElementById('mnManualWrong')?.value || '').trim();

    if (!qText || !correctAns) {
        return window.showToast('اكتب السؤال (أو القاعدة) والإجابة الصحيحة أولاً.', 'warning');
    }

    recordStudentMistake({
        q: qText,
        subject: subj || 'مراجعة عامة',
        userAnswer: wrongAns || 'ملاحظة مهمة للمراجعة',
        correctAnswer: correctAns,
        source: 'manual',
        sourceTitle: 'إضافة يدوية'
    });

    document.getElementById('mnManualQuestion').value = '';
    document.getElementById('mnManualCorrect').value = '';
    document.getElementById('mnManualWrong').value = '';
    const box = document.getElementById('mnManualFormBox');
    if (box) box.style.display = 'none';
    mnFilterStatus = 'active';
    renderMistakeNotebook();
    window.showToast('✅ تم حفظ السؤال في دفتر أخطائك الذكي!', 'success');
};

window.toggleMistakeMastered = function(id) {
    const list = loadMistakesLocal();
    const item = list.find(m => m.id === id);
    if (!item) return;
    item.mastered = !item.mastered;
    item.updatedAt = Date.now();
    saveMistakesLocal(list, true);
    renderMistakeNotebook();
    window.showToast(item.mastered ? '✅ أحسنت! تم نقل السؤال لقائمة المتقنة.' : '↩️ تم إرجاع السؤال لقائمة المراجعة.', 'success');
};

window.deleteMistakeItem = function(id) {
    const list = loadMistakesLocal().filter(m => m.id !== id);
    saveMistakesLocal(list, true);
    renderMistakeNotebook();
    window.showToast('تم حذف العنصر من الدفتر 🗑️', 'warning');
};

window.explainMistakeWithAi = function(id, mode) {
    const item = loadMistakesLocal().find(m => m.id === id);
    if (!item) return;
    const prompt =
        'أخطأت في هذا السؤال في مادة ' + (item.subject || '') + ' وأريد فهم السبب بدقة:\n' +
        'السؤال: ' + item.q + '\n' +
        (item.userAnswer ? ('إجابتي الخاطئة كانت: ' + item.userAnswer + '\n') : '') +
        (item.correctAnswer ? ('والإجابة الصحيحة هي: ' + item.correctAnswer + '\n') : '') +
        'اشرح لي ببساطة لماذا الإجابة الصحيحة هي الصواب وكيف أتجنب هذا الخطأ في الامتحان.';

    if (typeof window.openAiTeacherModal === 'function') {
        window.openAiTeacherModal(mode || 'chat');
        setTimeout(() => {
            if (typeof window.sendAiQuickPrompt === 'function') {
                window.sendAiQuickPrompt(prompt);
            } else {
                const inp = document.getElementById('aiUserInput');
                if (inp) {
                    inp.value = prompt;
                    if (typeof window.sendAiMessage === 'function') window.sendAiMessage();
                }
            }
        }, 320);
    }
};

// =========================================================================
// Adaptive Practice Drill Mode (تدريب على أخطائي فقط)
// =========================================================================
window.startMistakeDrill = function() {
    const all = loadMistakesLocal();
    const candidates = all.filter(m =>
        !m.mastered &&
        (mnFilterSubject === 'ALL' || (m.subject || 'مادة عامة') === mnFilterSubject) &&
        Array.isArray(m.options) && m.options.length >= 2 && typeof m.correctIndex === 'number' && m.correctIndex >= 0
    );

    if (!candidates.length) {
        return window.showToast('لا توجد أسئلة اختيار من متعدد قيد المراجعة للتدريب عليها حالياً.', 'warning');
    }

    // Prioritize most repeated mistakes, then shuffle top 10
    candidates.sort((a, b) => (b.wrongCount || 1) - (a.wrongCount || 1));
    mnDrillQueue = candidates.slice(0, 10);
    for (let i = mnDrillQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = mnDrillQueue[i]; mnDrillQueue[i] = mnDrillQueue[j]; mnDrillQueue[j] = tmp;
    }

    mnDrillIdx = 0;
    mnDrillMasteredNow = 0;
    mnDrillAnswered = false;

    const listWrap = document.getElementById('mnMainListWrap');
    const drillWrap = document.getElementById('mnDrillStage');
    if (listWrap) listWrap.style.display = 'none';
    if (drillWrap) drillWrap.style.display = 'block';

    renderMistakeDrillStep();
};

window.closeMistakeDrill = function(rerender = true) {
    const listWrap = document.getElementById('mnMainListWrap');
    const drillWrap = document.getElementById('mnDrillStage');
    if (drillWrap) drillWrap.style.display = 'none';
    if (listWrap) listWrap.style.display = 'block';
    if (rerender) renderMistakeNotebook();
};

function renderMistakeDrillStep() {
    const stage = document.getElementById('mnDrillStage');
    if (!stage) return;

    if (mnDrillIdx >= mnDrillQueue.length) {
        finishMistakeDrill();
        return;
    }

    const item = mnDrillQueue[mnDrillIdx];
    mnDrillAnswered = false;
    const letters = ['أ', 'ب', 'ج', 'د'];

    stage.innerHTML =
        '<div class="mn-drill-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">' +
                '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">' +
                    '<span class="bk-badge-open">🎯 تدريب الأخطاء ' + (mnDrillIdx + 1) + ' / ' + mnDrillQueue.length + '</span>' +
                    '<span class="bk-badge-time">📘 ' + escapeHtml(item.subject || '') + '</span>' +
                '</div>' +
                '<button type="button" class="tch-mini-btn" onclick="closeMistakeDrill(true)">إنهاء التدريب ✕</button>' +
            '</div>' +
            '<div class="qb-q-text">' + escapeHtml(item.q) + '</div>' +
            '<div class="qb-opts-list">' +
                item.options.map((opt, idx) =>
                    '<button type="button" class="qb-opt-btn" id="mnDrillOpt_' + idx + '" onclick="answerMistakeDrill(' + idx + ')">' +
                        '<span class="qb-opt-ltr">' + (letters[idx] || (idx + 1)) + '</span>' +
                        '<span>' + escapeHtml(opt) + '</span>' +
                    '</button>'
                ).join('') +
            '</div>' +
            '<div id="mnDrillFb" class="mn-drill-fb" style="display:none;"></div>' +
            '<div id="mnDrillFooter" style="display:none; gap:8px; margin-top:12px; flex-wrap:wrap;">' +
                '<button type="button" class="btn btn-primary" style="flex:2; padding:11px;" onclick="nextMistakeDrillStep()">' +
                    (mnDrillIdx < mnDrillQueue.length - 1 ? 'السؤال التالي ⬅️' : 'عرض النتيجة النهائية 🏆') +
                '</button>' +
                '<button type="button" class="btn btn-outline" style="flex:1; padding:11px;" onclick="explainMistakeWithAi(\'' + escapeHtml(item.id) + '\', \'chat\')">🤖 شرح ذكي</button>' +
            '</div>' +
        '</div>';
}

window.answerMistakeDrill = function(chosenIdx) {
    if (mnDrillAnswered) return;
    mnDrillAnswered = true;

    const item = mnDrillQueue[mnDrillIdx];
    const correctIdx = Number(item.correctIndex);
    const isRight = (chosenIdx === correctIdx);

    document.querySelectorAll('#mnDrillStage .qb-opt-btn').forEach(b => b.disabled = true);
    const cBtn = document.getElementById('mnDrillOpt_' + correctIdx);
    if (cBtn) cBtn.classList.add('is-correct');
    if (!isRight) {
        const wBtn = document.getElementById('mnDrillOpt_' + chosenIdx);
        if (wBtn) wBtn.classList.add('is-wrong');
    }

    const fb = document.getElementById('mnDrillFb');
    const footer = document.getElementById('mnDrillFooter');
    if (isRight) {
        mnDrillMasteredNow++;
        // Automatically mark mastered in storage
        const list = loadMistakesLocal();
        const found = list.find(m => m.id === item.id);
        if (found) {
            found.mastered = true;
            found.updatedAt = Date.now();
            saveMistakesLocal(list, true);
        }
        if (fb) {
            fb.className = 'mn-drill-fb is-right';
            fb.innerHTML = '<b>🎉 ممتاز! أتقنت هذا السؤال وتغلّبت على خطئك السابق!</b>' + (item.explanation ? ('<div style="margin-top:4px;">' + escapeHtml(item.explanation) + '</div>') : '');
            fb.style.display = 'block';
        }
    } else {
        if (fb) {
            fb.className = 'mn-drill-fb is-wrong';
            fb.innerHTML = '<b>💪 لا بأس! الإجابة الصحيحة هي:</b> ' + escapeHtml(item.correctAnswer || (item.options[correctIdx] || '')) +
                (item.explanation ? ('<div style="margin-top:4px;">' + escapeHtml(item.explanation) + '</div>') : '') +
                '<div style="margin-top:4px; font-size:11.5px;">سيبقى هذا السؤال في دفتر المراجعة حتى تتقنه تماماً.</div>';
            fb.style.display = 'block';
        }
    }
    if (footer) footer.style.display = 'flex';
};

window.nextMistakeDrillStep = function() {
    mnDrillIdx++;
    renderMistakeDrillStep();
};

async function finishMistakeDrill() {
    const stage = document.getElementById('mnDrillStage');
    if (!stage) return;

    const total = mnDrillQueue.length;
    let gemsAwarded = 0;
    let rewardMsg = '';

    if (mnDrillMasteredNow > 0) {
        if (getMnRewardCountToday() < MN_MAX_REWARDED_DRILLS_DAY) {
            gemsAwarded = Math.min(MN_MAX_GEMS_PER_DRILL, mnDrillMasteredNow * MN_GEMS_PER_MASTERED);
            bumpMnRewardCountToday();
            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                    points: increment(gemsAwarded)
                }).catch(() => {});
            }
            rewardMsg = '💎 تمت إضافة +' + gemsAwarded + ' جوهرة مكافأة إتقان أخطائك!';
        } else {
            rewardMsg = 'أكملت الحد اليومي لمكافآت التدريب (3 جلسات مأجورة/يوم) — ممتاز على المثابرة!';
        }
        if (typeof window.launchConfetti === 'function') window.launchConfetti();
        playGentleChime();
    }

    stage.innerHTML =
        '<div class="qb-result-card">' +
            '<div style="font-size:54px;">' + (mnDrillMasteredNow === total ? '🏆' : (mnDrillMasteredNow > 0 ? '🔥' : '💪')) + '</div>' +
            '<h3 style="font-size:20px; font-weight:900; color:var(--primary); margin:4px 0;">انتهت جلسة التدريب على الأخطاء!</h3>' +
            '<div style="font-size:15px; font-weight:800; color:var(--text-dark);">أتقنت <b>' + mnDrillMasteredNow + '</b> من أصل <b>' + total + '</b> أسئلة</div>' +
            (rewardMsg ? '<div style="font-size:13px; font-weight:800; color:var(--secondary-dark); margin-top:6px;">' + rewardMsg + '</div>' : '') +
            '<button type="button" class="btn btn-primary" style="width:100%; max-width:320px; margin-top:12px; padding:12px;" onclick="closeMistakeDrill(true)">العودة لدفتر الأخطاء 📓</button>' +
        '</div>';
}

window.recordStudentMistake = recordStudentMistake;
window.syncMistakesFromCloud = syncMistakesFromCloud;
window.refreshMistakeNotebookBadges = refreshMistakeNotebookBadges;
export { recordStudentMistake, syncMistakesFromCloud, refreshMistakeNotebookBadges };
