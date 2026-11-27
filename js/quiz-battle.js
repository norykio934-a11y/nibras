// Nibras Al-Maarefah — Real-Time 1v1 Quiz Battle Arena (V32)
import {
    db,
    appData,
    currentLoggedInUser,
    reverseGradeNames,
    escapeHtml,
    normalizeQuizQuestions,
    playGentleChime,
    collection,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    where,
    increment
} from './core.js';

const BATTLE_QUESTION_COUNT = 5;
const BATTLE_SEC_PER_Q = 20;
const BATTLE_WIN_GEMS = 25;
const BATTLE_DRAW_GEMS = 12;
const BATTLE_LOSS_GEMS = 8;
const BATTLE_MAX_REWARDED_PER_DAY = 5;

const FALLBACK_BATTLE_BANK = [
    { q: 'ما هي وحدة قياس القوة في النظام الدولي للوحدات (SI)؟', options: ['النيوتن (N)', 'الجول (J)', 'الواط (W)', 'الأمبير (A)'], correctIndex: 0 },
    { q: 'ما الرمز الكيميائي لعنصر الصوديوم؟', options: ['So', 'Na', 'K', 'Sd'], correctIndex: 1 },
    { q: 'في المثلث القائم الزاوية، مجموع مربعي ضلعي القائمة يساوي:', options: ['نصف الوتر', 'مربع الوتر', 'محيط المثلث', 'ضعف الوتر'], correctIndex: 1 },
    { q: 'ما هو العضو المسؤول عن ضخ الدم المؤكسج إلى جميع أنحاء الجسم؟', options: ['الرئة اليمنى', 'الكبد', 'القلب', 'الكلية'], correctIndex: 2 },
    { q: 'عاصمة السودان القومية هي:', options: ['بورتسودان', 'الخرطوم', 'مدني', 'الأبيض'], correctIndex: 1 },
    { q: 'ناتج ضرب العدد 12 × 12 يساوي:', options: ['124', '144', '142', '154'], correctIndex: 1 },
    { q: 'الغاز الأكثر وفرة في الغلاف الجوي للأرض هو:', options: ['الأكسجين', 'ثاني أكسيد الكربون', 'النيتروجين', 'الهيدروجين'], correctIndex: 2 },
    { q: 'الجهاز المسؤول عن تنقية الدم وإنتاج البول في جسم الإنسان هو:', options: ['الجهاز الهضمي', 'الجهاز البولي', 'الجهاز التنفسي', 'الجهاز الليمفاوي'], correctIndex: 1 },
    { q: 'أي من الآتي يُعد من حروف النصب للفعل المضارع؟', options: ['لم', 'لن', 'لا الناهية', 'من'], correctIndex: 1 },
    { q: 'القانون الثاني لنيوتن في الحركة يُعبّر عنه بالعلاقة:', options: ['F = m × a', 'V = I × R', 'E = m × c²', 'P = F / A'], correctIndex: 0 }
];

let qbActiveCode = null;
let qbRole = null; // 'host' | 'guest' | 'bot'
let qbRoomData = null;
let qbUnsubRoom = null;
let qbUnsubOpenRooms = null;
let qbOpenRooms = [];
let qbCurrentIdx = 0;
let qbMyScore = 0;
let qbMyCorrect = 0;
let qbQuestionAnswered = false;
let qbTimerInterval = null;
let qbTimeLeft = BATTLE_SEC_PER_Q;
let qbRewardClaimedForCode = '';
let qbBotTimer = null;

function getBattleTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getBattleRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'g') : 'g';
    const key = 'nibras_qb_rewards_' + uid + '_' + getBattleTodayKey();
    return Number(localStorage.getItem(key) || 0);
}

function bumpBattleRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'g') : 'g';
    const key = 'nibras_qb_rewards_' + uid + '_' + getBattleTodayKey();
    localStorage.setItem(key, String(getBattleRewardCountToday() + 1));
}

function generateBattleCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'NB';
    for (let i = 0; i < 4; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
}

function pickBattleQuestions(gradeCode, subjectFilter) {
    const pool = [];
    (appData.quizzes || []).forEach(qz => {
        if (gradeCode && qz.grade && qz.grade !== gradeCode) return;
        if (subjectFilter && subjectFilter !== 'ALL' && qz.subject !== subjectFilter) return;
        const norm = normalizeQuizQuestions(qz);
        norm.forEach(item => {
            if (item && item.q && Array.isArray(item.options) && item.options.length >= 2) {
                pool.push({
                    q: item.q,
                    options: item.options.slice(0, 4),
                    correctIndex: Number(item.correctIndex) || 0,
                    subject: qz.subject || 'تحدي'
                });
            }
        });
    });

    // Shuffle pool
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }

    const chosen = pool.slice(0, BATTLE_QUESTION_COUNT);
    if (chosen.length < BATTLE_QUESTION_COUNT) {
        const fb = FALLBACK_BATTLE_BANK.slice();
        for (let i = fb.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = fb[i]; fb[i] = fb[j]; fb[j] = tmp;
        }
        while (chosen.length < BATTLE_QUESTION_COUNT && fb.length > 0) {
            chosen.push(fb.pop());
        }
    }
    return chosen;
}

function clearBattleTimers() {
    if (qbTimerInterval) { clearInterval(qbTimerInterval); qbTimerInterval = null; }
    if (qbBotTimer) { clearInterval(qbBotTimer); qbBotTimer = null; }
}

function detachBattleListeners() {
    clearBattleTimers();
    if (qbUnsubRoom) { qbUnsubRoom(); qbUnsubRoom = null; }
}

function attachOpenBattleRoomsListener() {
    if (qbUnsubOpenRooms) { qbUnsubOpenRooms(); qbUnsubOpenRooms = null; }
    const gradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
    try {
        const qRef = query(collection(db, "quiz_battles"), where("status", "==", "waiting"));
        qbUnsubOpenRooms = onSnapshot(qRef, (snap) => {
            const cutoff = Date.now() - 1000 * 60 * 30; // last 30 min
            qbOpenRooms = snap.docs
                .map(d => ({ code: d.id, ...d.data() }))
                .filter(r => (r.createdAt || 0) >= cutoff && (!gradeCode || !r.grade || r.grade === gradeCode))
                .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            renderOpenBattleRoomsList();
        }, (err) => console.warn("quiz_battles lobby listener:", err));
    } catch (e) {}
}

function renderOpenBattleRoomsList() {
    const el = document.getElementById('qbOpenRoomsList');
    if (!el) return;
    const myId = currentLoggedInUser ? String(currentLoggedInUser.id || '') : '';
    const available = qbOpenRooms.filter(r => r.hostId !== myId);
    if (!available.length) {
        el.innerHTML = '<div style="text-align:center; padding:18px 10px; font-size:12.5px; font-weight:700; color:var(--text-muted);">لا توجد تحديات مفتوحة في صفك حالياً — أنشئ غرفة وتحدَّ صديقك أو جرّب التحدي الفوري ضد البوت! ⚡</div>';
        return;
    }
    el.innerHTML = available.map(r =>
        '<div class="qb-room-row">' +
            '<div style="min-width:0; flex:1;">' +
                '<div style="font-size:14px; font-weight:900; color:var(--text-dark);">⚔️ ' + escapeHtml(r.hostName || 'طالب') + ' ينتظر منافساً</div>' +
                '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">📘 ' + escapeHtml(r.subjectLabel || 'تحدي شامل') + ' • الكود: <b style="direction:ltr; font-family:monospace;">' + escapeHtml(r.code) + '</b></div>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm" style="width:auto; padding:8px 14px;" onclick="joinQuizBattleByCode(\'' + escapeHtml(r.code) + '\')">اقبل التحدي 🔥</button>' +
        '</div>'
    ).join('');
}

window.openQuizBattleScreen = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('quiz-battle-view');
    }
    renderQuizBattleLobby();
};

window.renderQuizBattleLobby = function() {
    detachBattleListeners();
    qbActiveCode = null;
    qbRole = null;
    qbRoomData = null;

    const lobby = document.getElementById('qbLobbyPane');
    const wait = document.getElementById('qbWaitingPane');
    const arena = document.getElementById('qbArenaPane');
    const result = document.getElementById('qbResultPane');
    if (lobby) lobby.style.display = 'block';
    if (wait) wait.style.display = 'none';
    if (arena) arena.style.display = 'none';
    if (result) result.style.display = 'none';

    // Fill subject dropdown from grade's quizzes
    const sel = document.getElementById('qbSubjectSelect');
    if (sel) {
        const gradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
        const subjs = new Set();
        (appData.quizzes || []).forEach(qz => {
            if ((!gradeCode || qz.grade === gradeCode) && qz.subject) subjs.add(qz.subject);
        });
        sel.innerHTML = '<option value="ALL">⚡ تحدي شامل لكل مواد الصف</option>' +
            Array.from(subjs).map(s => '<option value="' + escapeHtml(s) + '">📘 ' + escapeHtml(s) + '</option>').join('');
    }

    attachOpenBattleRoomsListener();
};

window.createQuizBattleRoom = async function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const gradeCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const subjectVal = document.getElementById('qbSubjectSelect')?.value || 'ALL';
    const subjectLabel = subjectVal === 'ALL' ? 'تحدي شامل' : subjectVal;
    const questions = pickBattleQuestions(gradeCode, subjectVal);
    const code = generateBattleCode();

    const payload = {
        code: code,
        grade: gradeCode,
        gradeName: currentLoggedInUser.grade || '',
        subjectLabel: subjectLabel,
        status: 'waiting',
        questions: questions,
        hostId: String(currentLoggedInUser.id),
        hostName: currentLoggedInUser.name || 'طالب',
        hostScore: 0,
        hostProgress: 0,
        hostDone: false,
        guestId: '',
        guestName: '',
        guestScore: 0,
        guestProgress: 0,
        guestDone: false,
        createdAt: Date.now()
    };

    try {
        await setDoc(doc(db, "quiz_battles", code), payload);
        qbActiveCode = code;
        qbRole = 'host';
        qbRewardClaimedForCode = '';
        subscribeToBattleRoom(code);
        window.showToast('⚔️ تم إنشاء غرفة التحدي! شارك الكود ' + code + ' مع صديقك.', 'success');
    } catch (e) {
        window.showToast('تعذر إنشاء الغرفة الآن، تأكد من الاتصال بالإنترنت.', 'error');
    }
};

window.joinQuizBattleByCode = async function(directCode) {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const raw = directCode || (document.getElementById('qbJoinCodeInput')?.value || '');
    const code = String(raw).trim().toUpperCase();
    if (!code || code.length < 4) return window.showToast('أدخل كود التحدي الصحيح أولاً.', 'warning');

    try {
        const ref = doc(db, "quiz_battles", code);
        const snap = await getDoc(ref);
        if (!snap.exists()) return window.showToast('لم يتم العثور على غرفة بهذا الكود.', 'error');
        const data = snap.data();
        if (data.hostId === String(currentLoggedInUser.id)) {
            qbActiveCode = code;
            qbRole = 'host';
            subscribeToBattleRoom(code);
            return;
        }
        if (data.status !== 'waiting') {
            return window.showToast('هذه الجولة بدأت بالفعل أو انتهت، جرّب غرفة أخرى!', 'warning');
        }
        await updateDoc(ref, {
            guestId: String(currentLoggedInUser.id),
            guestName: currentLoggedInUser.name || 'منافس',
            guestScore: 0,
            guestProgress: 0,
            guestDone: false,
            status: 'active',
            startedAt: Date.now()
        });
        qbActiveCode = code;
        qbRole = 'guest';
        qbRewardClaimedForCode = '';
        subscribeToBattleRoom(code);
    } catch (e) {
        window.showToast('تعذر الانضمام للغرفة الآن.', 'error');
    }
};

window.startBotQuizBattle = function() {
    if (!currentLoggedInUser) return;
    detachBattleListeners();
    const gradeCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const subjectVal = document.getElementById('qbSubjectSelect')?.value || 'ALL';
    const subjectLabel = subjectVal === 'ALL' ? 'تحدي شامل' : subjectVal;
    const questions = pickBattleQuestions(gradeCode, subjectVal);

    qbActiveCode = 'BOT_' + Date.now();
    qbRole = 'bot';
    qbRewardClaimedForCode = '';
    qbRoomData = {
        code: qbActiveCode,
        subjectLabel: subjectLabel,
        status: 'active',
        questions: questions,
        hostId: String(currentLoggedInUser.id),
        hostName: currentLoggedInUser.name || 'أنت',
        hostScore: 0,
        hostProgress: 0,
        hostDone: false,
        guestId: 'nibras_bot',
        guestName: '🤖 روبوت نبراس السريع',
        guestScore: 0,
        guestProgress: 0,
        guestDone: false
    };

    beginBattleMatchPlay();

    // Simulate realistic smart opponent pacing
    qbBotTimer = setInterval(() => {
        if (!qbRoomData || qbRoomData.guestDone) {
            if (qbBotTimer) { clearInterval(qbBotTimer); qbBotTimer = null; }
            return;
        }
        const botCorrect = Math.random() < 0.7;
        qbRoomData.guestProgress = Math.min(BATTLE_QUESTION_COUNT, qbRoomData.guestProgress + 1);
        if (botCorrect) qbRoomData.guestScore += (10 + Math.floor(Math.random() * 4));
        if (qbRoomData.guestProgress >= BATTLE_QUESTION_COUNT) {
            qbRoomData.guestDone = true;
            if (qbBotTimer) { clearInterval(qbBotTimer); qbBotTimer = null; }
        }
        updateBattleScoreboardUI();
        if (qbRoomData.hostDone && qbRoomData.guestDone) {
            finishBattleAndShowResult();
        }
    }, 6500);
};

function subscribeToBattleRoom(code) {
    detachBattleListeners();
    let matchStarted = false;
    qbUnsubRoom = onSnapshot(doc(db, "quiz_battles", code), (snap) => {
        if (!snap.exists()) {
            window.showToast('تم إلغاء غرفة التحدي.', 'warning');
            renderQuizBattleLobby();
            return;
        }
        qbRoomData = { code: snap.id, ...snap.data() };

        if (qbRoomData.status === 'waiting') {
            showBattleWaitingRoom(qbRoomData);
        } else if (qbRoomData.status === 'active') {
            if (!matchStarted) {
                matchStarted = true;
                beginBattleMatchPlay();
            } else {
                updateBattleScoreboardUI();
                if (qbRoomData.hostDone && qbRoomData.guestDone) {
                    finishBattleAndShowResult();
                }
            }
        }
    }, (err) => console.warn("quiz_battle room listener:", err));
}

function showBattleWaitingRoom(room) {
    document.getElementById('qbLobbyPane').style.display = 'none';
    document.getElementById('qbArenaPane').style.display = 'none';
    document.getElementById('qbResultPane').style.display = 'none';
    const wait = document.getElementById('qbWaitingPane');
    if (wait) wait.style.display = 'block';
    const codeEl = document.getElementById('qbWaitingCode');
    if (codeEl) codeEl.innerText = room.code || '';
    const subEl = document.getElementById('qbWaitingSub');
    if (subEl) subEl.innerText = '📘 ' + (room.subjectLabel || 'تحدي شامل') + ' • ' + BATTLE_QUESTION_COUNT + ' أسئلة سريعة';
}

window.shareBattleInviteWhatsApp = function() {
    if (!qbActiveCode) return;
    const siteOrigin = (window.location.protocol === 'http:' || window.location.protocol === 'https:') ? window.location.origin : 'https://nibras-almaarefa.netlify.app';
    const msg = '⚔️ اتحداك في جولة 1 ضد 1 مباشرة على منصة نبراس المعرفة!\n🔑 كود الغرفة: ' + qbActiveCode + '\nادخل الآن واقبل التحدي:\n' + siteOrigin;
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
};

window.cancelWaitingBattleRoom = async function() {
    const code = qbActiveCode;
    const role = qbRole;
    detachBattleListeners();
    if (code && role === 'host' && code.indexOf('BOT_') !== 0) {
        try { await deleteDoc(doc(db, "quiz_battles", code)); } catch (e) {}
    }
    renderQuizBattleLobby();
};

function beginBattleMatchPlay() {
    qbCurrentIdx = 0;
    qbMyScore = 0;
    qbMyCorrect = 0;
    qbQuestionAnswered = false;

    document.getElementById('qbLobbyPane').style.display = 'none';
    document.getElementById('qbWaitingPane').style.display = 'none';
    document.getElementById('qbResultPane').style.display = 'none';
    document.getElementById('qbArenaPane').style.display = 'block';

    updateBattleScoreboardUI();
    renderCurrentBattleQuestion();
}

function updateBattleScoreboardUI() {
    if (!qbRoomData) return;
    const isHost = (qbRole === 'host' || qbRole === 'bot');
    const myName = isHost ? qbRoomData.hostName : qbRoomData.guestName;
    const oppName = isHost ? (qbRoomData.guestName || 'المنافس') : (qbRoomData.hostName || 'المنافس');
    const mySc = isHost ? qbRoomData.hostScore : qbRoomData.guestScore;
    const oppSc = isHost ? qbRoomData.guestScore : qbRoomData.hostScore;
    const oppProg = isHost ? qbRoomData.guestProgress : qbRoomData.hostProgress;

    const elMeN = document.getElementById('qbMeName');
    const elMeS = document.getElementById('qbMeScore');
    const elOppN = document.getElementById('qbOppName');
    const elOppS = document.getElementById('qbOppScore');
    const elOppP = document.getElementById('qbOppProg');

    if (elMeN) elMeN.innerText = (myName || 'أنت').split(' ')[0];
    if (elMeS) elMeS.innerText = String(mySc || 0);
    if (elOppN) elOppN.innerText = (oppName || 'المنافس').split(' ')[0];
    if (elOppS) elOppS.innerText = String(oppSc || 0);
    if (elOppP) elOppP.innerText = 'أجاب ' + (oppProg || 0) + '/' + BATTLE_QUESTION_COUNT;
}

function renderCurrentBattleQuestion() {
    if (!qbRoomData || !Array.isArray(qbRoomData.questions)) return;
    if (qbTimerInterval) { clearInterval(qbTimerInterval); qbTimerInterval = null; }

    if (qbCurrentIdx >= qbRoomData.questions.length) {
        markMyBattleFinished();
        return;
    }

    const qObj = qbRoomData.questions[qbCurrentIdx];
    qbQuestionAnswered = false;
    qbTimeLeft = BATTLE_SEC_PER_Q;

    const qCounter = document.getElementById('qbQCounter');
    const qTimer = document.getElementById('qbQTimer');
    const qText = document.getElementById('qbQText');
    const qOpts = document.getElementById('qbQOpts');
    const waitOpp = document.getElementById('qbWaitOppNotice');

    if (waitOpp) waitOpp.style.display = 'none';
    if (qCounter) qCounter.innerText = 'السؤال ' + (qbCurrentIdx + 1) + ' من ' + qbRoomData.questions.length;
    if (qTimer) {
        qTimer.innerText = '⏱️ ' + qbTimeLeft + 'ث';
        qTimer.className = 'qb-timer-pill';
    }
    if (qText) qText.innerText = qObj.q || '';

    const letters = ['أ', 'ب', 'ج', 'د'];
    if (qOpts) {
        qOpts.innerHTML = (qObj.options || []).map((opt, idx) =>
            '<button type="button" class="qb-opt-btn" id="qbOpt_' + idx + '" onclick="answerBattleQuestion(' + idx + ')">' +
                '<span class="qb-opt-ltr">' + (letters[idx] || (idx + 1)) + '</span>' +
                '<span>' + escapeHtml(opt) + '</span>' +
            '</button>'
        ).join('');
    }

    qbTimerInterval = setInterval(() => {
        qbTimeLeft--;
        if (qTimer) {
            qTimer.innerText = '⏱️ ' + Math.max(0, qbTimeLeft) + 'ث';
            if (qbTimeLeft <= 5) qTimer.classList.add('is-danger');
        }
        if (qbTimeLeft <= 0) {
            clearInterval(qbTimerInterval);
            qbTimerInterval = null;
            if (!qbQuestionAnswered) window.answerBattleQuestion(-1);
        }
    }, 1000);
}

window.answerBattleQuestion = async function(chosenIdx) {
    if (qbQuestionAnswered || !qbRoomData) return;
    qbQuestionAnswered = true;
    if (qbTimerInterval) { clearInterval(qbTimerInterval); qbTimerInterval = null; }

    const qObj = qbRoomData.questions[qbCurrentIdx];
    const correctIdx = Number(qObj.correctIndex) || 0;
    const isCorrect = (chosenIdx === correctIdx);

    document.querySelectorAll('.qb-opt-btn').forEach(b => b.disabled = true);
    const correctBtn = document.getElementById('qbOpt_' + correctIdx);
    if (correctBtn) correctBtn.classList.add('is-correct');
    if (chosenIdx >= 0 && !isCorrect) {
        const wrongBtn = document.getElementById('qbOpt_' + chosenIdx);
        if (wrongBtn) wrongBtn.classList.add('is-wrong');
    }

    if (isCorrect) {
        const speedBonus = Math.max(0, Math.min(5, Math.ceil(qbTimeLeft / 4)));
        qbMyScore += (10 + speedBonus);
        qbMyCorrect++;
    } else if (typeof window.recordStudentMistake === 'function') {
        window.recordStudentMistake({
            q: qObj.q,
            subject: qObj.subject || (qbRoomData && qbRoomData.subjectLabel) || 'تحدي 1 ضد 1',
            options: qObj.options || [],
            correctIndex: correctIdx,
            userAnswer: (chosenIdx >= 0 && qObj.options && qObj.options[chosenIdx]) ? qObj.options[chosenIdx] : 'انتهى الوقت',
            correctAnswer: (qObj.options && qObj.options[correctIdx]) ? qObj.options[correctIdx] : '',
            source: 'battle',
            sourceTitle: 'تحدي 1 ضد 1'
        });
    }

    const nextProgress = qbCurrentIdx + 1;
    const isHost = (qbRole === 'host' || qbRole === 'bot');
    if (isHost) {
        qbRoomData.hostScore = qbMyScore;
        qbRoomData.hostProgress = nextProgress;
    } else {
        qbRoomData.guestScore = qbMyScore;
        qbRoomData.guestProgress = nextProgress;
    }
    updateBattleScoreboardUI();

    if (qbRole !== 'bot' && qbActiveCode) {
        const patch = isHost
            ? { hostScore: qbMyScore, hostProgress: nextProgress }
            : { guestScore: qbMyScore, guestProgress: nextProgress };
        updateDoc(doc(db, "quiz_battles", qbActiveCode), patch).catch(() => {});
    }

    setTimeout(() => {
        qbCurrentIdx++;
        renderCurrentBattleQuestion();
    }, 950);
};

async function markMyBattleFinished() {
    if (!qbRoomData) return;
    const isHost = (qbRole === 'host' || qbRole === 'bot');
    if (isHost) qbRoomData.hostDone = true;
    else qbRoomData.guestDone = true;

    if (qbRole !== 'bot' && qbActiveCode) {
        const patch = isHost
            ? { hostDone: true, hostScore: qbMyScore, hostProgress: BATTLE_QUESTION_COUNT }
            : { guestDone: true, guestScore: qbMyScore, guestProgress: BATTLE_QUESTION_COUNT };
        try { await updateDoc(doc(db, "quiz_battles", qbActiveCode), patch); } catch (e) {}
    }

    if (qbRoomData.hostDone && qbRoomData.guestDone) {
        finishBattleAndShowResult();
    } else {
        const waitOpp = document.getElementById('qbWaitOppNotice');
        if (waitOpp) waitOpp.style.display = 'block';
        const qOpts = document.getElementById('qbQOpts');
        if (qOpts) qOpts.innerHTML = '';
        const qText = document.getElementById('qbQText');
        if (qText) qText.innerText = '✅ أنهيت جميع الأسئلة بنتيجة ' + qbMyScore + ' نقطة!';
    }
}

async function finishBattleAndShowResult() {
    if (!qbRoomData) return;
    clearBattleTimers();

    const isHost = (qbRole === 'host' || qbRole === 'bot');
    const mySc = isHost ? (qbRoomData.hostScore || 0) : (qbRoomData.guestScore || 0);
    const oppSc = isHost ? (qbRoomData.guestScore || 0) : (qbRoomData.hostScore || 0);
    const oppName = isHost ? (qbRoomData.guestName || 'المنافس') : (qbRoomData.hostName || 'المنافس');

    const outcome = mySc > oppSc ? 'win' : (mySc === oppSc ? 'draw' : 'loss');
    let gems = outcome === 'win' ? BATTLE_WIN_GEMS : (outcome === 'draw' ? BATTLE_DRAW_GEMS : BATTLE_LOSS_GEMS);
    let rewardMsg = '';

    if (qbRewardClaimedForCode !== qbActiveCode) {
        qbRewardClaimedForCode = qbActiveCode;
        if (getBattleRewardCountToday() < BATTLE_MAX_REWARDED_PER_DAY) {
            bumpBattleRewardCountToday();
            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                    points: increment(gems)
                }).catch(() => {});
            }
            rewardMsg = '💎 تمت إضافة +' + gems + ' جوهرة لرصيدك!';
        } else {
            gems = 0;
            rewardMsg = 'أكملت الحد اليومي لمكافآت التحدي (5 جولات مأجورة/يوم) — يمكنك مواصلة اللعب للمنافسة والتدريب!';
        }
        if (outcome === 'win') {
            if (typeof window.launchConfetti === 'function') window.launchConfetti();
            playGentleChime();
        }
    }

    document.getElementById('qbArenaPane').style.display = 'none';
    const resPane = document.getElementById('qbResultPane');
    if (resPane) {
        const ico = outcome === 'win' ? '🏆' : (outcome === 'draw' ? '🤝' : '💪');
        const heading = outcome === 'win' ? 'انتصار ساحق! أنت بطل الجولة!' : (outcome === 'draw' ? 'تعادل مثير!' : 'جولة قوية! حظاً أوفر في القادمة');
        const accent = outcome === 'win' ? 'var(--success)' : (outcome === 'draw' ? 'var(--secondary-dark)' : 'var(--primary)');

        resPane.style.display = 'block';
        resPane.innerHTML =
            '<div class="qb-result-card">' +
                '<div style="font-size:56px; margin-bottom:6px;">' + ico + '</div>' +
                '<h3 style="font-size:21px; font-weight:900; color:' + accent + '; margin-bottom:10px;">' + heading + '</h3>' +
                '<div class="qb-final-scores">' +
                    '<div class="qb-final-pill is-me"><small>نقاطك</small><b>' + mySc + '</b></div>' +
                    '<div style="font-weight:900; font-size:16px; color:var(--text-muted);">VS</div>' +
                    '<div class="qb-final-pill"><small>' + escapeHtml(oppName.split(' ')[0]) + '</small><b>' + oppSc + '</b></div>' +
                '</div>' +
                '<div style="font-size:13px; font-weight:800; color:var(--secondary-dark); margin:12px 0;">' + rewardMsg + '</div>' +
                '<div class="cert-actions-grid" style="margin-top:14px;">' +
                    '<button type="button" class="btn btn-primary" style="padding:12px;" onclick="renderQuizBattleLobby()">⚔️ تحدٍ جديد</button>' +
                    '<button type="button" class="btn btn-secondary" style="padding:12px;" onclick="openCertificateModal(\'rank\')">🏅 شارك شهادة تفوقك</button>' +
                '</div>' +
            '</div>';
    }
}

window.leaveQuizBattle = function() {
    detachBattleListeners();
    renderQuizBattleLobby();
};
