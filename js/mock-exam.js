// Nibras Al-Maarefah — Official Mock Exam Simulator & Offline Study Packs (V37)
import {
    db,
    appData,
    currentLoggedInUser,
    reverseGradeNames,
    escapeHtml,
    normalizeQuizQuestions,
    playGentleChime,
    doc,
    updateDoc,
    increment
} from './core.js';

const MOCK_REWARD_GEMS = 30;
const MOCK_MAX_REWARDED_DAY = 2;

const OFFLINE_FALLBACK_BANK = [
    { subject: 'الفيزياء', q: 'تُقاس الطاقة الكهربائية في النظام الدولي بوحدة:', options: ['الجول (J)', 'الأمبير (A)', 'الأوم (Ω)', 'الفولت (V)'], correctIndex: 0 },
    { subject: 'الفيزياء', q: 'حسب قانون أوم، إذا زادت المقاومة للضعف عند ثبوت الجهد فإن شدة التيار:', options: ['تتضاعف', 'تقل إلى النصف', 'تبقى ثابتة', 'تنعدم'], correctIndex: 1 },
    { subject: 'الفيزياء', q: 'معدل تغيّر السرعة بالنسبة للزمن يُعرَّف بـ:', options: ['الإزاحة', 'العجلة (التسارع)', 'الكتلة', 'القدرة'], correctIndex: 1 },
    { subject: 'الكيمياء', q: 'العدد الذري للعنصر يساوي عدد:', options: ['النيوترونات', 'البروتونات في النواة', 'الكتل الذرية', 'الروابط التساهمية'], correctIndex: 1 },
    { subject: 'الكيمياء', q: 'المحلول الذي قيمته الهيدروجينية pH = 3 يُصنَّف بأنه:', options: ['حمضي', 'متعادل', 'قاعدي ضعيف', 'قاعدي قوي'], correctIndex: 0 },
    { subject: 'الرياضيات', q: 'إذا كان 2x + 6 = 18 فإن قيمة x تساوي:', options: ['4', '5', '6', '7'], correctIndex: 2 },
    { subject: 'الرياضيات', q: 'مشتقة الدالة f(x) = x³ بالنسبة لـ x هي:', options: ['3x', '3x²', 'x²', '2x³'], correctIndex: 1 },
    { subject: 'الرياضيات', q: 'مجموع زوايا المثلث الداخلية يساوي:', options: ['90°', '180°', '270°', '360°'], correctIndex: 1 },
    { subject: 'الأحياء', q: 'تُعرف الميتوكندريا في الخلية بأنها مركز:', options: ['تخزين الماء', 'إنتاج الطاقة (ATP)', 'البناء الضوئي', 'الانقسام النووي'], correctIndex: 1 },
    { subject: 'الأحياء', q: 'الوعاء الدموي الذي ينقل الدم من القلب إلى أنحاء الجسم هو:', options: ['الوريد', 'الشريان', 'الشعيرات اللمفية', 'الصمام'], correctIndex: 1 },
    { subject: 'اللغة العربية', q: 'علامة رفع جمع المذكر السالم هي:', options: ['الضمة', 'الألف', 'الواو', 'الياء'], correctIndex: 2 },
    { subject: 'اللغة العربية', q: 'الفعل المضارع المنصوب بعد "أنْ" أو "لنْ" علامة نصبه الأصلية:', options: ['الفتحة', 'الضمة', 'السكون', 'الكسرة'], correctIndex: 0 },
    { subject: 'اللغة الإنجليزية', q: 'Choose the correct form: "She ____ to school every morning."', options: ['go', 'goes', 'going', 'gone'], correctIndex: 1 },
    { subject: 'اللغة الإنجليزية', q: 'The past tense of the irregular verb "write" is:', options: ['writed', 'written', 'wrote', 'writing'], correctIndex: 2 },
    { subject: 'معلومات عامة', q: 'أطول نهر في قارة أفريقيا هو:', options: ['نهر الكونغو', 'نهر النيل', 'نهر النيجر', 'نهر الزمبيزي'], correctIndex: 1 }
];

let meQuestions = [];
let meAnswers = {}; // { idx: chosenOptionIdx }
let meFlagged = {}; // { idx: true }
let meCurrentIdx = 0;
let meTimerId = null;
let meSecLeft = 0;
let meActive = false;
let meSubmitted = false;
let meExamTitle = '';

// Offline Flashcards Viewer state
let meOfflineCards = [];
let meOfflineCardIdx = 0;
let meOfflineCardFlipped = false;

function getMeTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getOfflinePackStorageKey() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return 'nibras_offline_study_pack_v1_' + uid;
}

function getOfflinePendingGemsKey() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return 'nibras_offline_pending_gems_' + uid;
}

function getMockRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return Number(localStorage.getItem('nibras_mock_rewards_' + uid + '_' + getMeTodayKey()) || 0);
}

function bumpMockRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    localStorage.setItem('nibras_mock_rewards_' + uid + '_' + getMeTodayKey(), String(getMockRewardCountToday() + 1));
}

function loadOfflinePack() {
    try {
        const raw = localStorage.getItem(getOfflinePackStorageKey());
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function queueOfflineGems(amount) {
    if (!amount || amount <= 0) return;
    const key = getOfflinePendingGemsKey();
    const prev = Number(localStorage.getItem(key) || 0);
    localStorage.setItem(key, String(prev + amount));
}

async function syncOfflineEarnedGems() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const key = getOfflinePendingGemsKey();
    const pending = Number(localStorage.getItem(key) || 0);
    if (pending <= 0) return;
    try {
        await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
            points: increment(pending)
        });
        localStorage.removeItem(key);
        if (typeof window.showToast === 'function') {
            window.showToast('☁️ تمت مزامنة +' + pending + ' 💎 كسبتها أثناء المذاكرة أوفلاين!', 'success');
        }
    } catch (e) {}
}

window.addEventListener('online', () => {
    setTimeout(() => syncOfflineEarnedGems(), 1200);
});

// =========================================================================
// Save Grade Quizzes + Flashcards Locally (Offline Study Pack)
// =========================================================================
window.saveGradeOfflinePack = function() {
    if (!currentLoggedInUser) return;
    const gradeCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const gradeQuizzes = (appData.quizzes || []).filter(q => !gradeCode || !q.grade || q.grade === gradeCode);
    const gradeFlashcards = (appData.flashcards || []).filter(f => !gradeCode || !f.grade || f.grade === gradeCode);

    const packedQuestions = [];
    gradeQuizzes.forEach(qz => {
        const norm = normalizeQuizQuestions(qz);
        norm.forEach(item => {
            if (item && item.q && Array.isArray(item.options) && item.options.length >= 2) {
                packedQuestions.push({
                    subject: qz.subject || 'مقرر دراسي',
                    q: item.q,
                    options: item.options.slice(0, 4),
                    correctIndex: Number(item.correctIndex) || 0
                });
            }
        });
    });

    const packedCards = [];
    gradeFlashcards.forEach(deck => {
        const cards = Array.isArray(deck.cards) ? deck.cards : [];
        cards.forEach(c => {
            if (c && c.front && c.back) {
                packedCards.push({
                    subject: deck.subject || deck.title || 'مراجعة',
                    front: c.front,
                    back: c.back
                });
            }
        });
    });

    const payload = {
        grade: currentLoggedInUser.grade || '',
        gradeCode: gradeCode,
        savedAt: Date.now(),
        questions: packedQuestions.slice(0, 250),
        cards: packedCards.slice(0, 250)
    };

    try {
        localStorage.setItem(getOfflinePackStorageKey(), JSON.stringify(payload));
        window.showToast('📴 تم حفظ حزمة صفك أوفلاين (' + payload.questions.length + ' سؤال و ' + payload.cards.length + ' بطاقة)!', 'success');
        renderMockExamLobby();
    } catch (e) {
        window.showToast('تعذر الحفظ المحلي — تأكد من توفر مساحة في المتصفح.', 'error');
    }
};

function getAllAvailableMockQuestions(subjectFilter) {
    const gradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
    const mapByKey = {};

    // 1. Live Firestore quizzes for student grade
    (appData.quizzes || []).forEach(qz => {
        if (gradeCode && qz.grade && qz.grade !== gradeCode) return;
        const norm = normalizeQuizQuestions(qz);
        norm.forEach(item => {
            if (item && item.q && Array.isArray(item.options) && item.options.length >= 2) {
                const subj = qz.subject || 'مادة عامة';
                const k = (subj + '|' + item.q).toLowerCase();
                mapByKey[k] = {
                    subject: subj,
                    q: item.q,
                    options: item.options.slice(0, 4),
                    correctIndex: Number(item.correctIndex) || 0
                };
            }
        });
    });

    // 2. Offline saved pack (works with zero internet!)
    const pack = loadOfflinePack();
    if (pack && Array.isArray(pack.questions)) {
        pack.questions.forEach(item => {
            if (!item || !item.q) return;
            const k = ((item.subject || 'عام') + '|' + item.q).toLowerCase();
            if (!mapByKey[k]) mapByKey[k] = item;
        });
    }

    let pool = Object.values(mapByKey);
    if (subjectFilter && subjectFilter !== 'ALL') {
        pool = pool.filter(it => it.subject === subjectFilter);
    }

    // Shuffle
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }

    // Top up from built-in offline curriculum bank if needed
    if (pool.length < 10) {
        const fb = OFFLINE_FALLBACK_BANK.slice();
        for (let i = fb.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = fb[i]; fb[i] = fb[j]; fb[j] = tmp;
        }
        fb.forEach(it => {
            if (subjectFilter && subjectFilter !== 'ALL' && it.subject !== subjectFilter) return;
            pool.push(it);
        });
        if (pool.length < 10) {
            OFFLINE_FALLBACK_BANK.forEach(it => {
                if (pool.length < 15) pool.push(it);
            });
        }
    }
    return pool;
}

window.openMockExamScreen = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('mock-exam-view');
    }
    renderMockExamLobby();
};

function clearMockTimer() {
    if (meTimerId) { clearInterval(meTimerId); meTimerId = null; }
}

window.renderMockExamLobby = function() {
    clearMockTimer();
    meActive = false;

    const lobby = document.getElementById('meLobbyPane');
    const examPane = document.getElementById('meExamPane');
    const resPane = document.getElementById('meResultPane');
    const offCardsPane = document.getElementById('meOfflineCardsPane');
    if (lobby) lobby.style.display = 'block';
    if (examPane) examPane.style.display = 'none';
    if (resPane) resPane.style.display = 'none';
    if (offCardsPane) offCardsPane.style.display = 'none';

    // Populate subjects dropdown
    const sel = document.getElementById('meSubjectSelect');
    if (sel) {
        const allPool = getAllAvailableMockQuestions('ALL');
        const subjs = Array.from(new Set(allPool.map(it => it.subject).filter(Boolean)));
        sel.innerHTML = '<option value="ALL">🌐 امتحان شامل لكل مواد الصف</option>' +
            subjs.map(s => '<option value="' + escapeHtml(s) + '">📘 ' + escapeHtml(s) + '</option>').join('');
    }

    // Update Offline Pack status card
    const pack = loadOfflinePack();
    const pendingGems = Number(localStorage.getItem(getOfflinePendingGemsKey()) || 0);
    const statusEl = document.getElementById('meOfflineStatusBox');
    if (statusEl) {
        if (pack) {
            const dt = new Date(pack.savedAt).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
            statusEl.innerHTML =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                    '<div>' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--success);">✅ حزمة صفك محفوظة للعمل بدون إنترنت (Offline)</div>' +
                        '<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-top:2px;">🧠 ' + (pack.questions ? pack.questions.length : 0) + ' سؤال • 🗂️ ' + (pack.cards ? pack.cards.length : 0) + ' بطاقة مراجعة • آخر تحديث: ' + escapeHtml(dt) + '</div>' +
                        (pendingGems > 0 ? ('<div style="font-size:12px; font-weight:800; color:var(--secondary-dark); margin-top:3px;">⏳ بانتظار مزامنة +' + pendingGems + ' 💎 فور توفر الإنترنت</div>') : '') +
                    '</div>' +
                    '<div style="display:flex; gap:6px; flex-wrap:wrap;">' +
                        ((pack.cards && pack.cards.length) ? '<button type="button" class="tch-mini-btn primary" onclick="openOfflineFlashcardsMode()">🗂️ راجع البطاقات أوفلاين</button>' : '') +
                        '<button type="button" class="tch-mini-btn" onclick="saveGradeOfflinePack()">🔄 تحديث الحزمة</button>' +
                    '</div>' +
                '</div>';
        } else {
            statusEl.innerHTML =
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">' +
                    '<div>' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--text-dark);">📴 المذاكرة أثناء انقطاع الشبكة (Offline Study Pack)</div>' +
                        '<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-top:2px;">احفظ اختبارات وبطاقات صفك محلياً على جهازك الآن لتتدرب في أي وقت بدون إنترنت.</div>' +
                    '</div>' +
                    '<button type="button" class="tch-mini-btn success" style="padding:9px 14px;" onclick="saveGradeOfflinePack()">📥 حفظ مواد صفي أوفلاين</button>' +
                '</div>';
        }
    }
};

window.startOfficialMockExam = function() {
    const subj = document.getElementById('meSubjectSelect')?.value || 'ALL';
    const count = Math.max(5, Math.min(30, Number(document.getElementById('meCountSelect')?.value || 10)));
    const mins = Math.max(5, Math.min(90, Number(document.getElementById('meTimeSelect')?.value || 15)));

    const pool = getAllAvailableMockQuestions(subj);
    meQuestions = pool.slice(0, Math.min(count, pool.length));
    if (!meQuestions.length) {
        return window.showToast('لا توجد أسئلة كافية لبدء الامتحان حالياً.', 'warning');
    }

    meAnswers = {};
    meFlagged = {};
    meCurrentIdx = 0;
    meSecLeft = mins * 60;
    meActive = true;
    meSubmitted = false;
    meExamTitle = subj === 'ALL' ? ('امتحان تجريبي شامل — ' + (currentLoggedInUser?.grade || '')) : ('امتحان تجريبي — ' + subj);

    document.getElementById('meLobbyPane').style.display = 'none';
    document.getElementById('meResultPane').style.display = 'none';
    document.getElementById('meOfflineCardsPane').style.display = 'none';
    document.getElementById('meExamPane').style.display = 'block';

    const titleEl = document.getElementById('meActiveTitle');
    if (titleEl) titleEl.innerText = meExamTitle;

    renderMockQuestionView();
    startMockCountdown();
};

function startMockCountdown() {
    clearMockTimer();
    const updateClock = () => {
        const m = String(Math.floor(meSecLeft / 60)).padStart(2, '0');
        const s = String(meSecLeft % 60).padStart(2, '0');
        const el = document.getElementById('meTimerDisplay');
        if (el) {
            el.innerText = '⏱️ ' + m + ':' + s;
            el.classList.toggle('is-danger', meSecLeft <= 60);
        }
    };
    updateClock();
    meTimerId = setInterval(() => {
        meSecLeft--;
        updateClock();
        if (meSecLeft <= 0) {
            clearMockTimer();
            window.submitOfficialMockExam(true);
        }
    }, 1000);
}

function renderMockQuestionMap() {
    const mapEl = document.getElementById('meQuestionMap');
    if (!mapEl) return;
    mapEl.innerHTML = meQuestions.map((_, i) => {
        let cls = 'me-map-dot';
        if (i === meCurrentIdx) cls += ' is-current';
        if (meAnswers[i] !== undefined) cls += ' is-answered';
        if (meFlagged[i]) cls += ' is-flagged';
        return '<button type="button" class="' + cls + '" onclick="jumpToMockQuestion(' + i + ')">' + (i + 1) + (meFlagged[i] ? '🚩' : '') + '</button>';
    }).join('');
}

function renderMockQuestionView() {
    if (!meQuestions.length) return;
    const q = meQuestions[meCurrentIdx];
    const letters = ['أ', 'ب', 'ج', 'د'];
    const chosen = meAnswers[meCurrentIdx];

    const cntEl = document.getElementById('meQProgressLbl');
    if (cntEl) cntEl.innerText = 'السؤال ' + (meCurrentIdx + 1) + ' من ' + meQuestions.length + ' • 📘 ' + (q.subject || '');

    const flagBtn = document.getElementById('meFlagBtn');
    if (flagBtn) {
        flagBtn.classList.toggle('is-flagged-btn', Boolean(meFlagged[meCurrentIdx]));
        flagBtn.innerText = meFlagged[meCurrentIdx] ? '🚩 مُعلَّم للمراجعة' : '🏳️ علّم للمراجعة لاحقاً';
    }

    const qTextEl = document.getElementById('meQText');
    if (qTextEl) qTextEl.innerText = q.q;

    const optsEl = document.getElementById('meQOpts');
    if (optsEl) {
        optsEl.innerHTML = (q.options || []).map((opt, oIdx) => {
            const selectedCls = chosen === oIdx ? ' is-selected-sg' : '';
            return '<button type="button" class="qb-opt-btn' + selectedCls + '" onclick="selectMockExamOption(' + oIdx + ')">' +
                '<span class="qb-opt-ltr">' + (letters[oIdx] || (oIdx + 1)) + '</span>' +
                '<span>' + escapeHtml(opt) + '</span>' +
            '</button>';
        }).join('');
    }

    const prevBtn = document.getElementById('mePrevBtn');
    const nextBtn = document.getElementById('meNextBtn');
    if (prevBtn) prevBtn.disabled = meCurrentIdx === 0;
    if (nextBtn) nextBtn.disabled = meCurrentIdx >= meQuestions.length - 1;

    renderMockQuestionMap();
}

window.selectMockExamOption = function(optIdx) {
    if (meSubmitted) return;
    meAnswers[meCurrentIdx] = optIdx;
    renderMockQuestionView();
};

window.toggleFlagMockQuestion = function() {
    if (meSubmitted) return;
    if (meFlagged[meCurrentIdx]) delete meFlagged[meCurrentIdx];
    else meFlagged[meCurrentIdx] = true;
    renderMockQuestionView();
};

window.jumpToMockQuestion = function(idx) {
    if (idx < 0 || idx >= meQuestions.length) return;
    meCurrentIdx = idx;
    renderMockQuestionView();
};

window.stepMockQuestion = function(delta) {
    const next = meCurrentIdx + delta;
    if (next >= 0 && next < meQuestions.length) {
        meCurrentIdx = next;
        renderMockQuestionView();
    }
};

window.cancelOfficialMockExam = function() {
    if (meActive && !meSubmitted && !confirm('هل تريد إنهاء المحاكي والعودة بدون تسليم؟')) return;
    clearMockTimer();
    renderMockExamLobby();
};

window.submitOfficialMockExam = async function(isAuto = false) {
    if (meSubmitted) return;
    const answeredCount = Object.keys(meAnswers).length;
    const unanswered = meQuestions.length - answeredCount;
    if (!isAuto && unanswered > 0) {
        if (!confirm('تبقى (' + unanswered + ') أسئلة بدون إجابة. هل تريد تسليم الورقة النهائية الآن؟')) return;
    }

    meSubmitted = true;
    meActive = false;
    clearMockTimer();

    let correctTotal = 0;
    const bySubject = {};
    meQuestions.forEach((q, idx) => {
        const s = q.subject || 'عام';
        if (!bySubject[s]) bySubject[s] = { right: 0, total: 0 };
        bySubject[s].total++;
        const chosen = meAnswers[idx];
        if (chosen === q.correctIndex) {
            correctTotal++;
            bySubject[s].right++;
        } else if (typeof window.recordStudentMistake === 'function') {
            window.recordStudentMistake({
                q: q.q,
                subject: s,
                options: q.options || [],
                correctIndex: q.correctIndex,
                userAnswer: (chosen !== undefined && q.options[chosen]) ? q.options[chosen] : 'لم تتم الإجابة',
                correctAnswer: q.options[q.correctIndex] || '',
                source: 'quiz',
                sourceTitle: meExamTitle
            });
        }
    });

    const pct = Math.round((correctTotal / meQuestions.length) * 100);
    const wrongCount = meQuestions.length - correctTotal;

    // Record for Certificate Generator
    const mockId = 'mock_' + Date.now();
    if (typeof window.recordLatestQuizCertificateData === 'function') {
        window.recordLatestQuizCertificateData({
            quizId: mockId,
            title: meExamTitle,
            subject: Object.keys(bySubject).join('، '),
            correct: correctTotal,
            total: meQuestions.length,
            percent: pct,
            earnedGems: pct >= 50 ? MOCK_REWARD_GEMS : 0,
            date: new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })
        });
    }

    // Reward gems (online directly, or queued for offline sync!)
    let rewardMsg = '';
    if (pct >= 50 && currentLoggedInUser && currentLoggedInUser.role === 'student') {
        if (getMockRewardCountToday() < MOCK_MAX_REWARDED_DAY) {
            bumpMockRewardCountToday();
            const isOnline = (typeof navigator === 'undefined' || navigator.onLine !== false);
            if (isOnline) {
                updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                    points: increment(MOCK_REWARD_GEMS)
                }).catch(() => queueOfflineGems(MOCK_REWARD_GEMS));
                rewardMsg = '💎 تمت إضافة +' + MOCK_REWARD_GEMS + ' جوهرة لرصيدك!';
            } else {
                queueOfflineGems(MOCK_REWARD_GEMS);
                rewardMsg = '📴 كسبت +' + MOCK_REWARD_GEMS + ' 💎 — ستتم مزامنتها تلقائياً فور عودة الإنترنت!';
            }
            if (typeof window.launchConfetti === 'function') window.launchConfetti();
            playGentleChime();
        } else {
            rewardMsg = 'أكملت الحد اليومي لمكافآت المحاكي (امتحانان مأجوران/يوم) — ممتاز على التدريب!';
        }
    }

    // Render detailed result + per-subject accuracy breakdown
    document.getElementById('meExamPane').style.display = 'none';
    const resPane = document.getElementById('meResultPane');
    if (resPane) {
        const gradeLabel = pct >= 85 ? '🏆 امتياز! جاهزية عالية للامتحان' : (pct >= 65 ? '💪 جيد جداً! واصل التدريب' : '🛡️ تحتاج مراجعة الأخطاء قبل الامتحان');
        const subjRows = Object.keys(bySubject).map(s => {
            const st = bySubject[s];
            const spct = Math.round((st.right / st.total) * 100);
            const barCol = spct >= 75 ? '#10b981' : (spct >= 50 ? '#f59e0b' : '#ef4444');
            return '<div style="margin-bottom:8px;">' +
                '<div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:800; margin-bottom:3px;"><span>📘 ' + escapeHtml(s) + '</span><span>' + st.right + '/' + st.total + ' (' + spct + '%)</span></div>' +
                '<div class="sp-prog-track" style="margin:0; height:8px; background:var(--border-color);"><div style="height:100%; width:' + spct + '%; background:' + barCol + '; border-radius:999px;"></div></div>' +
            '</div>';
        }).join('');

        resPane.style.display = 'block';
        resPane.innerHTML =
            '<div class="qb-result-card" style="text-align:right; align-items:stretch;">' +
                '<div style="text-align:center;">' +
                    '<div style="font-size:52px;">' + (pct >= 80 ? '🏆' : (pct >= 50 ? '🎯' : '📚')) + '</div>' +
                    '<h3 style="font-size:20px; font-weight:900; color:var(--primary); margin:4px 0;">' + gradeLabel + '</h3>' +
                    '<div style="font-size:26px; font-weight:900; color:var(--text-dark);">' + correctTotal + ' / ' + meQuestions.length + ' (' + pct + '%)</div>' +
                    (rewardMsg ? '<div style="font-size:13px; font-weight:800; color:var(--secondary-dark); margin-top:6px;">' + rewardMsg + '</div>' : '') +
                '</div>' +
                '<div style="margin-top:14px; padding:12px; border-radius:14px; background:var(--bg-color); border:1px solid var(--border-color);">' +
                    '<div style="font-size:13px; font-weight:900; color:var(--text-dark); margin-bottom:8px;">📊 تحليل أدائك حسب المادة:</div>' +
                    subjRows +
                '</div>' +
                '<div class="cert-actions-grid" style="margin-top:12px;">' +
                    (pct >= 50 ? '<button type="button" class="btn btn-secondary" style="padding:11px;" onclick="openCertificateModal(\'quiz\', \'' + mockId + '\')">🏅 إصدار شهادة الامتحان</button>' : '') +
                    (wrongCount > 0 ? '<button type="button" class="btn btn-danger" style="padding:11px;" onclick="openMistakeNotebook()">📓 راجع أخطاءك (' + wrongCount + ')</button>' : '') +
                    '<button type="button" class="btn btn-primary" style="padding:11px; grid-column:1/-1;" onclick="renderMockExamLobby()">🔁 محاكاة امتحان جديد</button>' +
                '</div>' +
            '</div>';
    }
};

// =========================================================================
// Offline 3D Flashcards Study Mode
// =========================================================================
window.openOfflineFlashcardsMode = function() {
    const pack = loadOfflinePack();
    if (!pack || !Array.isArray(pack.cards) || !pack.cards.length) {
        return window.showToast('لا توجد بطاقات مراجعة محفوظة أوفلاين بعد.', 'warning');
    }
    meOfflineCards = pack.cards.slice();
    meOfflineCardIdx = 0;
    meOfflineCardFlipped = false;

    document.getElementById('meLobbyPane').style.display = 'none';
    document.getElementById('meExamPane').style.display = 'none';
    document.getElementById('meResultPane').style.display = 'none';
    document.getElementById('meOfflineCardsPane').style.display = 'block';
    renderOfflineFlashcard();
};

function renderOfflineFlashcard() {
    const pane = document.getElementById('meOfflineCardsPane');
    if (!pane || !meOfflineCards.length) return;
    const card = meOfflineCards[meOfflineCardIdx % meOfflineCards.length];
    pane.innerHTML =
        '<div class="anat-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">' +
                '<span class="bk-badge-approved">📴 بطاقة أوفلاين ' + (meOfflineCardIdx + 1) + ' / ' + meOfflineCards.length + ' • ' + escapeHtml(card.subject || '') + '</span>' +
                '<button type="button" class="tch-mini-btn" onclick="renderMockExamLobby()">→ العودة</button>' +
            '</div>' +
            '<div class="flashcard-stage" style="margin-bottom:14px;">' +
                '<div class="flashcard-3d' + (meOfflineCardFlipped ? ' flipped' : '') + '" style="min-height:220px;" onclick="flipOfflineMockCard()">' +
                    '<div class="flashcard-face flashcard-front" style="padding:20px;">' +
                        '<span class="flashcard-tag" style="background:rgba(6,182,212,0.16); color:#0284c7;">❓ السؤال / المصطلح</span>' +
                        '<div class="flashcard-text" style="font-size:18px;">' + escapeHtml(card.front) + '</div>' +
                    '</div>' +
                    '<div class="flashcard-face flashcard-back" style="padding:20px;">' +
                        '<span class="flashcard-tag" style="background:var(--success-light); color:var(--success);">💡 الإجابة</span>' +
                        '<div class="flashcard-text" style="font-size:18px;">' + escapeHtml(card.back) + '</div>' +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div style="display:flex; gap:8px;">' +
                '<button type="button" class="btn btn-outline btn-sm" style="flex:1;" onclick="stepOfflineMockCard(-1)">➡️ السابقة</button>' +
                '<button type="button" class="btn btn-primary btn-sm" style="flex:1;" onclick="stepOfflineMockCard(1)">التالية ⬅️</button>' +
            '</div>' +
        '</div>';
}

window.flipOfflineMockCard = function() {
    meOfflineCardFlipped = !meOfflineCardFlipped;
    renderOfflineFlashcard();
};

window.stepOfflineMockCard = function(delta) {
    if (!meOfflineCards.length) return;
    const len = meOfflineCards.length;
    meOfflineCardIdx = (meOfflineCardIdx + delta + len) % len;
    meOfflineCardFlipped = false;
    renderOfflineFlashcard();
};

window.syncOfflineEarnedGems = syncOfflineEarnedGems;
export { syncOfflineEarnedGems };
