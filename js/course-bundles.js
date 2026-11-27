// Nibras Al-Maarefah — Full Course Bundles via Bankak (Teachers & Students) (V35)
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

let cbBuilderItems = [];
let activeTeacherBundleId = null;
let unsubBundleEnrollments = null;
let teacherBundleEnrollments = [];

let activeStudentBundleId = null;
let stuBundleReceiptDataUrl = '';
let stuBundleMyEnrollments = {}; // { [bundleId]: enrollmentDoc }

function compressBundleReceipt(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read_err'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('img_err'));
            img.onload = () => {
                const maxDim = 960;
                let w = img.width || 800;
                let h = img.height || 800;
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
                let dataUrl = canvas.toDataURL('image/jpeg', 0.65);
                if (dataUrl.length > 320000) dataUrl = canvas.toDataURL('image/jpeg', 0.45);
                const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
                resolve({ dataUrl, kb });
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function getBundleProgressKey(bundleId) {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'g') : 'g';
    return 'nibras_cb_done_' + uid + '_' + bundleId;
}

function loadBundleCompletedItems(bundleId) {
    try {
        const raw = localStorage.getItem(getBundleProgressKey(bundleId));
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
}

function toggleBundleItemDone(bundleId, itemId) {
    const done = loadBundleCompletedItems(bundleId);
    const idx = done.indexOf(itemId);
    if (idx >= 0) done.splice(idx, 1);
    else done.push(itemId);
    try { localStorage.setItem(getBundleProgressKey(bundleId), JSON.stringify(done)); } catch (e) {}
}

function onCourseBundlesUpdated() {
    if (!currentLoggedInUser) return;
    if (currentLoggedInUser.role === 'teacher') {
        const myId = String(currentLoggedInUser.id || '');
        const myList = (appData.courseBundles || []).filter(c => c.teacherId === myId);
        const chip = document.getElementById('tchCoursesTileChip');
        if (chip) chip.innerText = myList.length + ' باقة';
        if (document.getElementById('tch-courses-view')?.classList.contains('active')) {
            renderTeacherCourseBundles();
        }
    } else if (currentLoggedInUser.role === 'student') {
        const gCode = reverseGradeNames[currentLoggedInUser.grade] || '';
        const list = (appData.courseBundles || []).filter(c => !c.grade || !gCode || c.grade === gCode);
        const pill = document.getElementById('stuQuickCoursesPill');
        if (pill) pill.innerText = list.length > 0 ? ('🎓 الدورات (' + list.length + ')') : '🎓 الدورات والباقات';
        const chip = document.getElementById('stuCoursesTileChip');
        if (chip) chip.innerText = list.length > 0 ? (list.length + ' باقة') : 'باقات بنكك';
        if (document.getElementById('student-courses-view')?.classList.contains('active')) {
            renderStudentCourseBundles();
        }
    }
}

// =========================================================================
// TEACHER SIDE: Create Full Course Bundles + Approve Bankak Enrollments
// =========================================================================
window.tchCbSetPaidMode = function(isPaid) {
    const hid = document.getElementById('tchCbIsPaid');
    if (hid) hid.value = isPaid ? '1' : '0';
    document.getElementById('tchCbFreeBtn')?.classList.toggle('active', !isPaid);
    document.getElementById('tchCbPaidBtn')?.classList.toggle('active', isPaid);
    const panel = document.getElementById('tchCbBankakPanel');
    if (panel) panel.classList.toggle('visible', isPaid);
};

window.addTeacherCbLessonRow = function() {
    const type = document.getElementById('tchCbLessonType')?.value || 'video';
    const titleInp = document.getElementById('tchCbLessonTitle');
    const urlInp = document.getElementById('tchCbLessonUrl');
    const title = (titleInp?.value || '').trim();
    const url = (urlInp?.value || '').trim();
    if (!title) return window.showToast('اكتب عنوان الدرس أو المذكرة أولاً.', 'warning');

    cbBuilderItems.push({
        id: 'ls_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        type: type,
        title: title,
        url: url
    });
    if (titleInp) titleInp.value = '';
    if (urlInp) urlInp.value = '';
    renderCbBuilderItemsList();
};

window.removeTeacherCbLessonRow = function(itemId) {
    cbBuilderItems = cbBuilderItems.filter(it => it.id !== itemId);
    renderCbBuilderItemsList();
};

function renderCbBuilderItemsList() {
    const wrap = document.getElementById('tchCbLessonsPreview');
    if (!wrap) return;
    if (!cbBuilderItems.length) {
        wrap.innerHTML = '<div style="font-size:12px; color:var(--text-muted); font-weight:700; text-align:center; padding:8px;">أضف دروساً مسجلة أو روابط مذكرات PDF داخل الباقة بالأسفل.</div>';
        return;
    }
    const icoMap = { video: '🎬', pdf: '📄', note: '📝' };
    wrap.innerHTML = cbBuilderItems.map((it, i) =>
        '<div class="sg-saved-row">' +
            '<span style="font-size:12.5px; font-weight:800; color:var(--text-dark); flex:1;">' + (i + 1) + '. ' + (icoMap[it.type] || '📘') + ' ' + escapeHtml(it.title) + '</span>' +
            '<button type="button" class="tch-mini-btn danger" onclick="removeTeacherCbLessonRow(\'' + escapeHtml(it.id) + '\')">✕</button>' +
        '</div>'
    ).join('');
}

window.renderTeacherCourseBundles = function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const myId = String(currentLoggedInUser.id || '');
    const subjInp = document.getElementById('tchCbSubject');
    if (subjInp && !subjInp.value) subjInp.value = currentLoggedInUser.subject || '';
    const gradeSel = document.getElementById('tchCbGrade');
    if (gradeSel && currentLoggedInUser.gradeCode && !gradeSel.dataset.touched) {
        gradeSel.value = currentLoggedInUser.gradeCode;
    }
    renderCbBuilderItemsList();

    const myBundles = (appData.courseBundles || []).filter(c => c.teacherId === myId);
    const totalStudents = myBundles.reduce((acc, c) => acc + Number(c.enrolledCount || 0), 0);
    const totalRevenue = myBundles.reduce((acc, c) => acc + (c.isPaid ? (Number(c.price || 0) * Number(c.enrolledCount || 0)) : 0), 0);

    const revBar = document.getElementById('tchCbRevenueBar');
    if (revBar) {
        revBar.innerHTML =
            '<div class="cb-rev-stat"><small>باقاتك النشطة</small><b>' + myBundles.length + '</b></div>' +
            '<div class="cb-rev-stat"><small>إجمالي المشتركين</small><b>' + totalStudents + ' طالب</b></div>' +
            '<div class="cb-rev-stat is-money"><small>عائد بنكك التقديري</small><b>' + totalRevenue.toLocaleString('en-US') + ' ج.س</b></div>';
    }

    const listEl = document.getElementById('tchCoursesList');
    if (!listEl) return;
    if (!myBundles.length) {
        listEl.innerHTML = '<div class="adm-panel" style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700;">لم تنشئ أي باقة أو دورة كاملة بعد — أنشئ أول باقة مراجعة شاملة بتحويل بنكك واحد 🎓</div>';
        return;
    }

    listEl.innerHTML = myBundles.map(c => {
        const gName = gradeNames[c.grade] || c.grade || '';
        const lessonsCnt = Array.isArray(c.items) ? c.items.length : 0;
        const priceBadge = c.isPaid
            ? '<span class="bk-badge-paid">💳 ' + Number(c.price || 0).toLocaleString('en-US') + ' ج.س</span>'
            : '<span class="bk-badge-free">🆓 مجانية</span>';
        return '<div class="item-card" style="padding:16px; border-right-color:#f59e0b;">' +
            '<div>' +
                '<div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(c.subject || '') + '</span>' +
                    priceBadge +
                '</div>' +
                '<h4 style="font-size:15.5px; font-weight:900; margin-bottom:4px; color:var(--text-dark);">🎓 ' + escapeHtml(c.title || '') + '</h4>' +
                '<div style="font-size:12px; color:var(--text-muted); font-weight:700; margin-bottom:6px;">' + escapeHtml(gName) + ' • 📚 ' + lessonsCnt + ' محتوى • 👥 ' + Number(c.enrolledCount || 0) + ' مشترك</div>' +
                (c.description ? '<p style="font-size:12.5px; color:var(--text-dark); opacity:0.88; line-height:1.55;">' + escapeHtml(c.description.slice(0, 120)) + '</p>' : '') +
            '</div>' +
            '<div style="display:flex; gap:7px; margin-top:12px;">' +
                '<button type="button" class="tch-mini-btn primary" style="flex:1; justify-content:center;" onclick="openTeacherBundleEnrollments(\'' + escapeHtml(c.docId) + '\')">💳 طلبات الاشتراك (' + Number(c.enrolledCount || 0) + ')</button>' +
                '<button type="button" class="tch-mini-btn danger" onclick="deleteTeacherCourseBundle(\'' + escapeHtml(c.docId) + '\')">🗑️</button>' +
            '</div>' +
        '</div>';
    }).join('');
};

window.teacherPublishCourseBundle = async function() {
    if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
    const title = (document.getElementById('tchCbTitle')?.value || '').trim();
    const subject = (document.getElementById('tchCbSubject')?.value || currentLoggedInUser.subject || '').trim();
    const grade = document.getElementById('tchCbGrade')?.value || currentLoggedInUser.gradeCode || 's3_sci';
    const description = (document.getElementById('tchCbDesc')?.value || '').trim();
    const isPaid = document.getElementById('tchCbIsPaid')?.value === '1';
    const price = isPaid ? Math.max(0, Number(document.getElementById('tchCbPrice')?.value || 0)) : 0;
    const bankakAccount = isPaid ? (document.getElementById('tchCbBankakAcc')?.value || '').trim() : '';
    const bankakOwner = isPaid ? (document.getElementById('tchCbBankakOwner')?.value || '').trim() : '';
    const bankakNote = isPaid ? (document.getElementById('tchCbBankakNote')?.value || '').trim() : '';

    if (!title) return window.showToast('اكتب عنوان الباقة أو الدورة أولاً.', 'warning');
    if (!cbBuilderItems.length) return window.showToast('أضف درساً واحداً على الأقل (فيديو أو مذكرة PDF) داخل الباقة.', 'warning');
    if (isPaid && (price < 100 || !bankakAccount || !bankakOwner)) {
        return window.showToast('أكمل سعر الباقة ورقم حساب بنكك واسم صاحب الحساب.', 'warning');
    }

    const btn = document.getElementById('tchCbPublishBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'جاري نشر الباقة... ⏳'; }

    try {
        await addDoc(collection(db, "course_bundles"), {
            teacherId: String(currentLoggedInUser.id),
            teacherName: currentLoggedInUser.name || 'الأستاذ',
            title: title,
            subject: subject || 'مادة دراسية',
            grade: grade,
            description: description,
            isPaid: isPaid,
            price: price,
            bankakAccount: bankakAccount,
            bankakOwner: bankakOwner,
            bankakNote: bankakNote,
            items: cbBuilderItems.slice(),
            enrolledCount: 0,
            createdAt: Date.now(),
            updatedAt: Date.now()
        });

        cbBuilderItems = [];
        document.getElementById('tchCbTitle').value = '';
        document.getElementById('tchCbDesc').value = '';
        renderCbBuilderItemsList();
        window.showToast('🎉 تم نشر باقة الدورة الكاملة لطلاب صفك بنجاح!', 'success');

        triggerPushNotification({
            targetRole: 'all_students',
            title: '🎓 دورة جديدة: ' + title,
            body: 'أ. ' + (currentLoggedInUser.name || '') + ' أطلق باقة مراجعة كاملة في ' + subject + (isPaid ? (' (' + price + ' ج.س عبر بنكك)') : ' (مجانية)'),
            url: '/'
        });
    } catch (e) {
        window.showToast('تعذر نشر الباقة الآن.', 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = '🚀 نشر الباقة الكاملة للطلاب'; }
    }
};

window.deleteTeacherCourseBundle = async function(bundleId) {
    if (!confirm('هل تريد حذف هذه الباقة نهائياً؟')) return;
    try {
        const enSnap = await getDocs(collection(db, "course_bundles", bundleId, "enrollments"));
        for (const d of enSnap.docs) await deleteDoc(d.ref);
        await deleteDoc(doc(db, "course_bundles", bundleId));
        if (activeTeacherBundleId === bundleId) closeTeacherBundleEnrollments();
        window.showToast('تم حذف الباقة 🗑️', 'warning');
    } catch (e) {
        window.showToast('تعذر حذف الباقة.', 'error');
    }
};

window.openTeacherBundleEnrollments = function(bundleId) {
    const bundle = (appData.courseBundles || []).find(c => c.docId === bundleId);
    if (!bundle) return;
    activeTeacherBundleId = bundleId;
    if (unsubBundleEnrollments) { unsubBundleEnrollments(); unsubBundleEnrollments = null; }

    const panel = document.getElementById('tchCbEnrollPanel');
    const titleEl = document.getElementById('tchCbEnrollTitle');
    if (titleEl) titleEl.innerText = '💳 طلبات الاشتراك في: ' + (bundle.title || '');
    if (panel) {
        panel.style.display = 'block';
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    unsubBundleEnrollments = onSnapshot(query(collection(db, "course_bundles", bundleId, "enrollments"), orderBy("submittedAt", "desc")), (snap) => {
        teacherBundleEnrollments = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderTeacherBundleEnrollmentsList(bundle);
    }, (err) => console.warn('bundle enrollments listener:', err));
};

window.closeTeacherBundleEnrollments = function() {
    if (unsubBundleEnrollments) { unsubBundleEnrollments(); unsubBundleEnrollments = null; }
    activeTeacherBundleId = null;
    teacherBundleEnrollments = [];
    const panel = document.getElementById('tchCbEnrollPanel');
    if (panel) panel.style.display = 'none';
};

function renderTeacherBundleEnrollmentsList(bundle) {
    const wrap = document.getElementById('tchCbEnrollList');
    if (!wrap) return;
    if (!teacherBundleEnrollments.length) {
        wrap.innerHTML = '<div style="text-align:center; padding:18px; color:var(--text-muted); font-weight:700; font-size:13px;">لا توجد طلبات اشتراك لهذه الباقة بعد.</div>';
        return;
    }

    wrap.innerHTML = teacherBundleEnrollments.map(en => {
        const st = en.status || 'pending';
        const safeId = escapeHtml(en.id);
        const stBadge = st === 'approved'
            ? '<span class="bk-badge-approved">✅ مقبول ومفعّل</span>'
            : (st === 'rejected' ? '<span class="bk-badge-rejected">❌ مرفوض</span>' : '<span class="bk-badge-pending">⏳ بانتظار التحقق</span>');
        return '<div class="bk-pay-card is-' + st + '">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">' +
                '<span style="font-size:14px; font-weight:900; color:var(--text-dark);">👨‍🎓 ' + escapeHtml(en.studentName || en.id) + '</span>' +
                stBadge +
            '</div>' +
            '<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">' +
                '<span class="bk-tx-chip" onclick="copyTextWithToast(\'' + escapeHtml(en.txId || '') + '\', \'تم نسخ رقم عملية بنكك 📋\')">🔢 ' + escapeHtml(en.txId || '—') + '</span>' +
                '<span style="font-size:12px; font-weight:800; color:var(--secondary-dark);">💰 ' + Number(en.amount || bundle.price || 0).toLocaleString('en-US') + ' ج.س</span>' +
            '</div>' +
            (en.receiptDataUrl ? '<img src="' + en.receiptDataUrl + '" class="bk-receipt-thumb" alt="إشعار بنكك" onclick="openAiImageLightbox(this.src)">' : '') +
            '<div style="display:flex; gap:7px; flex-wrap:wrap;">' +
                (st !== 'approved' ? '<button type="button" class="tch-mini-btn success" style="flex:1; justify-content:center;" onclick="teacherReviewBundleEnrollment(\'' + safeId + '\', \'approved\')">✅ اعتماد وتفعيل الدورة</button>' : '') +
                (st !== 'rejected' ? '<button type="button" class="tch-mini-btn danger" style="flex:1; justify-content:center;" onclick="teacherReviewBundleEnrollment(\'' + safeId + '\', \'rejected\')">❌ رفض</button>' : '') +
            '</div>' +
        '</div>';
    }).join('');
}

window.teacherReviewBundleEnrollment = async function(studentId, decision) {
    if (!activeTeacherBundleId || !currentLoggedInUser) return;
    const bundle = (appData.courseBundles || []).find(c => c.docId === activeTeacherBundleId);
    const prev = teacherBundleEnrollments.find(e => e.id === studentId);
    let reason = '';
    if (decision === 'rejected') {
        reason = (prompt('اكتب سبب الرفض (اختياري) ليظهر للطالب:') || '').trim();
    }
    try {
        await setDoc(doc(db, "course_bundles", activeTeacherBundleId, "enrollments", studentId), {
            status: decision,
            rejectReason: reason,
            reviewedAt: Date.now()
        }, { merge: true });

        if (decision === 'approved' && (!prev || prev.status !== 'approved')) {
            await updateDoc(doc(db, "course_bundles", activeTeacherBundleId), {
                enrolledCount: increment(1)
            }).catch(() => {});
        } else if (decision === 'rejected' && prev && prev.status === 'approved') {
            await updateDoc(doc(db, "course_bundles", activeTeacherBundleId), {
                enrolledCount: increment(-1)
            }).catch(() => {});
        }

        window.showToast(decision === 'approved' ? '✅ تم تفعيل الدورة كاملة للطالب!' : 'تم رفض الطلب.', decision === 'approved' ? 'success' : 'warning');

        triggerPushNotification({
            targetRole: 'student',
            studentId: studentId,
            title: decision === 'approved' ? ('🎉 تم تفعيل دورتك: ' + (bundle ? bundle.title : '')) : '⚠️ تعذر تفعيل الاشتراك',
            body: decision === 'approved' ? 'يمكنك الآن فتح جميع دروس ومذكرات الباقة بالكامل!' : (reason || 'يرجى مراجعة رقم عملية بنكك وإعادة الإرسال.'),
            url: '/'
        });
    } catch (e) {
        window.showToast('حدث خطأ أثناء تحديث الطلب.', 'error');
    }
};

// =========================================================================
// STUDENT SIDE: Browse Course Bundles, Pay via Bankak, Open Full Course Player
// =========================================================================
window.openStudentCourseBundles = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('student-courses-view');
    }
    closeStudentCourseDetail(false);
    renderStudentCourseBundles();
};

async function loadMyBundleEnrollments(bundles) {
    if (!currentLoggedInUser) return;
    const myId = String(currentLoggedInUser.id || '');
    await Promise.all(bundles.map(async (b) => {
        if (!b.isPaid) return;
        try {
            const snap = await getDocs(collection(db, "course_bundles", b.docId, "enrollments"));
            const mine = snap.docs.find(d => d.id === myId);
            if (mine) stuBundleMyEnrollments[b.docId] = { id: mine.id, ...mine.data() };
            else delete stuBundleMyEnrollments[b.docId];
        } catch (e) {}
    }));
}

window.renderStudentCourseBundles = async function() {
    if (!currentLoggedInUser) return;
    const gCode = reverseGradeNames[currentLoggedInUser.grade] || '';
    const bundles = (appData.courseBundles || []).filter(c => !c.grade || !gCode || c.grade === gCode);
    const listEl = document.getElementById('stuCoursesGrid');
    if (!listEl) return;

    if (!bundles.length) {
        listEl.innerHTML =
            '<div class="adm-panel" style="grid-column:1/-1; text-align:center; padding:32px 16px;">' +
                '<div style="font-size:46px; margin-bottom:8px;">🎓</div>' +
                '<h4 style="font-size:17px; font-weight:900; margin-bottom:5px;">لا توجد باقات دورات كاملة لصفك حالياً</h4>' +
                '<p style="font-size:13px; color:var(--text-muted); font-weight:700;">فور إطلاق أي أستاذ لباقة مراجعة أو دورة شاملة، ستظهر هنا لتشترك بها بتحويل بنكك واحد وتفتح جميع دروسها ومذكراتها.</p>' +
            '</div>';
        return;
    }

    await loadMyBundleEnrollments(bundles);

    listEl.innerHTML = bundles.map(b => {
        const en = stuBundleMyEnrollments[b.docId] || null;
        const unlocked = !b.isPaid || (en && en.status === 'approved');
        const lessonsCount = Array.isArray(b.items) ? b.items.length : 0;
        let badgeHtml = '<span class="bk-badge-free">🆓 مجانية ومفتوحة</span>';
        let ctaText = '📖 فتح محتوى الدورة';
        if (b.isPaid) {
            if (unlocked) {
                badgeHtml = '<span class="bk-badge-approved">✅ مشترك ومفعّل</span>';
            } else if (en && en.status === 'pending') {
                badgeHtml = '<span class="bk-badge-pending">⏳ قيد مراجعة بنكك</span>';
                ctaText = '👁️ متابعة حالة الدفع';
            } else {
                badgeHtml = '<span class="bk-badge-paid">💳 ' + Number(b.price || 0).toLocaleString('en-US') + ' ج.س (بنكك)</span>';
                ctaText = '🔓 اشترك بالباقة عبر بنكك';
            }
        }
        return '<div class="item-card" style="padding:16px; border-right-color:' + (unlocked ? '#10b981' : '#f59e0b') + ';">' +
            '<div>' +
                '<div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:6px;">' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(b.subject || '') + '</span>' +
                    badgeHtml +
                '</div>' +
                '<h4 style="font-size:16px; font-weight:900; color:var(--text-dark); margin-bottom:4px;">🎓 ' + escapeHtml(b.title || '') + '</h4>' +
                '<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:6px;">👨‍🏫 ' + escapeHtml(b.teacherName || '') + ' • 📚 ' + lessonsCount + ' دروس ومذكرات</div>' +
                (b.description ? '<p style="font-size:12.5px; color:var(--text-dark); opacity:0.88; line-height:1.55;">' + escapeHtml(b.description) + '</p>' : '') +
            '</div>' +
            '<button type="button" class="btn ' + (unlocked ? 'btn-success' : 'btn-secondary') + ' btn-sm" style="width:100%; margin-top:12px;" onclick="openStudentCourseDetail(\'' + escapeHtml(b.docId) + '\')">' + ctaText + '</button>' +
        '</div>';
    }).join('');
};

window.openStudentCourseDetail = function(bundleId) {
    const b = (appData.courseBundles || []).find(c => c.docId === bundleId);
    if (!b) return;
    activeStudentBundleId = bundleId;
    stuBundleReceiptDataUrl = '';

    const gridWrap = document.getElementById('stuCoursesListWrap');
    const detailWrap = document.getElementById('stuCourseDetailWrap');
    if (gridWrap) gridWrap.style.display = 'none';
    if (detailWrap) detailWrap.style.display = 'block';

    const en = stuBundleMyEnrollments[bundleId] || null;
    const unlocked = !b.isPaid || (en && en.status === 'approved');
    const items = Array.isArray(b.items) ? b.items : [];
    const doneIds = loadBundleCompletedItems(bundleId);
    const pct = items.length ? Math.round((doneIds.length / items.length) * 100) : 0;
    const icoMap = { video: '🎬', pdf: '📄', note: '📝' };

    if (!unlocked) {
        let statusBanner = '';
        if (en && en.status === 'pending') {
            statusBanner =
                '<div class="bk-status-box is-pending">' +
                    '<div style="font-size:32px;">⏳</div>' +
                    '<div style="font-size:15px; font-weight:900; color:var(--secondary-dark);">طلب اشتراكك قيد المراجعة لدى الأستاذ</div>' +
                    '<div style="font-size:12.5px; font-weight:700; color:var(--text-dark);">رقم العملية المرسل: <b style="font-family:monospace;">' + escapeHtml(en.txId || '') + '</b></div>' +
                '</div>';
        } else if (en && en.status === 'rejected') {
            statusBanner =
                '<div class="bk-status-box is-rejected">' +
                    '<div style="font-size:30px;">⚠️</div>' +
                    '<div style="font-size:14.5px; font-weight:900; color:var(--danger);">تم رفض الإشعار السابق — يمكنك إعادة الإرسال</div>' +
                    (en.rejectReason ? ('<div style="font-size:12.5px; font-weight:700;">السبب: ' + escapeHtml(en.rejectReason) + '</div>') : '') +
                '</div>';
        }

        detailWrap.innerHTML =
            '<div class="bk-paywall-wrap">' +
                '<button type="button" class="stu-back-pill" style="width:fit-content;" onclick="closeStudentCourseDetail(true)">→ كل الباقات والدورات</button>' +
                '<div class="bk-paywall-hero">' +
                    '<div style="font-size:12px; opacity:0.88; font-weight:800;">👨‍🏫 ' + escapeHtml(b.teacherName || '') + ' • 📘 ' + escapeHtml(b.subject || '') + '</div>' +
                    '<h3 style="margin:5px 0; font-size:19px; font-weight:900; color:#fff;">🎓 ' + escapeHtml(b.title || '') + '</h3>' +
                    '<div style="font-size:12.5px; opacity:0.92; line-height:1.6;">' + escapeHtml(b.description || ('تحتوي الباقة على ' + items.length + ' دروس ومذكرات شاملة تُفتح لك بالكامل بتحويل واحد.')) + '</div>' +
                    '<div class="bk-paywall-price">💳 ' + Number(b.price || 0).toLocaleString('en-US') + ' جنيه سوداني (اشتراك كامل)</div>' +
                '</div>' +
                statusBanner +
                '<div class="bk-account-card">' +
                    '<div style="font-size:14px; font-weight:900; color:var(--secondary-dark);">🏦 بيانات التحويل عبر تطبيق بنكك</div>' +
                    '<div class="bk-account-row">' +
                        '<div><div style="font-size:11px; color:var(--text-muted); font-weight:800;">رقم الحساب</div><div class="bk-account-num">' + escapeHtml(b.bankakAccount || '—') + '</div></div>' +
                        '<button type="button" class="bk-copy-btn" onclick="copyTextWithToast(\'' + escapeHtml(b.bankakAccount || '') + '\', \'تم نسخ رقم حساب بنكك 📋\')">📋 نسخ الرقم</button>' +
                    '</div>' +
                    '<div style="font-size:13px; font-weight:800; color:var(--text-dark);">👤 باسم: <b>' + escapeHtml(b.bankakOwner || '—') + '</b></div>' +
                    (b.bankakNote ? ('<div style="font-size:12px; font-weight:700; color:var(--text-muted);">💡 ' + escapeHtml(b.bankakNote) + '</div>') : '') +
                '</div>' +
                '<div class="bk-form-card">' +
                    '<div style="font-size:14px; font-weight:900; color:var(--primary);">📤 إرسال تأكيد التحويل لفتح الباقة</div>' +
                    '<div class="tch-field"><label>رقم العملية (Transaction ID) من إشعار بنكك</label><input id="stuCbTxIdInput" class="tch-input" type="text" placeholder="أدخل رقم العملية بدقة..." style="direction:ltr; text-align:left; font-family:monospace;"></div>' +
                    '<div class="bk-upload-zone" onclick="document.getElementById(\'stuCbReceiptInput\').click()">' +
                        '<div style="font-size:26px;">🧾</div>' +
                        '<div style="font-size:13px; font-weight:900; color:var(--primary);">ارفق صورة إشعار بنكك (اختياري لكن يسرّع القبول)</div>' +
                        '<input type="file" id="stuCbReceiptInput" accept="image/*" style="display:none;" onchange="handleStuBundleReceiptPicked(this)">' +
                    '</div>' +
                    '<div id="stuCbReceiptPreviewWrap" style="display:none; text-align:center;"><img id="stuCbReceiptPreviewImg" class="bk-receipt-thumb" alt="إشعار التحويل"><div id="stuCbReceiptPreviewInfo" style="font-size:11.5px; font-weight:800; color:var(--success); margin-top:4px;"></div></div>' +
                    '<button type="button" id="stuCbPaySubmitBtn" class="btn btn-success" style="width:100%; padding:13px;" onclick="submitStudentBundlePayment()">✅ إرسال طلب الاشتراك وتفعيل الباقة</button>' +
                '</div>' +
            '</div>';
        return;
    }

    // Unlocked Course Player View
    detailWrap.innerHTML =
        '<div style="display:flex; flex-direction:column; gap:12px;">' +
            '<button type="button" class="stu-back-pill" style="width:fit-content;" onclick="closeStudentCourseDetail(true)">→ كل الباقات والدورات</button>' +
            '<div class="sp-hero-card" style="margin-bottom:0;">' +
                '<div class="sp-hero-top">' +
                    '<div>' +
                        '<span class="sp-exam-pill">✅ باقة مفعّلة • 👨‍🏫 ' + escapeHtml(b.teacherName || '') + '</span>' +
                        '<h3 style="margin:6px 0 3px; font-size:19px; font-weight:900; color:#fff;">🎓 ' + escapeHtml(b.title || '') + '</h3>' +
                        '<p style="margin:0; font-size:12.5px; opacity:0.92;">📘 ' + escapeHtml(b.subject || '') + ' • ' + items.length + ' محتويات دراسية</p>' +
                    '</div>' +
                    '<div class="sp-ring-badge"><div class="sp-ring-pct">' + pct + '%</div><div class="sp-ring-sub">إنجازك</div></div>' +
                '</div>' +
                '<div class="sp-prog-track"><div class="sp-prog-fill" style="width:' + pct + '%;"></div></div>' +
            '</div>' +
            '<div style="display:flex; flex-direction:column; gap:9px;">' +
                items.map((it, idx) => {
                    const isDone = doneIds.includes(it.id);
                    const safeUrl = escapeHtml(it.url || '');
                    return '<div class="sp-task-item' + (isDone ? ' is-done' : '') + '">' +
                        '<button type="button" class="sp-check-btn' + (isDone ? ' is-checked' : '') + '" onclick="toggleStudentBundleLesson(\'' + escapeHtml(b.docId) + '\', \'' + escapeHtml(it.id) + '\')">' + (isDone ? '✓' : '') + '</button>' +
                        '<div class="sp-task-body">' +
                            '<div class="sp-task-top"><span class="sp-subj-tag">' + (icoMap[it.type] || '📘') + ' الدرس ' + (idx + 1) + '</span></div>' +
                            '<div class="sp-task-title">' + escapeHtml(it.title || '') + '</div>' +
                            (it.url ? ('<div class="sp-task-actions"><a href="' + safeUrl + '" target="_blank" rel="noopener" class="sp-mini-act is-ai" style="text-decoration:none;">↗️ فتح المحتوى الآن</a></div>') : '') +
                        '</div>' +
                    '</div>';
                }).join('') +
            '</div>' +
        '</div>';
};

window.closeStudentCourseDetail = function(rerender = true) {
    activeStudentBundleId = null;
    const gridWrap = document.getElementById('stuCoursesListWrap');
    const detailWrap = document.getElementById('stuCourseDetailWrap');
    if (detailWrap) detailWrap.style.display = 'none';
    if (gridWrap) gridWrap.style.display = 'block';
    if (rerender) renderStudentCourseBundles();
};

window.toggleStudentBundleLesson = function(bundleId, itemId) {
    toggleBundleItemDone(bundleId, itemId);
    openStudentCourseDetail(bundleId);
};

window.handleStuBundleReceiptPicked = async function(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    try {
        const res = await compressBundleReceipt(file);
        stuBundleReceiptDataUrl = res.dataUrl;
        const wrap = document.getElementById('stuCbReceiptPreviewWrap');
        const img = document.getElementById('stuCbReceiptPreviewImg');
        const info = document.getElementById('stuCbReceiptPreviewInfo');
        if (img) img.src = res.dataUrl;
        if (info) info.innerText = '✅ تم تجهيز إشعار بنكك (' + res.kb + ' كيلوبايت)';
        if (wrap) wrap.style.display = 'block';
    } catch (e) {
        window.showToast('تعذر معالجة صورة الإشعار.', 'error');
    }
};

window.submitStudentBundlePayment = async function() {
    if (!activeStudentBundleId || !currentLoggedInUser) return;
    const txId = (document.getElementById('stuCbTxIdInput')?.value || '').trim();
    if (!txId || txId.length < 4) {
        return window.showToast('أدخل رقم العملية (Transaction ID) الصحيح من إشعار بنكك.', 'warning');
    }
    const b = (appData.courseBundles || []).find(c => c.docId === activeStudentBundleId);
    if (!b) return;

    const btn = document.getElementById('stuCbPaySubmitBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'جاري إرسال الإشعار... ⏳'; }

    const myId = String(currentLoggedInUser.id);
    try {
        await setDoc(doc(db, "course_bundles", activeStudentBundleId, "enrollments", myId), {
            studentId: myId,
            studentName: currentLoggedInUser.name || 'طالب',
            studentGrade: currentLoggedInUser.grade || '',
            txId: txId,
            amount: Number(b.price || 0),
            receiptDataUrl: stuBundleReceiptDataUrl || '',
            status: 'pending',
            submittedAt: Date.now()
        }, { merge: true });

        stuBundleMyEnrollments[activeStudentBundleId] = {
            id: myId,
            txId: txId,
            status: 'pending'
        };
        window.showToast('✅ تم إرسال إشعار بنكك للأستاذ! ستُفتح لك الباقة فور الاعتماد.', 'success');
        openStudentCourseDetail(activeStudentBundleId);
    } catch (e) {
        if (btn) { btn.disabled = false; btn.innerText = '✅ إرسال طلب الاشتراك وتفعيل الباقة'; }
        window.showToast('تعذر إرسال الطلب الآن، تأكد من الاتصال بالإنترنت.', 'error');
    }
};

window.onCourseBundlesUpdated = onCourseBundlesUpdated;
export { onCourseBundlesUpdated };
