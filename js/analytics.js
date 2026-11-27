// Nibras Al-Maarefah — Admin & Teacher Visual Analytics Dashboards (Canvas Charts) (V37)
import {
    db,
    appData,
    currentLoggedInUser,
    escapeHtml,
    formatCompactPoints,
    collection,
    getDocs
} from './core.js';

function drawHorizontalBarChart(canvasId, rows, accentPalette) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const displayW = Math.max(280, canvas.parentElement ? canvas.parentElement.clientWidth - 20 : 420);
    const rowH = 38;
    const padTop = 14;
    const padBot = 14;
    const displayH = Math.max(120, padTop + padBot + rows.length * rowH);

    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);
    canvas.style.width = displayW + 'px';
    canvas.style.height = displayH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = document.body.classList.contains('dark-mode');
    const textCol = isDark ? '#f1f5f9' : '#0f172a';
    const mutedCol = isDark ? '#94a3b8' : '#475569';
    const trackCol = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.08)';

    ctx.clearRect(0, 0, displayW, displayH);

    if (!rows.length) {
        ctx.fillStyle = mutedCol;
        ctx.font = '700 13px Tajawal, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('لا توجد بيانات كافية للرسم البياني حالياً', displayW / 2, displayH / 2);
        return;
    }

    const maxVal = Math.max(1, ...rows.map(r => Number(r.value) || 0));
    const colors = accentPalette || ['#2563eb', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

    rows.forEach((row, idx) => {
        const y = padTop + idx * rowH;
        const val = Number(row.value) || 0;
        const ratio = val / maxVal;

        // Label (top-right) & Value (top-left)
        ctx.font = '800 12px Tajawal, sans-serif';
        ctx.fillStyle = textCol;
        ctx.textAlign = 'right';
        ctx.fillText(String(row.label || '').slice(0, 28), displayW - 4, y + 11);

        ctx.fillStyle = colors[idx % colors.length];
        ctx.textAlign = 'left';
        ctx.fillText(String(row.valueText || val), 4, y + 11);

        // Bar track
        const barY = y + 18;
        const barH = 11;
        const barW = displayW - 8;
        ctx.fillStyle = trackCol;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(4, barY, barW, barH, 6) : ctx.fillRect(4, barY, barW, barH);
        ctx.fill();

        // Filled bar (grows from right to left for RTL feel)
        const fillW = Math.max(val > 0 ? 8 : 0, barW * ratio);
        ctx.fillStyle = colors[idx % colors.length];
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(4 + (barW - fillW), barY, fillW, barH, 6) : ctx.fillRect(4 + (barW - fillW), barY, fillW, barH);
        ctx.fill();
    });
}

// =========================================================================
// 1. ADMIN ANALYTICS RADAR (#admin-analytics-view)
// =========================================================================
window.renderAdminAnalytics = function() {
    const users = appData.users || [];
    const students = users.filter(u => u.role === 'student');
    const teachers = users.filter(u => u.role === 'teacher');
    const hashedCount = users.filter(u => (typeof u.passHash === 'string' && u.passHash.indexOf('sha256:') === 0) || (typeof u.pass === 'string' && u.pass.indexOf('sha256:') === 0)).length;
    const totalGems = students.reduce((acc, s) => acc + Number(s.points || 0), 0);
    const totalQuizzesDone = students.reduce((acc, s) => acc + (Array.isArray(s.completedQuizzes) ? s.completedQuizzes.length : 0), 0);
    const totalFocusMins = students.reduce((acc, s) => acc + Number(s.focusTotalMinutes || 0), 0);

    const kpiEl = document.getElementById('admAnalyticsKpis');
    if (kpiEl) {
        kpiEl.innerHTML =
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--primary-light); color:var(--primary);">👨‍🎓</div><div class="pr-kpi-val">' + students.length + '</div><div class="pr-kpi-lbl">إجمالي الطلاب (' + teachers.length + ' معلم)</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--secondary-light); color:var(--secondary-dark);">💎</div><div class="pr-kpi-val">' + formatCompactPoints(totalGems) + '</div><div class="pr-kpi-lbl">إجمالي الجواهر المكتسبة</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--pink-light); color:var(--pink);">🧠</div><div class="pr-kpi-val">' + totalQuizzesDone + '</div><div class="pr-kpi-lbl">اختبار مكتمل • ' + totalFocusMins + ' د تركيز</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--success-light); color:var(--success);">🔒</div><div class="pr-kpi-val">' + hashedCount + ' / ' + users.length + '</div><div class="pr-kpi-lbl">حسابات مشفّرة SHA-256</div></div>';
    }

    // Grade Distribution Chart
    const gradeCounts = {};
    students.forEach(s => {
        const g = s.grade || 'غير محدد';
        gradeCounts[g] = (gradeCounts[g] || 0) + 1;
    });
    const gradeRows = Object.keys(gradeCounts)
        .map(g => ({ label: g, value: gradeCounts[g], valueText: gradeCounts[g] + ' طالب' }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8);
    drawHorizontalBarChart('admGradeChartCanvas', gradeRows);

    // Content Distribution Chart
    const contentRows = [
        { label: '📚 الكتب والمذكرات', value: (appData.books || []).length, valueText: String((appData.books || []).length) },
        { label: '🧠 الاختبارات التفاعلية', value: (appData.quizzes || []).length, valueText: String((appData.quizzes || []).length) },
        { label: '🗂️ حزم البطاقات 3D', value: (appData.flashcards || []).length, valueText: String((appData.flashcards || []).length) },
        { label: '📝 الواجبات المنزلية', value: (appData.assignments || []).length, valueText: String((appData.assignments || []).length) },
        { label: '🎓 الباقات والدورات', value: (appData.courseBundles || []).length, valueText: String((appData.courseBundles || []).length) },
        { label: '🎥 الحصص المباشرة', value: (appData.liveClasses || []).length, valueText: String((appData.liveClasses || []).length) }
    ];
    drawHorizontalBarChart('admContentChartCanvas', contentRows, ['#2563eb', '#ec4899', '#06b6d4', '#0284c7', '#f59e0b', '#ef4444']);

    // Top 6 Active Students
    const topList = document.getElementById('admTopStudentsList');
    if (topList) {
        const top = students.slice().sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0)).slice(0, 6);
        if (!top.length) {
            topList.innerHTML = '<div class="pr-empty-note">لا يوجد طلاب مسجلون بعد.</div>';
        } else {
            topList.innerHTML = top.map((s, idx) =>
                '<div class="pr-list-row">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--text-dark);">#' + (idx + 1) + ' ' + escapeHtml(s.name || '') + '</div>' +
                        '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">🎓 ' + escapeHtml(s.grade || '') + ' • 🔥 ' + (s.streak || 1) + ' يوم • ✅ ' + (Array.isArray(s.completedQuizzes) ? s.completedQuizzes.length : 0) + ' اختبار</div>' +
                    '</div>' +
                    '<span class="bk-badge-paid">💎 ' + formatCompactPoints(s.points || 0) + '</span>' +
                '</div>'
            ).join('');
        }
    }
};

// =========================================================================
// 2. TEACHER ANALYTICS & BANKAK FINANCIAL RADAR (#tch-analytics-view)
// =========================================================================
window.renderTeacherAnalytics = async function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const myId = String(currentLoggedInUser.id || '');

    const myBundles = (appData.courseBundles || []).filter(c => c.teacherId === myId);
    const myHw = (appData.assignments || []).filter(a => a.teacherId === myId);
    const myQuizzes = (appData.quizzes || []).filter(q => q.createdBy === myId);
    const myFiles = (appData.books || []).filter(b => b.uploadedBy === myId);
    const myRoom = (appData.liveClasses || []).find(r => r.docId === myId || r.teacherId === myId);

    // Fetch live-class approved payments from Firestore for accurate Bankak revenue
    let liveApprovedCount = 0;
    let liveRevenueSdg = 0;
    let livePendingCount = 0;
    if (myRoom && myRoom.isPaid) {
        try {
            const pSnap = await getDocs(collection(db, "live_classes", myRoom.docId, "payments"));
            pSnap.docs.forEach(d => {
                const pd = d.data();
                if (pd.status === 'approved') {
                    liveApprovedCount++;
                    liveRevenueSdg += Number(pd.amount || myRoom.price || 0);
                } else if (pd.status === 'pending') {
                    livePendingCount++;
                }
            });
        } catch (e) {}
    }

    const bundleStudents = myBundles.reduce((acc, c) => acc + Number(c.enrolledCount || 0), 0);
    const bundleRevenueSdg = myBundles.reduce((acc, c) => acc + (c.isPaid ? (Number(c.price || 0) * Number(c.enrolledCount || 0)) : 0), 0);
    const totalRevenueSdg = liveRevenueSdg + bundleRevenueSdg;
    const totalHwSubs = myHw.reduce((acc, a) => acc + Number(a.submissionsCount || 0), 0);

    const kpiEl = document.getElementById('tchAnalyticsKpis');
    if (kpiEl) {
        kpiEl.innerHTML =
            '<div class="pr-kpi-card" style="border-color:rgba(245,158,11,0.5); background:var(--secondary-light);"><div class="pr-kpi-ico" style="background:rgba(245,158,11,0.2); color:var(--secondary-dark);">💳</div><div class="pr-kpi-val" style="color:var(--secondary-dark);">' + totalRevenueSdg.toLocaleString('en-US') + '</div><div class="pr-kpi-lbl">إجمالي إيرادات بنكك (ج.س)</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--success-light); color:var(--success);">👥</div><div class="pr-kpi-val">' + (liveApprovedCount + bundleStudents) + '</div><div class="pr-kpi-lbl">طلاب مدفوعون' + (livePendingCount ? (' (' + livePendingCount + ' قيد المراجعة)') : '') + '</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--primary-light); color:var(--primary);">📝</div><div class="pr-kpi-val">' + totalHwSubs + '</div><div class="pr-kpi-lbl">تسليم واجب (' + myHw.length + ' واجب)</div></div>' +
            '<div class="pr-kpi-card"><div class="pr-kpi-ico" style="background:var(--pink-light); color:var(--pink);">📚</div><div class="pr-kpi-val">' + (myFiles.length + myQuizzes.length) + '</div><div class="pr-kpi-lbl">' + myFiles.length + ' ملف • ' + myQuizzes.length + ' اختبار</div></div>';
    }

    // Revenue Breakdown Chart
    const revRows = [
        { label: '🎥 الحصص المباشرة (بنكك)', value: liveRevenueSdg, valueText: liveRevenueSdg.toLocaleString('en-US') + ' ج.س' },
        { label: '🎓 الباقات والدورات (بنكك)', value: bundleRevenueSdg, valueText: bundleRevenueSdg.toLocaleString('en-US') + ' ج.س' }
    ];
    drawHorizontalBarChart('tchRevenueChartCanvas', revRows, ['#ef4444', '#f59e0b']);

    // Activity Breakdown Chart
    const actRows = [
        { label: '📝 تسليمات الواجبات', value: totalHwSubs, valueText: String(totalHwSubs) },
        { label: '🎓 مشتركو الباقات', value: bundleStudents, valueText: String(bundleStudents) },
        { label: '🎥 مقبولون بالحصص', value: liveApprovedCount, valueText: String(liveApprovedCount) },
        { label: '🧠 اختباراتك المنشورة', value: myQuizzes.length, valueText: String(myQuizzes.length) },
        { label: '📚 ملفاتك ومذكراتك', value: myFiles.length, valueText: String(myFiles.length) }
    ];
    drawHorizontalBarChart('tchActivityChartCanvas', actRows, ['#0284c7', '#10b981', '#ef4444', '#ec4899', '#8b5cf6']);
};
