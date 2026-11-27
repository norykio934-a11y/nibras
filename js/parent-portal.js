// Nibras Al-Maarefah — Parent Follow-Up Portal (No Account Required) (V34)
import {
    db,
    appData,
    currentLoggedInUser,
    gradeNames,
    reverseGradeNames,
    escapeHtml,
    formatCompactPoints,
    collection,
    doc,
    getDoc,
    getDocs,
    updateDoc,
    query,
    where
} from './core.js';

const PARENT_PORTAL_BASE_URL = 'https://nibras-almaarefa.netlify.app/';
let activeParentReportData = null;

function formatParentDateAr(tsOrIso) {
    if (!tsOrIso) return '—';
    const d = new Date(tsOrIso);
    if (isNaN(d.getTime())) return String(tsOrIso);
    try {
        return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return d.toISOString().slice(0, 10);
    }
}

function getParentShareUrl(stuId, includePin, pinVal) {
    const base = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
        ? (window.location.origin + window.location.pathname)
        : PARENT_PORTAL_BASE_URL;
    let url = base + '?parent=' + encodeURIComponent(String(stuId || '').trim());
    if (includePin && pinVal) {
        url += '&pin=' + encodeURIComponent(String(pinVal).trim());
    }
    return url;
}

window.openParentPortal = function(prefillId, prefillPin, autoSearch) {
    document.body.classList.remove('on-student-dash');
    document.body.classList.add('on-auth-screen');
    const fAi = document.getElementById('floatingAiBtn');
    const fInq = document.getElementById('floatingInquiryBtn');
    if (fAi) fAi.style.display = 'none';
    if (fInq) fInq.style.display = 'none';
    document.querySelectorAll('.dashboard, .auth-section').forEach(el => {
        el.classList.remove('active');
        el.style.display = 'none';
    });

    const sec = document.getElementById('parent-portal-section');
    if (sec) {
        sec.style.display = 'flex';
        setTimeout(() => sec.classList.add('active'), 10);
    }

    const idInp = document.getElementById('parentStudentIdInput');
    const pinInp = document.getElementById('parentPinInput');
    const errEl = document.getElementById('parentErrorMsg');
    if (errEl) { errEl.style.display = 'none'; errEl.innerText = ''; }

    const lastId = prefillId || localStorage.getItem('nibras_last_parent_student_id') || '';
    if (idInp) idInp.value = lastId;
    if (pinInp) pinInp.value = prefillPin || '';

    const lookupBox = document.getElementById('parentLookupCard');
    const reportBox = document.getElementById('parentReportShell');
    if (lookupBox) lookupBox.style.display = 'block';
    if (reportBox) reportBox.style.display = 'none';

    if (autoSearch && lastId) {
        setTimeout(() => window.fetchParentStudentReport(), 180);
    }
};

window.closeParentPortal = function() {
    const sec = document.getElementById('parent-portal-section');
    if (sec) {
        sec.classList.remove('active');
        sec.style.display = 'none';
    }
    // If a student was logged in (previewing their own report), return to student dashboard
    if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
        document.body.classList.remove('on-auth-screen');
        document.body.classList.add('on-student-dash');
        const fAi = document.getElementById('floatingAiBtn');
        const fInq = document.getElementById('floatingInquiryBtn');
        if (fAi) fAi.style.display = 'flex';
        if (fInq) fInq.style.display = 'flex';
        const stuDash = document.getElementById('student-dashboard');
        if (stuDash) {
            stuDash.style.display = 'block';
            setTimeout(() => stuDash.classList.add('active'), 10);
        }
        return;
    }
    document.body.classList.add('on-auth-screen');
    const loginSec = document.getElementById('login-section');
    if (loginSec) {
        loginSec.style.display = 'flex';
        setTimeout(() => loginSec.classList.add('active'), 10);
    }
};

window.switchParentToAnotherStudent = function() {
    const lookupBox = document.getElementById('parentLookupCard');
    const reportBox = document.getElementById('parentReportShell');
    if (reportBox) reportBox.style.display = 'none';
    if (lookupBox) lookupBox.style.display = 'block';
    const errEl = document.getElementById('parentErrorMsg');
    if (errEl) errEl.style.display = 'none';
    document.getElementById('parentStudentIdInput')?.focus();
};

async function findStudentByAcademicId(stuId) {
    const cleanId = String(stuId || '').trim();
    const cleanLower = cleanId.toLowerCase();

    // 1. Check live appData cache first
    let found = (appData.users || []).find(u =>
        (String(u.id || '').trim().toLowerCase() === cleanLower || String(u.docId || '').trim().toLowerCase() === cleanLower)
        && String(u.role || '').toLowerCase() === 'student'
    );
    if (found) return found;

    // 2. Fallback: query Firestore directly (useful if page just booted)
    try {
        const directSnap = await getDoc(doc(db, "users", cleanId));
        if (directSnap.exists()) {
            const d = directSnap.data();
            if (String(d.role || '').toLowerCase() === 'student') {
                return { docId: directSnap.id, ...d };
            }
        }
        const qSnap = await getDocs(query(collection(db, "users"), where("id", "==", cleanId)));
        if (!qSnap.empty) {
            const first = qSnap.docs[0];
            const d = first.data();
            if (String(d.role || '').toLowerCase() === 'student') {
                return { docId: first.id, ...d };
            }
        }
    } catch (e) {
        console.warn('findStudentByAcademicId:', e);
    }
    return null;
}

async function loadParentFullData(student) {
    const stuId = String(student.id || student.docId || '');
    const gradeCode = reverseGradeNames[student.grade] || '';

    // 1. Classmates & rank
    let classmates = (appData.users || []).filter(u => u.role === 'student' && u.grade === student.grade);
    if (!classmates.length) {
        try {
            const uSnap = await getDocs(query(collection(db, "users"), where("grade", "==", student.grade || '')));
            classmates = uSnap.docs.map(d => ({ docId: d.id, ...d.data() })).filter(u => u.role === 'student');
        } catch (e) {}
    }
    classmates.sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0));
    const rankIdx = classmates.findIndex(u => String(u.id) === stuId);
    const rankInfo = {
        rank: rankIdx >= 0 ? (rankIdx + 1) : 1,
        total: Math.max(1, classmates.length)
    };

    // 2. Assignments & student submissions for this grade
    let allAssignments = (appData.assignments || []).slice();
    if (!allAssignments.length) {
        try {
            const aSnap = await getDocs(collection(db, "assignments"));
            allAssignments = aSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
            allAssignments.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        } catch (e) {}
    }
    const gradeAssignments = allAssignments.filter(a => !a.grade || !gradeCode || a.grade === gradeCode);

    const assignmentRows = await Promise.all(gradeAssignments.slice(0, 15).map(async (hw) => {
        let sub = null;
        try {
            const subSnap = await getDoc(doc(db, "assignments", hw.docId, "submissions", stuId));
            if (subSnap.exists()) sub = { id: subSnap.id, ...subSnap.data() };
        } catch (e) {}
        return { hw, sub };
    }));

    // 3. Mistake Notebook from cloud
    let mistakeItems = [];
    try {
        const mnSnap = await getDoc(doc(db, "mistake_notebooks", stuId));
        if (mnSnap.exists() && Array.isArray(mnSnap.data().items)) {
            mistakeItems = mnSnap.data().items;
        }
    } catch (e) {}

    // 4. Live Classes & Bankak reservation status for this grade
    let allRooms = (appData.liveClasses || []).slice();
    if (!allRooms.length) {
        try {
            const lcSnap = await getDocs(collection(db, "live_classes"));
            allRooms = lcSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
        } catch (e) {}
    }
    const gradeRooms = allRooms.filter(r => (!r.grade || !gradeCode || r.grade === gradeCode) && (r.isLive || r.bookingOpen || r.scheduledAt));
    const liveRows = await Promise.all(gradeRooms.slice(0, 6).map(async (room) => {
        let payDoc = null;
        if (room.isPaid) {
            try {
                const pSnap = await getDoc(doc(db, "live_classes", room.docId, "payments", stuId));
                if (pSnap.exists()) payDoc = pSnap.data();
            } catch (e) {}
        }
        return { room, payDoc };
    }));

    return {
        student,
        rankInfo,
        assignmentRows,
        mistakeItems,
        liveRows,
        fetchedAt: Date.now()
    };
}

function computeParentPerformanceBadge(data) {
    const stu = data.student;
    const streak = Number(stu.streak || 1);
    const quizCount = Array.isArray(stu.completedQuizzes) ? stu.completedQuizzes.length : 0;
    const gradedHw = data.assignmentRows.filter(r => r.sub && r.sub.status === 'graded');
    const avgHwPct = gradedHw.length
        ? Math.round(gradedHw.reduce((acc, r) => acc + ((Number(r.sub.score || 0) / Math.max(1, Number(r.hw.maxScore || 20))) * 100), 0) / gradedHw.length)
        : null;
    const recentQ = Array.isArray(stu.recentQuizScores) ? stu.recentQuizScores : [];
    const avgQuizPct = recentQ.length
        ? Math.round(recentQ.reduce((acc, q) => acc + Number(q.percent || 0), 0) / recentQ.length)
        : null;

    let score = 0;
    if (streak >= 5) score += 30;
    else if (streak >= 2) score += 18;
    else score += 8;

    if (quizCount >= 3 || (avgQuizPct !== null && avgQuizPct >= 75)) score += 35;
    else if (quizCount >= 1) score += 20;

    if (avgHwPct !== null) {
        if (avgHwPct >= 80) score += 35;
        else if (avgHwPct >= 60) score += 22;
        else score += 10;
    } else if (data.assignmentRows.some(r => r.sub)) {
        score += 25;
    } else {
        score += 18;
    }

    if (score >= 80) return { label: '🌟 أداء متميز ومستقر', cls: 'is-excellent', avgHwPct, avgQuizPct };
    if (score >= 55) return { label: '👍 تقدم جيد جداً', cls: 'is-good', avgHwPct, avgQuizPct };
    return { label: '📌 يحتاج مزيداً من المتابعة والتشجيع', cls: 'is-attention', avgHwPct, avgQuizPct };
}

window.fetchParentStudentReport = async function() {
    const idVal = (document.getElementById('parentStudentIdInput')?.value || '').trim();
    const pinVal = (document.getElementById('parentPinInput')?.value || '').trim();
    const errEl = document.getElementById('parentErrorMsg');
    const btn = document.getElementById('parentSearchBtn');

    if (errEl) { errEl.style.display = 'none'; errEl.innerText = ''; }
    if (!idVal) {
        if (errEl) { errEl.innerText = 'يرجى إدخال المعرف الأكاديمي للطالب أولاً.'; errEl.style.display = 'block'; }
        return;
    }

    if (btn) { btn.disabled = true; btn.innerText = 'جاري جلب تقرير الطالب... ⏳'; }

    try {
        const student = await findStudentByAcademicId(idVal);
        if (!student) {
            if (errEl) {
                errEl.innerText = 'لم يتم العثور على طالب بهذا المعرف الأكاديمي. تأكد من الرقم وحاول مجدداً.';
                errEl.style.display = 'block';
            }
            return;
        }

        const requiredPin = String(student.parentPin || '').trim();
        if (requiredPin && pinVal !== requiredPin) {
            if (errEl) {
                errEl.innerText = pinVal
                    ? '🔒 رمز المتابعة غير صحيح — تأكد من الرمز المكون من 4 أرقام لدى الطالب.'
                    : '🔒 هذا الحساب محمي برمز متابعة خاص — أدخل رمز المتابعة المفعّل لدى الطالب في الخانة بالأسفل.';
                errEl.style.display = 'block';
            }
            document.getElementById('parentPinInput')?.focus();
            return;
        }

        localStorage.setItem('nibras_last_parent_student_id', String(student.id || idVal));
        const reportData = await loadParentFullData(student);
        activeParentReportData = reportData;
        renderParentReportView(reportData);
    } catch (e) {
        if (errEl) {
            errEl.innerText = 'حدث خطأ أثناء الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مجدداً.';
            errEl.style.display = 'block';
        }
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = 'عرض التقرير الأسبوعي للطالب 📊'; }
    }
};

function renderParentReportView(data) {
    const lookupBox = document.getElementById('parentLookupCard');
    const reportBox = document.getElementById('parentReportShell');
    if (lookupBox) lookupBox.style.display = 'none';
    if (reportBox) reportBox.style.display = 'block';

    const stu = data.student;
    const perf = computeParentPerformanceBadge(data);
    const quizCount = Array.isArray(stu.completedQuizzes) ? stu.completedQuizzes.length : 0;
    const recentQuizzes = Array.isArray(stu.recentQuizScores) ? stu.recentQuizScores.slice(0, 8) : [];
    const focusMins = Number(stu.focusTotalMinutes || 0);
    const focusSessions = Number(stu.focusSessionsCount || 0);
    const streak = Math.max(1, Number(stu.streak || 1));

    const gradedHw = data.assignmentRows.filter(r => r.sub && r.sub.status === 'graded');
    const submittedHw = data.assignmentRows.filter(r => r.sub);
    const activeMistakes = data.mistakeItems.filter(m => !m.mastered);
    const masteredMistakes = data.mistakeItems.filter(m => m.mastered);

    // Find weakest subject from mistake notebook
    const subjCounts = {};
    activeMistakes.forEach(m => {
        const s = m.subject || 'مادة عامة';
        subjCounts[s] = (subjCounts[s] || 0) + 1;
    });
    let weakSubj = '';
    let weakNum = 0;
    Object.keys(subjCounts).forEach(s => {
        if (subjCounts[s] > weakNum) { weakNum = subjCounts[s]; weakSubj = s; }
    });

    // 1. Header Card
    const headerEl = document.getElementById('parentReportHeader');
    if (headerEl) {
        headerEl.innerHTML =
            '<div class="pr-hero-top">' +
                '<div style="min-width:0; flex:1;">' +
                    '<span class="pr-perf-pill ' + perf.cls + '">' + perf.label + '</span>' +
                    '<h2 style="margin:7px 0 3px; font-size:21px; font-weight:900; color:#fff;">👨‍🎓 ' + escapeHtml(stu.name || 'طالب') + '</h2>' +
                    '<div style="font-size:12.5px; font-weight:700; opacity:0.92;">' +
                        '🎓 ' + escapeHtml(stu.grade || 'غير محدد') +
                        ' &nbsp;•&nbsp; ID: <span style="font-family:monospace; direction:ltr;">' + escapeHtml(stu.id || '') + '</span>' +
                        (stu.activeTitle ? (' &nbsp;•&nbsp; ' + escapeHtml(stu.activeTitle)) : '') +
                    '</div>' +
                '</div>' +
                '<div class="pr-rank-box">' +
                    '<div class="pr-rank-num">#' + data.rankInfo.rank + '</div>' +
                    '<div class="pr-rank-sub">من ' + data.rankInfo.total + ' في الصف</div>' +
                '</div>' +
            '</div>' +
            '<div class="pr-meta-strip">' +
                '<span>💎 الرصيد: <b>' + formatCompactPoints(stu.points || 0) + '</b></span>' +
                '<span>🔥 الالتزام: <b>' + streak + ' يوم</b></span>' +
                '<span>📅 آخر نشاط: <b>' + escapeHtml(stu.lastActiveDate || formatParentDateAr(Date.now())) + '</b></span>' +
            '</div>';
    }

    // 2. KPI Cards
    const kpiEl = document.getElementById('parentKpiGrid');
    if (kpiEl) {
        kpiEl.innerHTML =
            '<div class="pr-kpi-card">' +
                '<div class="pr-kpi-ico" style="background:var(--pink-light); color:var(--pink);">🧠</div>' +
                '<div class="pr-kpi-val">' + quizCount + '</div>' +
                '<div class="pr-kpi-lbl">اختبار مكتمل' + (perf.avgQuizPct !== null ? (' (متوسط ' + perf.avgQuizPct + '%)') : '') + '</div>' +
            '</div>' +
            '<div class="pr-kpi-card">' +
                '<div class="pr-kpi-ico" style="background:var(--primary-light); color:var(--primary);">📝</div>' +
                '<div class="pr-kpi-val">' + submittedHw.length + ' / ' + data.assignmentRows.length + '</div>' +
                '<div class="pr-kpi-lbl">واجبات مسلّمة' + (perf.avgHwPct !== null ? (' (معدل ' + perf.avgHwPct + '%)') : '') + '</div>' +
            '</div>' +
            '<div class="pr-kpi-card">' +
                '<div class="pr-kpi-ico" style="background:var(--purple-light); color:var(--purple);">🎧</div>' +
                '<div class="pr-kpi-val">' + focusMins + ' د</div>' +
                '<div class="pr-kpi-lbl">تركيز (' + focusSessions + ' جلسة)</div>' +
            '</div>' +
            '<div class="pr-kpi-card">' +
                '<div class="pr-kpi-ico" style="background:var(--danger-light); color:var(--danger);">📓</div>' +
                '<div class="pr-kpi-val">' + activeMistakes.length + '</div>' +
                '<div class="pr-kpi-lbl">أخطاء للمراجعة (أتقن ' + masteredMistakes.length + ')</div>' +
            '</div>';
    }

    // 3. Homework Section
    const hwEl = document.getElementById('parentHwSection');
    if (hwEl) {
        if (!data.assignmentRows.length) {
            hwEl.innerHTML = '<div class="pr-empty-note">لا توجد واجبات منزلية منشورة لصف الطالب حتى الآن.</div>';
        } else {
            hwEl.innerHTML = data.assignmentRows.map(({ hw, sub }) => {
                let badgeHtml = '<span class="bk-badge-rejected">❌ لم يُسلّم بعد</span>';
                if (sub && sub.status === 'graded') {
                    badgeHtml = '<span class="bk-badge-approved">✅ ' + Number(sub.score || 0) + ' / ' + Number(hw.maxScore || 20) + '</span>';
                } else if (sub) {
                    badgeHtml = '<span class="bk-badge-pending">📤 مُسلّم • بانتظار التصحيح</span>';
                }
                return '<div class="pr-list-row">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--text-dark);">' + escapeHtml(hw.title || '') + '</div>' +
                        '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted); margin-top:2px;">📘 ' + escapeHtml(hw.subject || '') + ' • 👨‍🏫 ' + escapeHtml(hw.teacherName || '') + '</div>' +
                        (sub && sub.feedback ? ('<div style="font-size:12px; font-weight:700; color:var(--success); margin-top:4px;">💬 ملاحظة الأستاذ: ' + escapeHtml(sub.feedback) + '</div>') : '') +
                    '</div>' +
                    '<div>' + badgeHtml + '</div>' +
                '</div>';
            }).join('');
        }
    }

    // 4. Quizzes Section
    const qzEl = document.getElementById('parentQuizzesSection');
    if (qzEl) {
        if (!recentQuizzes.length) {
            qzEl.innerHTML = '<div class="pr-empty-note">' +
                (quizCount > 0
                    ? ('أكمل الطالب <b>' + quizCount + '</b> اختباراً تفاعلياً مسبقاً. ستظهر تفاصيل الدرجات لكل اختبار جديد يؤديه الطالب هنا تلقائياً.')
                    : 'لم يؤدِّ الطالب أي اختبار تفاعلي بعد — شجّعه على تجربة أول اختبار لكسب الجواهر 💎!') +
            '</div>';
        } else {
            qzEl.innerHTML = recentQuizzes.map(q => {
                const pct = Number(q.percent || 0);
                const cls = pct >= 80 ? 'bk-badge-approved' : (pct >= 50 ? 'bk-badge-paid' : 'bk-badge-rejected');
                return '<div class="pr-list-row">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--text-dark);">' + escapeHtml(q.title || 'اختبار تفاعلي') + '</div>' +
                        '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted); margin-top:2px;">📘 ' + escapeHtml(q.subject || '') + (q.date ? (' • 📅 ' + escapeHtml(q.date)) : '') + '</div>' +
                    '</div>' +
                    '<span class="' + cls + '">' + Number(q.correct || 0) + '/' + Number(q.total || 0) + ' (' + pct + '%)</span>' +
                '</div>';
            }).join('');
        }
    }

    // 5. Mistake Insights & Live Classes Section
    const insEl = document.getElementById('parentInsightsSection');
    if (insEl) {
        let htmlParts = '';
        if (weakSubj) {
            htmlParts +=
                '<div class="pr-insight-banner is-warn">' +
                    '<b>🎯 توصية للمذاكرة:</b> أكثر مادة تكررت فيها أخطاء الطالب حالياً هي <b>' + escapeHtml(weakSubj) + '</b> (' + weakNum + ' أخطاء قيد المراجعة). يمكنه مراجعتها من <b>دفتر الأخطاء الذكي</b> بمساعدة المعلم الذكي.' +
                '</div>';
        } else {
            htmlParts +=
                '<div class="pr-insight-banner is-good">' +
                    '<b>✨ دفتر الأخطاء:</b> ' + (masteredMistakes.length > 0
                        ? ('أداء رائع! تغلّب الطالب على <b>' + masteredMistakes.length + '</b> أخطاء سابقة ولم تتبقَّ عليه أخطاء متراكمة.')
                        : 'لا توجد أخطاء متراكمة مسجّلة على الطالب حالياً.') +
                '</div>';
        }

        if (data.liveRows.length) {
            htmlParts += '<div style="margin-top:10px; font-size:12.5px; font-weight:900; color:var(--text-muted); margin-bottom:6px;">🎥 الحصص المباشرة والحجز لصف الطالب:</div>';
            htmlParts += data.liveRows.map(({ room, payDoc }) => {
                let stBadge = room.isPaid
                    ? (payDoc && payDoc.status === 'approved'
                        ? '<span class="bk-badge-approved">✅ مقعد مؤكد (بنكك)</span>'
                        : (payDoc && payDoc.status === 'pending'
                            ? '<span class="bk-badge-pending">⏳ قيد مراجعة بنكك</span>'
                            : '<span class="bk-badge-paid">💳 ' + Number(room.price || 0).toLocaleString('en-US') + ' ج.س</span>'))
                    : '<span class="bk-badge-free">🆓 حصة مجانية</span>';
                return '<div class="pr-list-row">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div style="font-size:13px; font-weight:900; color:var(--text-dark);">' + (room.isLive ? '🔴 ' : '📅 ') + escapeHtml(room.title || 'حصة مباشرة') + '</div>' +
                        '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">👨‍🏫 ' + escapeHtml(room.teacherName || '') + ' • 📘 ' + escapeHtml(room.subject || '') + '</div>' +
                    '</div>' +
                    stBadge +
                '</div>';
            }).join('');
        }
        insEl.innerHTML = htmlParts;
    }

    const footTime = document.getElementById('parentReportTimestamp');
    if (footTime) {
        footTime.innerText = 'تم تحديث التقرير لحظياً بتاريخ ' + new Date().toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    }
}

window.refreshActiveParentReport = function() {
    if (!activeParentReportData || !activeParentReportData.student) return;
    const idInp = document.getElementById('parentStudentIdInput');
    if (idInp) idInp.value = activeParentReportData.student.id || '';
    window.fetchParentStudentReport();
};

window.shareParentReportWhatsApp = function() {
    if (!activeParentReportData || !activeParentReportData.student) return;
    const d = activeParentReportData;
    const stu = d.student;
    const quizCount = Array.isArray(stu.completedQuizzes) ? stu.completedQuizzes.length : 0;
    const gradedHw = d.assignmentRows.filter(r => r.sub && r.sub.status === 'graded').length;
    const msg =
        '📊 تقرير المتابعة الأكاديمية — منصة نبراس المعرفة\n' +
        '👨‍🎓 الطالب: ' + (stu.name || '') + '\n' +
        '🎓 الصف: ' + (stu.grade || '') + '\n' +
        '🏆 الترتيب بالصف: #' + d.rankInfo.rank + ' من ' + d.rankInfo.total + '\n' +
        '💎 الجواهر: ' + (stu.points || 0) + ' • 🔥 الالتزام: ' + (stu.streak || 1) + ' يوم\n' +
        '🧠 الاختبارات المكتملة: ' + quizCount + '\n' +
        '📝 الواجبات المصحّحة: ' + gradedHw + ' من ' + d.assignmentRows.length + '\n' +
        '🎧 دقائق التركيز: ' + Number(stu.focusTotalMinutes || 0) + ' دقيقة\n' +
        '🔗 رابط المتابعة المباشرة:\n' + getParentShareUrl(stu.id, false, '');
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
};

window.printParentReport = function() {
    window.print();
};

// =========================================================================
// Student Side: Parent Follow-Up Share & Privacy PIN Modal
// =========================================================================
window.openParentShareModal = function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const pin = String(currentLoggedInUser.parentPin || '').trim();
    const idEl = document.getElementById('psStudentIdDisplay');
    const pinInp = document.getElementById('psPinInput');
    const linkInp = document.getElementById('psShareLinkInput');
    const badgeEl = document.getElementById('psPinStatusBadge');

    if (idEl) idEl.innerText = currentLoggedInUser.id || '';
    if (pinInp) pinInp.value = pin;
    if (linkInp) linkInp.value = getParentShareUrl(currentLoggedInUser.id, false, '');
    if (badgeEl) {
        badgeEl.className = pin ? 'bk-badge-approved' : 'bk-badge-open';
        badgeEl.innerText = pin ? ('🔒 محمي برمز: ' + pin) : '🔓 مفتوح بالمعرف الأكاديمي فقط';
    }

    const m = document.getElementById('parentShareModal');
    if (m) {
        m.style.display = 'flex';
        setTimeout(() => m.classList.add('active'), 10);
    }
};

window.closeParentShareModal = function() {
    const m = document.getElementById('parentShareModal');
    if (!m) return;
    m.classList.remove('active');
    setTimeout(() => m.style.display = 'none', 260);
};

window.saveStudentParentPin = async function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const raw = (document.getElementById('psPinInput')?.value || '').trim();
    if (raw && !/^\d{4,6}$/.test(raw)) {
        return window.showToast('رمز المتابعة يجب أن يكون من 4 إلى 6 أرقام فقط (أو اتركه فارغاً لإلغائه).', 'warning');
    }
    try {
        await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
            parentPin: raw
        });
        currentLoggedInUser.parentPin = raw;
        const badgeEl = document.getElementById('psPinStatusBadge');
        if (badgeEl) {
            badgeEl.className = raw ? 'bk-badge-approved' : 'bk-badge-open';
            badgeEl.innerText = raw ? ('🔒 محمي برمز: ' + raw) : '🔓 مفتوح بالمعرف الأكاديمي فقط';
        }
        window.showToast(raw ? '🔒 تم تفعيل رمز حماية متابعة ولي الأمر بنجاح!' : '🔓 تم إلغاء الرمز (المتابعة بالمعرف فقط).', 'success');
    } catch (e) {
        window.showToast('تعذر حفظ الرمز الآن، تأكد من الاتصال بالإنترنت.', 'error');
    }
};

window.copyParentShareLink = function() {
    const val = document.getElementById('psShareLinkInput')?.value || '';
    if (!val) return;
    if (typeof window.copyTextWithToast === 'function') {
        window.copyTextWithToast(val, '📋 تم نسخ رابط متابعة ولي الأمر!');
    } else if (navigator.clipboard) {
        navigator.clipboard.writeText(val).then(() => window.showToast('📋 تم نسخ رابط متابعة ولي الأمر!', 'success'));
    }
};

window.sendParentLinkWhatsApp = function() {
    if (!currentLoggedInUser) return;
    const pin = String(currentLoggedInUser.parentPin || '').trim();
    const url = getParentShareUrl(currentLoggedInUser.id, false, '');
    const msg =
        '👨‍👩‍👧 السلام عليكم، يمكنك متابعة مستواي الدراسي ودرجات واجباتي واختباراتي في منصة نبراس المعرفة مباشرة بدون إنشاء حساب:\n' +
        '🔗 الرابط المباشر:\n' + url + '\n' +
        '🆔 المعرف الأكاديمي: ' + (currentLoggedInUser.id || '') +
        (pin ? ('\n🔒 رمز المتابعة السري: ' + pin) : '');
    window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
};

window.previewMyParentReport = function() {
    if (!currentLoggedInUser) return;
    const sid = currentLoggedInUser.id || '';
    const pin = String(currentLoggedInUser.parentPin || '').trim();
    window.closeParentShareModal();
    window.openParentPortal(sid, pin, true);
};
