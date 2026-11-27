// Nibras Al-Maarefah — Teacher Homework Assignments & Student Submissions Module (V32)
import {
    db,
    appData,
    currentLoggedInUser,
    gradeNames,
    reverseGradeNames,
    escapeHtml,
    triggerPushNotification,
    collection,
    doc,
    addDoc,
    setDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    orderBy,
    increment
} from './core.js';

let activeTeacherAssignmentId = null;
let unsubTeacherSubs = null;
let teacherCurrentSubs = [];

let activeStudentAssignmentId = null;
let stuHwSelectedPhotoDataUrl = '';
let stuHwSelectedPhotoKb = 0;
let studentMySubCache = {}; // { [assignmentId]: submissionDoc }

function formatDueDateAr(isoStr) {
    const raw = String(isoStr || '').trim();
    if (!raw) return 'غير محدد';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    try {
        return d.toLocaleString('ar-EG', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (e) {
        return raw.replace('T', ' ');
    }
}

function isPastDue(isoStr) {
    if (!isoStr) return false;
    const t = new Date(isoStr).getTime();
    return !isNaN(t) && Date.now() > t;
}

function compressHomeworkPhoto(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read_error'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('img_error'));
            img.onload = () => {
                const maxDim = 1080;
                let w = img.width || 900;
                let h = img.height || 900;
                if (w > maxDim || h > maxDim) {
                    const ratio = Math.min(maxDim / w, maxDim / h);
                    w = Math.round(w * ratio);
                    h = Math.round(h * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                let dataUrl = canvas.toDataURL('image/jpeg', 0.68);
                if (dataUrl.length > 350000) {
                    dataUrl = canvas.toDataURL('image/jpeg', 0.48);
                }
                const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
                resolve({ dataUrl, kb });
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// ---------- Real-Time Update Hook ----------
function onAssignmentsUpdated() {
    if (!currentLoggedInUser) return;
    if (currentLoggedInUser.role === 'teacher') {
        updateTeacherAssignmentBadges();
        if (document.getElementById('tch-assignments-view')?.classList.contains('active')) {
            renderTeacherAssignments();
        }
    } else if (currentLoggedInUser.role === 'student') {
        updateStudentAssignmentBadges();
        if (document.getElementById('student-assignments-view')?.classList.contains('active')) {
            renderStudentAssignments();
        }
    }
}

function updateTeacherAssignmentBadges() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const myId = String(currentLoggedInUser.id || '');
    const myList = (appData.assignments || []).filter(a => a.teacherId === myId);
    const chip = document.getElementById('tchHwTileChip');
    if (chip) chip.innerText = myList.length + ' واجب';
}

function updateStudentAssignmentBadges() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
    const myGradeCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const gradeList = (appData.assignments || []).filter(a => !a.grade || a.grade === myGradeCode);
    const pill = document.getElementById('stuQuickHwPill');
    if (pill) {
        pill.innerText = gradeList.length > 0 ? ('📝 واجباتي (' + gradeList.length + ')') : '📝 واجباتي';
    }
    const tileChip = document.getElementById('stuHwTileChip');
    if (tileChip) {
        tileChip.innerText = gradeList.length > 0 ? (gradeList.length + ' واجب') : 'تصحيح فوري';
    }
}

// =========================================================================
// TEACHER SIDE: Create, List, Review & Grade Homework Assignments
// =========================================================================
window.renderTeacherAssignments = function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const myId = String(currentLoggedInUser.id || '');
    const subjInp = document.getElementById('tchHwSubject');
    if (subjInp && !subjInp.value) subjInp.value = currentLoggedInUser.subject || '';
    const gradeSel = document.getElementById('tchHwGrade');
    if (gradeSel && currentLoggedInUser.gradeCode && !gradeSel.dataset.touched) {
        gradeSel.value = currentLoggedInUser.gradeCode;
    }

    const myList = (appData.assignments || []).filter(a => a.teacherId === myId);
    const countLbl = document.getElementById('tchHwCountLabel');
    if (countLbl) countLbl.innerText = myList.length + ' واجب';

    const listEl = document.getElementById('tchAssignmentsList');
    if (!listEl) return;

    if (!myList.length) {
        listEl.innerHTML = '<div class="adm-panel" style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700;">لم تنشر أي واجبات منزلية لطلابك بعد — استخدم النموذج بالأعلى لنشر أول واجب 📝</div>';
        return;
    }

    listEl.innerHTML = myList.map(a => {
        const gName = gradeNames[a.grade] || a.grade || '';
        const dueTxt = formatDueDateAr(a.dueAt);
        const expired = isPastDue(a.dueAt);
        const subsCount = Number(a.submissionsCount || 0);
        return '<div class="item-card" style="padding:16px; border-right-color:#0284c7;">' +
            '<div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(a.subject || '') + '</span>' +
                    '<span class="' + (expired ? 'bk-badge-rejected' : 'bk-badge-time') + '">⏳ ' + escapeHtml(dueTxt) + '</span>' +
                '</div>' +
                '<h4 style="font-size:15.5px; font-weight:900; margin-bottom:5px; color:var(--text-dark);">' + escapeHtml(a.title || '') + '</h4>' +
                '<div style="font-size:12px; color:var(--text-muted); font-weight:700; margin-bottom:6px;">🎓 ' + escapeHtml(gName) + ' • 🎯 الدرجة: ' + Number(a.maxScore || 20) + ' • 💎 +' + Number(a.rewardGems || 15) + '</div>' +
                '<p style="font-size:12.5px; color:var(--text-dark); line-height:1.55; opacity:0.9;">' + escapeHtml((a.instructions || '').slice(0, 140)) + ((a.instructions || '').length > 140 ? '...' : '') + '</p>' +
            '</div>' +
            '<div style="display:flex; gap:7px; margin-top:12px; flex-wrap:wrap;">' +
                '<button type="button" class="tch-mini-btn primary" style="flex:1; justify-content:center;" onclick="openTeacherHwSubmissions(\'' + escapeHtml(a.docId) + '\')">📥 تسليمات الطلاب (' + subsCount + ')</button>' +
                '<button type="button" class="tch-mini-btn danger" onclick="deleteTeacherAssignment(\'' + escapeHtml(a.docId) + '\')">🗑️</button>' +
            '</div>' +
        '</div>';
    }).join('');
};

window.teacherPublishAssignment = async function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const title = (document.getElementById('tchHwTitle')?.value || '').trim();
    const subject = (document.getElementById('tchHwSubject')?.value || currentLoggedInUser.subject || '').trim();
    const grade = document.getElementById('tchHwGrade')?.value || currentLoggedInUser.gradeCode || 's3_sci';
    const dueAt = (document.getElementById('tchHwDueAt')?.value || '').trim();
    const maxScore = Math.max(1, Math.min(100, Number(document.getElementById('tchHwMaxScore')?.value || 20)));
    const rewardGems = Math.max(0, Math.min(100, Number(document.getElementById('tchHwGems')?.value || 15)));
    const instructions = (document.getElementById('tchHwInstructions')?.value || '').trim();

    if (!title || !instructions) {
        return window.showToast('اكتب عنوان الواجب وتفاصيل الأسئلة أولاً.', 'warning');
    }

    const btn = document.getElementById('tchPublishHwBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'جاري النشر... ⏳'; }

    try {
        await addDoc(collection(db, "assignments"), {
            teacherId: String(currentLoggedInUser.id),
            teacherName: currentLoggedInUser.name || 'الأستاذ',
            title: title,
            subject: subject || 'مادة دراسية',
            grade: grade,
            dueAt: dueAt,
            maxScore: maxScore,
            rewardGems: rewardGems,
            instructions: instructions,
            submissionsCount: 0,
            createdAt: Date.now()
        });

        document.getElementById('tchHwTitle').value = '';
        document.getElementById('tchHwInstructions').value = '';
        window.showToast('✅ تم نشر الواجب بنجاح وإشعار طلاب الصف!', 'success');

        triggerPushNotification({
            targetRole: 'all_students',
            title: '📝 واجب جديد: ' + title,
            body: 'أ. ' + (currentLoggedInUser.name || '') + ' نشر واجباً في ' + subject + ' (' + (gradeNames[grade] || grade) + ') — المكافأة +' + rewardGems + ' 💎',
            url: '/'
        });
    } catch (e) {
        window.showToast('حدث خطأ أثناء نشر الواجب.', 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = '🚀 نشر الواجب وإشعار الطلاب'; }
    }
};

window.deleteTeacherAssignment = async function(hwId) {
    if (!confirm('هل تريد حذف هذا الواجب وجميع تسليماته؟')) return;
    try {
        const subsSnap = await getDocs(collection(db, "assignments", hwId, "submissions"));
        for (const d of subsSnap.docs) {
            await deleteDoc(d.ref);
        }
        await deleteDoc(doc(db, "assignments", hwId));
        if (activeTeacherAssignmentId === hwId) closeTeacherHwSubmissions();
        window.showToast('تم حذف الواجب بنجاح 🗑️', 'warning');
    } catch (e) {
        window.showToast('تعذر حذف الواجب الآن.', 'error');
    }
};

window.openTeacherHwSubmissions = function(hwId) {
    const hw = (appData.assignments || []).find(a => a.docId === hwId);
    if (!hw) return;
    activeTeacherAssignmentId = hwId;

    if (unsubTeacherSubs) { unsubTeacherSubs(); unsubTeacherSubs = null; }
    const panel = document.getElementById('tchHwSubmissionsPanel');
    const titleEl = document.getElementById('tchHwSubsTitle');
    if (titleEl) titleEl.innerText = '📥 تسليمات واجب: ' + (hw.title || '') + ' (الدرجة العظمى: ' + (hw.maxScore || 20) + ')';
    if (panel) {
        panel.style.display = 'block';
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    unsubTeacherSubs = onSnapshot(query(collection(db, "assignments", hwId, "submissions"), orderBy("submittedAt", "desc")), (snap) => {
        teacherCurrentSubs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTeacherHwSubmissionsList(hw);
    }, (err) => console.warn("hw submissions listener:", err));
};

window.closeTeacherHwSubmissions = function() {
    if (unsubTeacherSubs) { unsubTeacherSubs(); unsubTeacherSubs = null; }
    activeTeacherAssignmentId = null;
    teacherCurrentSubs = [];
    const panel = document.getElementById('tchHwSubmissionsPanel');
    if (panel) panel.style.display = 'none';
};

function renderTeacherHwSubmissionsList(hw) {
    const wrap = document.getElementById('tchHwSubsList');
    if (!wrap) return;
    if (!teacherCurrentSubs.length) {
        wrap.innerHTML = '<div style="text-align:center; padding:22px 10px; color:var(--text-muted); font-weight:700; font-size:13px;">لم يسلّم أي طالب هذا الواجب حتى الآن.</div>';
        return;
    }

    const maxSc = Number(hw.maxScore || 20);
    const gemsVal = Number(hw.rewardGems || 15);
    wrap.innerHTML = teacherCurrentSubs.map(sub => {
        const isGraded = sub.status === 'graded';
        const safeStuId = escapeHtml(sub.id);
        return '<div class="hw-sub-card' + (isGraded ? ' is-graded' : '') + '">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                '<span style="font-size:14px; font-weight:900; color:var(--text-dark);">👨‍🎓 ' + escapeHtml(sub.studentName || sub.id) + '</span>' +
                (isGraded
                    ? '<span class="bk-badge-approved">✅ مُصحّح • ' + Number(sub.score || 0) + ' / ' + maxSc + '</span>'
                    : '<span class="bk-badge-pending">⏳ بانتظار التصحيح</span>') +
            '</div>' +
            '<div style="font-size:11.5px; color:var(--text-muted); font-weight:700;">🎓 ' + escapeHtml(sub.studentGrade || '') + ' • 🕒 ' + escapeHtml(sub.submittedTimeStr || '') + '</div>' +
            (sub.answerText ? '<div class="hw-ans-box">' + escapeHtml(sub.answerText) + '</div>' : '') +
            (sub.photoDataUrl ? '<img src="' + sub.photoDataUrl + '" alt="حل الطالب" class="bk-receipt-thumb" style="max-height:190px;" onclick="openAiImageLightbox(this.src)" title="اضغط لتكبير صورة الحل">' : '') +
            '<div class="hw-grade-row">' +
                '<input type="number" id="hwScore_' + safeStuId + '" class="tch-input" style="max-width:110px;" min="0" max="' + maxSc + '" value="' + (isGraded ? Number(sub.score || 0) : maxSc) + '" placeholder="الدرجة">' +
                '<input type="text" id="hwFb_' + safeStuId + '" class="tch-input" style="flex:1; min-width:160px;" value="' + escapeHtml(sub.feedback || '') + '" placeholder="ملاحظة تشجيعية أو تصحيح للطالب...">' +
                '<button type="button" class="tch-mini-btn success" style="padding:9px 13px;" onclick="teacherGradeHomework(\'' + safeStuId + '\')">' +
                    (isGraded ? '💾 تحديث الدرجة' : ('✅ اعتماد ومنح +' + gemsVal + ' 💎')) +
                '</button>' +
            '</div>' +
        '</div>';
    }).join('');
}

window.teacherGradeHomework = async function(studentId) {
    if (!activeTeacherAssignmentId || !currentLoggedInUser) return;
    const hw = (appData.assignments || []).find(a => a.docId === activeTeacherAssignmentId);
    if (!hw) return;

    const maxSc = Number(hw.maxScore || 20);
    const scoreVal = Math.max(0, Math.min(maxSc, Number(document.getElementById('hwScore_' + studentId)?.value || 0)));
    const feedback = (document.getElementById('hwFb_' + studentId)?.value || '').trim();
    const existing = teacherCurrentSubs.find(s => s.id === studentId);
    const alreadyRewarded = Boolean(existing && existing.gemsAwarded);
    const rewardGems = Number(hw.rewardGems || 15);

    try {
        await setDoc(doc(db, "assignments", activeTeacherAssignmentId, "submissions", studentId), {
            status: 'graded',
            score: scoreVal,
            maxScore: maxSc,
            feedback: feedback,
            gradedBy: currentLoggedInUser.name || 'الأستاذ',
            gradedAt: Date.now(),
            gemsAwarded: true
        }, { merge: true });

        if (!alreadyRewarded && rewardGems > 0) {
            const stuUser = (appData.users || []).find(u => String(u.id) === String(studentId));
            const targetDocId = stuUser ? (stuUser.docId || stuUser.id) : studentId;
            await updateDoc(doc(db, "users", targetDocId), {
                points: increment(rewardGems)
            }).catch(() => {});
        }

        window.showToast('✅ تم اعتماد الدرجة (' + scoreVal + '/' + maxSc + ')' + (!alreadyRewarded && rewardGems > 0 ? (' ومنح +' + rewardGems + ' 💎 للطالب!') : '!'), 'success');

        triggerPushNotification({
            targetRole: 'student',
            studentId: studentId,
            title: '✅ تم تصحيح واجبك: ' + (hw.title || ''),
            body: 'حصلت على ' + scoreVal + ' من ' + maxSc + (feedback ? (' • ملاحظة الأستاذ: ' + feedback) : ''),
            url: '/'
        });
    } catch (e) {
        window.showToast('حدث خطأ أثناء حفظ التصحيح.', 'error');
    }
};

// =========================================================================
// STUDENT SIDE: View Grade Assignments, Submit Photo/Text & Check Grade
// =========================================================================
window.openStudentAssignments = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('student-assignments-view');
    }
    renderStudentAssignments();
};

async function fetchMySubmissionsForGrade(gradeAssignments) {
    if (!currentLoggedInUser) return;
    const myId = String(currentLoggedInUser.id || '');
    await Promise.all(gradeAssignments.map(async (hw) => {
        try {
            const snap = await getDocs(query(collection(db, "assignments", hw.docId, "submissions")));
            const found = snap.docs.find(d => d.id === myId);
            if (found) studentMySubCache[hw.docId] = { id: found.id, ...found.data() };
            else delete studentMySubCache[hw.docId];
        } catch (e) {}
    }));
}

window.renderStudentAssignments = async function() {
    if (!currentLoggedInUser) return;
    const myGradeCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const gradeList = (appData.assignments || []).filter(a => !a.grade || a.grade === myGradeCode);

    const listEl = document.getElementById('stuAssignmentsList');
    if (!listEl) return;

    if (!gradeList.length) {
        listEl.innerHTML =
            '<div class="adm-panel" style="text-align:center; padding:34px 18px;">' +
                '<div style="font-size:48px; margin-bottom:10px;">📝</div>' +
                '<h4 style="font-size:17px; font-weight:900; margin-bottom:6px;">لا توجد واجبات منزلية لصفك حالياً</h4>' +
                '<p style="font-size:13px; color:var(--text-muted); font-weight:700;">فور نشر أي معلم لواجب جديد لصفك، سيظهر هنا لتسليم حلك بالصورة أو الكتابة وكسب جواهر تشجيعية 💎</p>' +
            '</div>';
        return;
    }

    await fetchMySubmissionsForGrade(gradeList);

    listEl.innerHTML = gradeList.map(hw => {
        const sub = studentMySubCache[hw.docId] || null;
        const expired = isPastDue(hw.dueAt);
        const dueTxt = formatDueDateAr(hw.dueAt);
        let statusBadge = '<span class="bk-badge-paid">⏳ مطلوب تسليمه</span>';
        if (sub && sub.status === 'graded') {
            statusBadge = '<span class="bk-badge-approved">✅ الدرجة: ' + Number(sub.score || 0) + ' / ' + Number(hw.maxScore || 20) + '</span>';
        } else if (sub) {
            statusBadge = '<span class="bk-badge-pending">📤 تم التسليم • بانتظار التصحيح</span>';
        } else if (expired) {
            statusBadge = '<span class="bk-badge-rejected">⏰ انتهى الموعد</span>';
        }

        const feedbackBox = (sub && sub.status === 'graded')
            ? '<div class="hw-feedback-box">' +
                '<div><b>🏆 نتيجتك:</b> ' + Number(sub.score || 0) + ' من ' + Number(hw.maxScore || 20) + ' &nbsp;•&nbsp; <b>💎 +' + Number(hw.rewardGems || 15) + '</b></div>' +
                (sub.feedback ? '<div style="margin-top:4px;"><b>💬 ملاحظة الأستاذ:</b> ' + escapeHtml(sub.feedback) + '</div>' : '') +
              '</div>'
            : '';

        const btnText = sub
            ? (sub.status === 'graded' ? '👁️ عرض تسليمي' : '✏️ تعديل التسليم')
            : '📤 تسليم الحل الآن';

        return '<div class="hw-stu-card">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                '<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(hw.subject || '') + '</span>' +
                    statusBadge +
                '</div>' +
                '<span class="bk-badge-time">⏳ ' + escapeHtml(dueTxt) + '</span>' +
            '</div>' +
            '<h4 style="font-size:16px; font-weight:900; color:var(--text-dark); margin-bottom:4px;">' + escapeHtml(hw.title || '') + '</h4>' +
            '<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:8px;">👨‍🏫 ' + escapeHtml(hw.teacherName || 'الأستاذ') + ' • 🎯 الدرجة: ' + Number(hw.maxScore || 20) + ' • 💎 مكافأة: +' + Number(hw.rewardGems || 15) + '</div>' +
            '<div class="hw-instructions-box">' + escapeHtml(hw.instructions || '') + '</div>' +
            feedbackBox +
            '<button type="button" class="btn ' + (sub ? 'btn-outline' : 'btn-primary') + ' btn-sm" style="width:100%; margin-top:10px;" onclick="openStudentHwSubmitModal(\'' + escapeHtml(hw.docId) + '\')">' + btnText + '</button>' +
        '</div>';
    }).join('');
};

window.openStudentHwSubmitModal = function(hwId) {
    const hw = (appData.assignments || []).find(a => a.docId === hwId);
    if (!hw) return;
    activeStudentAssignmentId = hwId;
    const sub = studentMySubCache[hwId] || null;
    stuHwSelectedPhotoDataUrl = (sub && sub.photoDataUrl) ? sub.photoDataUrl : '';
    stuHwSelectedPhotoKb = 0;

    document.getElementById('stuHwModalTitle').innerText = '📝 ' + (hw.title || 'تسليم الواجب');
    document.getElementById('stuHwModalInstr').innerText = hw.instructions || '';
    const txtInp = document.getElementById('stuHwAnswerText');
    if (txtInp) txtInp.value = (sub && sub.answerText) ? sub.answerText : '';

    const prevWrap = document.getElementById('stuHwPhotoPreviewWrap');
    const prevImg = document.getElementById('stuHwPhotoPreviewImg');
    const prevInfo = document.getElementById('stuHwPhotoPreviewInfo');
    if (stuHwSelectedPhotoDataUrl) {
        if (prevImg) prevImg.src = stuHwSelectedPhotoDataUrl;
        if (prevInfo) prevInfo.innerText = '✅ صورة الحل المرفقة حالياً';
        if (prevWrap) prevWrap.style.display = 'block';
    } else {
        if (prevWrap) prevWrap.style.display = 'none';
    }

    const submitBtn = document.getElementById('stuHwSubmitBtn');
    const isGraded = Boolean(sub && sub.status === 'graded');
    if (submitBtn) {
        submitBtn.style.display = isGraded ? 'none' : 'inline-flex';
        submitBtn.disabled = false;
        submitBtn.innerText = '📤 إرسال الحل للأستاذ';
    }
    if (txtInp) txtInp.disabled = isGraded;

    const m = document.getElementById('studentHwSubmitModal');
    if (m) {
        m.style.display = 'flex';
        setTimeout(() => m.classList.add('active'), 10);
    }
};

window.closeStudentHwSubmitModal = function() {
    const m = document.getElementById('studentHwSubmitModal');
    if (!m) return;
    m.classList.remove('active');
    setTimeout(() => m.style.display = 'none', 260);
};

window.handleStudentHwPhotoPicked = async function(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
        return window.showToast('يرجى اختيار صورة واضحة لحل الواجب فقط.', 'error');
    }
    try {
        const res = await compressHomeworkPhoto(file);
        stuHwSelectedPhotoDataUrl = res.dataUrl;
        stuHwSelectedPhotoKb = res.kb;
        const prevWrap = document.getElementById('stuHwPhotoPreviewWrap');
        const prevImg = document.getElementById('stuHwPhotoPreviewImg');
        const prevInfo = document.getElementById('stuHwPhotoPreviewInfo');
        if (prevImg) prevImg.src = res.dataUrl;
        if (prevInfo) prevInfo.innerText = '✅ تم ضغط صورة الحل بنجاح (' + res.kb + ' كيلوبايت)';
        if (prevWrap) prevWrap.style.display = 'block';
    } catch (e) {
        window.showToast('تعذر معالجة الصورة، جرّب صورة أخرى.', 'error');
    }
};

window.submitStudentHomework = async function() {
    if (!activeStudentAssignmentId || !currentLoggedInUser) return;
    const answerText = (document.getElementById('stuHwAnswerText')?.value || '').trim();
    if (!answerText && !stuHwSelectedPhotoDataUrl) {
        return window.showToast('اكتب إجابتك أو صوّر الحل من دفترك قبل الإرسال.', 'warning');
    }

    const btn = document.getElementById('stuHwSubmitBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'جاري إرسال الحل... ⏳'; }

    const myId = String(currentLoggedInUser.id);
    const alreadySubmitted = Boolean(studentMySubCache[activeStudentAssignmentId]);
    const nowTime = new Date().toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

    try {
        await setDoc(doc(db, "assignments", activeStudentAssignmentId, "submissions", myId), {
            studentId: myId,
            studentName: currentLoggedInUser.name || 'طالب',
            studentGrade: currentLoggedInUser.grade || '',
            answerText: answerText,
            photoDataUrl: stuHwSelectedPhotoDataUrl || '',
            status: 'submitted',
            submittedAt: Date.now(),
            submittedTimeStr: nowTime
        }, { merge: true });

        if (!alreadySubmitted) {
            await updateDoc(doc(db, "assignments", activeStudentAssignmentId), {
                submissionsCount: increment(1)
            }).catch(() => {});
        }

        window.showToast('🎉 تم تسليم واجبك بنجاح! سيصلك إشعار فور تصحيح الأستاذ.', 'success');
        closeStudentHwSubmitModal();
        renderStudentAssignments();
    } catch (e) {
        if (btn) { btn.disabled = false; btn.innerText = '📤 إرسال الحل للأستاذ'; }
        window.showToast('تعذر تسليم الواجب، تأكد من الاتصال بالإنترنت.', 'error');
    }
};

window.onAssignmentsUpdated = onAssignmentsUpdated;
export { onAssignmentsUpdated };
