// Nibras Al-Maarefah — Smart Study Planner tied to Exam Countdown (V32)
import {
    db,
    appData,
    currentLoggedInUser,
    reverseGradeNames,
    escapeHtml,
    playGentleChime,
    doc,
    updateDoc,
    increment
} from './core.js';

const PLANNER_DAILY_REWARD_GEMS = 15;

const DEFAULT_GRADE_SUBJECTS = {
    s3_sci: ['الفيزياء', 'الكيمياء', 'الرياضيات المتخصصة', 'الأحياء', 'اللغة العربية', 'اللغة الإنجليزية', 'التربية الإسلامية'],
    s3_lit: ['اللغة العربية', 'اللغة الإنجليزية', 'التاريخ', 'الجغرافيا', 'الرياضيات الأساسية', 'التربية الإسلامية'],
    s2: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'اللغة العربية', 'اللغة الإنجليزية'],
    s1: ['الرياضيات', 'العلوم', 'اللغة العربية', 'اللغة الإنجليزية', 'التربية الإسلامية'],
    m3: ['الرياضيات', 'العلوم الطبيعية', 'اللغة العربية', 'اللغة الإنجليزية', 'الجغرافيا', 'التاريخ'],
    u1: ['المادة التخصصية 1', 'المادة التخصصية 2', 'التشريح / المقرر الأساسي', 'المراجعة وحل الامتحانات']
};

function getPlannerTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getPlannerStorageKey() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return 'nibras_study_planner_v1_' + uid;
}

function loadPlannerState() {
    const today = getPlannerTodayKey();
    try {
        const raw = localStorage.getItem(getPlannerStorageKey());
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (!parsed.tasksByDate) parsed.tasksByDate = {};
                if (!Array.isArray(parsed.tasksByDate[today])) parsed.tasksByDate[today] = [];
                return parsed;
            }
        }
    } catch (e) {}
    return {
        personalExamDate: '',
        personalExamTitle: '',
        rewardedDates: [],
        tasksByDate: { [today]: [] }
    };
}

function savePlannerState(state) {
    try {
        localStorage.setItem(getPlannerStorageKey(), JSON.stringify(state));
    } catch (e) {}
    refreshStudyPlannerSummary();
}

function getEffectiveExamInfo(state) {
    const official = appData.examCountdown;
    if (official && official.enabled && official.targetDate) {
        const t = new Date(official.targetDate).getTime();
        if (!isNaN(t)) {
            const daysLeft = Math.max(0, Math.ceil((t - Date.now()) / 86400000));
            return {
                title: official.title || 'الامتحانات الرسمية',
                targetDate: official.targetDate,
                daysLeft: daysLeft,
                isOfficial: true
            };
        }
    }
    if (state && state.personalExamDate) {
        const t = new Date(state.personalExamDate).getTime();
        if (!isNaN(t)) {
            const daysLeft = Math.max(0, Math.ceil((t - Date.now()) / 86400000));
            return {
                title: state.personalExamTitle || 'موعد امتحاني الشخصي',
                targetDate: state.personalExamDate,
                daysLeft: daysLeft,
                isOfficial: false
            };
        }
    }
    return { title: '', targetDate: '', daysLeft: null, isOfficial: false };
}

function getStudentGradeSubjectsList() {
    const gradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
    const found = new Set();
    (appData.subjects || []).forEach(s => {
        if (s.grade === gradeCode && s.name) found.add(s.name.trim());
    });
    (appData.books || []).forEach(b => {
        if (b.grade === gradeCode && b.subject) found.add(b.subject.trim());
    });
    if (found.size > 0) return Array.from(found);
    if (DEFAULT_GRADE_SUBJECTS[gradeCode]) return DEFAULT_GRADE_SUBJECTS[gradeCode];
    return ['الرياضيات', 'العلوم', 'اللغة العربية', 'اللغة الإنجليزية', 'التربية الإسلامية'];
}

function refreshStudyPlannerSummary() {
    const pill = document.getElementById('stuQuickPlannerPill');
    if (!pill || !currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    const tasks = state.tasksByDate[today] || [];
    const done = tasks.filter(t => t.done).length;
    if (tasks.length > 0) {
        pill.innerText = '📅 خطتي (' + done + '/' + tasks.length + ')';
    } else {
        pill.innerText = '📅 خطة المذاكرة';
    }
}

window.openStudyPlanner = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('study-planner-view');
    }
    renderStudyPlanner();
};

window.renderStudyPlanner = function() {
    if (!currentLoggedInUser) return;
    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    const tasks = state.tasksByDate[today] || [];
    const exam = getEffectiveExamInfo(state);
    const subjects = getStudentGradeSubjectsList();

    // Update hero countdown card
    const heroBox = document.getElementById('spHeroSummary');
    if (heroBox) {
        const examPill = exam.daysLeft !== null
            ? '<span class="sp-exam-pill">⏳ متبقي <b>' + exam.daysLeft + '</b> يوم على ' + escapeHtml(exam.title) + '</span>'
            : '<span class="sp-exam-pill">🎯 حدد موعد امتحانك بالأسفل لضبط وتيرة خطتك</span>';
        const paceHint = exam.daysLeft !== null
            ? (exam.daysLeft <= 14
                ? '🔥 المرحلة الحاسمة: ركّز على حل الامتحانات السابقة ومراجعة الأخطاء يومياً.'
                : (exam.daysLeft <= 45
                    ? '⚡ وتيرة مركّزة: أنجز 3 إلى 4 جلسات يومياً بتوزيع متوازن بين المواد.'
                    : '🌱 وتيرة مريحة ومستقرة: التزم بـ 3 جلسات مركّزة يومياً لتثبيت المنهج مبكراً.'))
            : '💡 اضغط "توليد جدول ذكي لليوم" لتوزيع مواد صفك تلقائياً بضغطة زر.';

        const total = tasks.length;
        const done = tasks.filter(t => t.done).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const rewarded = Array.isArray(state.rewardedDates) && state.rewardedDates.includes(today);

        heroBox.innerHTML =
            '<div class="sp-hero-top">' +
                '<div>' +
                    examPill +
                    '<h3 style="margin:6px 0 4px; font-size:19px; font-weight:900; color:#fff;">خطة مذاكرة اليوم (' + new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'short' }) + ')</h3>' +
                    '<p style="margin:0; font-size:12.5px; opacity:0.92; line-height:1.6;">' + paceHint + '</p>' +
                '</div>' +
                '<div class="sp-ring-badge">' +
                    '<div class="sp-ring-pct">' + pct + '%</div>' +
                    '<div class="sp-ring-sub">' + done + ' / ' + total + ' مهام</div>' +
                '</div>' +
            '</div>' +
            '<div class="sp-prog-track"><div class="sp-prog-fill" style="width:' + pct + '%;"></div></div>' +
            '<div class="sp-reward-row">' +
                '<span>' + (rewarded
                    ? '🎉 تم استلام مكافأة إنجاز اليوم (+' + PLANNER_DAILY_REWARD_GEMS + ' 💎) بنجاح!'
                    : '🎁 أكمل جميع مهام اليوم (مهمتين على الأقل) واكسب <b>+' + PLANNER_DAILY_REWARD_GEMS + ' 💎</b> تلقائياً!') + '</span>' +
                '<button type="button" class="sp-auto-btn" onclick="autoGenerateTodayStudyPlan()">✨ توليد جدول ذكي لليوم</button>' +
            '</div>';
    }

    // Populate subject select in add-task form
    const subjSel = document.getElementById('spTaskSubject');
    if (subjSel && subjSel.options.length <= 1) {
        subjSel.innerHTML = subjects.map(s => '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>').join('') +
            '<option value="مراجعة عامة">مراجعة عامة</option>';
    }

    // Personal exam date bar (shown if no official countdown)
    const personalBar = document.getElementById('spPersonalExamBox');
    if (personalBar) {
        if (exam.isOfficial) {
            personalBar.style.display = 'none';
        } else {
            personalBar.style.display = 'flex';
            const dInp = document.getElementById('spPersonalExamDate');
            if (dInp && document.activeElement !== dInp && state.personalExamDate) {
                dInp.value = state.personalExamDate;
            }
        }
    }

    // Render today's tasks list
    const listEl = document.getElementById('spTasksList');
    if (listEl) {
        if (!tasks.length) {
            listEl.innerHTML =
                '<div class="sp-empty-card">' +
                    '<div style="font-size:44px; margin-bottom:8px;">📅</div>' +
                    '<h4 style="font-size:16px; font-weight:900; margin-bottom:6px; color:var(--text-dark);">لم تضف مهام لليوم بعد</h4>' +
                    '<p style="font-size:13px; color:var(--text-muted); margin-bottom:14px; line-height:1.65;">اضغط <b>توليد جدول ذكي</b> ليوزع لك مواد صفك تلقائياً، أو أضف مهامك الخاصة بالأسفل.</p>' +
                    '<button type="button" class="btn btn-primary btn-sm" style="width:auto;" onclick="autoGenerateTodayStudyPlan()">✨ ولّد خطة اليوم الآن</button>' +
                '</div>';
        } else {
            listEl.innerHTML = tasks.map(t => {
                const safeId = escapeHtml(t.id);
                const safeSubj = escapeHtml(t.subject || 'مراجعة');
                const safeTitle = escapeHtml(t.title || '');
                return '<div class="sp-task-item' + (t.done ? ' is-done' : '') + '">' +
                    '<button type="button" class="sp-check-btn' + (t.done ? ' is-checked' : '') + '" onclick="toggleStudyTaskDone(\'' + safeId + '\')" title="تحديد كمكتمل">' +
                        (t.done ? '✓' : '') +
                    '</button>' +
                    '<div class="sp-task-body">' +
                        '<div class="sp-task-top">' +
                            '<span class="sp-subj-tag">📘 ' + safeSubj + '</span>' +
                            '<span class="sp-dur-tag">⏱️ ' + Number(t.minutes || 25) + ' د</span>' +
                        '</div>' +
                        '<div class="sp-task-title">' + safeTitle + '</div>' +
                        '<div class="sp-task-actions">' +
                            '<button type="button" class="sp-mini-act" onclick="startFocusForStudyTask(' + Number(t.minutes || 25) + ')">🎧 ابدأ في غرفة التركيز</button>' +
                            '<button type="button" class="sp-mini-act is-ai" onclick="askAiForStudyTask(\'' + safeSubj.replace(/'/g, '') + '\', \'' + safeTitle.replace(/'/g, '') + '\')">🤖 اشرح بالمعلم AI</button>' +
                            '<button type="button" class="sp-mini-act is-del" onclick="deleteStudyTask(\'' + safeId + '\')" title="حذف المهمة">🗑️</button>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }).join('');
        }
    }

    refreshStudyPlannerSummary();
};

window.savePersonalExamTarget = function() {
    const dVal = (document.getElementById('spPersonalExamDate')?.value || '').trim();
    if (!dVal) return window.showToast('اختر تاريخ امتحانك أولاً.', 'warning');
    const state = loadPlannerState();
    state.personalExamDate = dVal;
    state.personalExamTitle = 'موعد امتحاني';
    savePlannerState(state);
    renderStudyPlanner();
    window.showToast('📅 تم حفظ موعد امتحانك الشخصي وربطه بالخطة!', 'success');
};

window.autoGenerateTodayStudyPlan = function() {
    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    const subjects = getStudentGradeSubjectsList();
    const exam = getEffectiveExamInfo(state);

    // Rotate subjects deterministically by day-of-year so each day covers fresh subjects
    const daySeed = Math.floor(Date.now() / 86400000);
    const count = (exam.daysLeft !== null && exam.daysLeft <= 20) ? 4 : 3;
    const templates = [
        { suffix: 'مراجعة درس أساسي وتلخيص أهم القوانين', mins: 25 },
        { suffix: 'حل تمارين ومسائل تطبيقية', mins: 25 },
        { suffix: 'اختبار تفاعلي أو بطاقات مراجعة سريعة', mins: 25 },
        { suffix: 'حل نموذج امتحان سابق ومراجعة الأخطاء', mins: 50 }
    ];

    const generated = [];
    for (let i = 0; i < count; i++) {
        const subj = subjects[(daySeed + i) % subjects.length];
        const tpl = templates[i % templates.length];
        generated.push({
            id: 'sp_' + Date.now() + '_' + i,
            subject: subj,
            title: tpl.suffix,
            minutes: tpl.mins,
            done: false
        });
    }

    state.tasksByDate[today] = generated;
    savePlannerState(state);
    renderStudyPlanner();
    window.showToast('✨ تم توليد خطة اليوم بذكاء (' + generated.length + ' جلسات متوازنة)!', 'success');
};

window.addCustomStudyTask = function() {
    const subj = (document.getElementById('spTaskSubject')?.value || 'مراجعة عامة').trim();
    const titleInp = document.getElementById('spTaskTitle');
    const durSel = document.getElementById('spTaskDuration');
    const title = (titleInp?.value || '').trim();
    const minutes = Math.max(10, Math.min(120, Number(durSel?.value || 25)));

    if (!title) return window.showToast('اكتب اسم المهمة الدراسية أولاً.', 'warning');

    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    state.tasksByDate[today] = state.tasksByDate[today] || [];
    state.tasksByDate[today].push({
        id: 'sp_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        subject: subj,
        title: title,
        minutes: minutes,
        done: false
    });
    if (titleInp) titleInp.value = '';
    savePlannerState(state);
    renderStudyPlanner();
    window.showToast('✅ تمت إضافة المهمة إلى جدول اليوم.', 'success');
};

window.toggleStudyTaskDone = async function(taskId) {
    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    const list = state.tasksByDate[today] || [];
    const item = list.find(t => t.id === taskId);
    if (!item) return;

    item.done = !item.done;
    const allDone = list.length >= 2 && list.every(t => t.done);
    state.rewardedDates = Array.isArray(state.rewardedDates) ? state.rewardedDates : [];
    const alreadyRewarded = state.rewardedDates.includes(today);

    if (allDone && !alreadyRewarded) {
        state.rewardedDates.push(today);
        savePlannerState(state);
        renderStudyPlanner();
        if (typeof window.launchConfetti === 'function') window.launchConfetti();
        playGentleChime();
        if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
            try {
                await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                    points: increment(PLANNER_DAILY_REWARD_GEMS),
                    lastPlannerRewardDate: today
                });
                window.showToast('🎉 بطل! أكملت خطة مذاكرة اليوم بالكامل وكسبت +' + PLANNER_DAILY_REWARD_GEMS + ' 💎!', 'success');
            } catch (e) {
                window.showToast('🎉 أحسنت! أكملت خطة اليوم بالكامل!', 'success');
            }
        }
    } else {
        savePlannerState(state);
        renderStudyPlanner();
    }
};

window.deleteStudyTask = function(taskId) {
    const state = loadPlannerState();
    const today = getPlannerTodayKey();
    state.tasksByDate[today] = (state.tasksByDate[today] || []).filter(t => t.id !== taskId);
    savePlannerState(state);
    renderStudyPlanner();
};

window.startFocusForStudyTask = function(mins) {
    if (typeof window.openFocusRoom === 'function') {
        window.openFocusRoom();
    }
    if (typeof window.setFocusMode === 'function') {
        const modeBtns = document.querySelectorAll('.focus-mode-btn');
        if (mins >= 45 && modeBtns[1]) window.setFocusMode(50, 20, modeBtns[1]);
        else if (modeBtns[0]) window.setFocusMode(25, 10, modeBtns[0]);
    }
};

window.askAiForStudyTask = function(subj, title) {
    const prompt = 'ساعدني في مذاكرة مادة ' + subj + ' حول: ' + title + '. أعطني ملخصاً مركزاً مع مثال سريع.';
    if (typeof window.openAiTeacherModal === 'function') {
        window.openAiTeacherModal('chat');
        const inp = document.getElementById('aiUserInput');
        if (inp) {
            inp.value = prompt;
            if (typeof window.sendAiMessage === 'function') window.sendAiMessage();
        }
    }
};

window.refreshStudyPlannerSummary = refreshStudyPlannerSummary;
export { refreshStudyPlannerSummary };
