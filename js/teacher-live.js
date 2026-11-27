// Nibras Al-Maarefah — Teacher Portal, Live Online Classes, Bankak Payments & Pre-Booking Module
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
    getDoc,
    setDoc,
    addDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    onSnapshot,
    query,
    orderBy,
    arrayUnion,
    arrayRemove
} from './core.js';

        // =========================================================================
        // V28.0 Pro: Teacher Portal (Admin-Assigned Only) + Live Online Classes Engine (Firebase Real-Time)
        // =========================================================================
        let activeTeacherCreds = null;
        let tchActiveStudioTab = 'chat';
        let tchLiveDoc = null;
        let tchLiveMessages = [];
        let tchLiveQuestions = [];
        let tchLiveHands = [];
        let tchLivePayments = [];
        let unsubTchMessages = null;
        let unsubTchQuestions = null;
        let unsubTchHands = null;
        let unsubTchPayments = null;

        let stuActiveLiveRoomId = null;
        let stuActiveLiveTab = 'chat';
        let stuLiveMessages = [];
        let stuLiveQuestions = [];
        let stuLiveHands = [];
        let stuMyPaymentDoc = null;
        let stuSelectedReceiptDataUrl = '';
        let stuSelectedReceiptKb = 0;
        let unsubStuLiveMsgs = null;
        let unsubStuLiveQs = null;
        let unsubStuLiveHands = null;
        let unsubStuMyPayment = null;

        function getNowHm() {
            const d = new Date();
            const h = String(d.getHours()).padStart(2, '0');
            const m = String(d.getMinutes()).padStart(2, '0');
            return h + ':' + m;
        }

        function extractLiveYoutubeId(raw) {
            const val = String(raw || '').trim();
            if (!val) return '';
            if (val.length === 11 && val.indexOf('/') === -1) return val;
            const m = val.match(/(?:v=|youtu\.be\/|live\/|embed\/)([A-Za-z0-9_-]{11})/);
            return m ? m[1] : '';
        }

        function cleanJitsiRoomSlug(raw) {
            const slug = String(raw || '').replace(/[^A-Za-z0-9_-]/g, '');
            return slug || 'NibrasLiveClass2026';
        }

        function normalizeGoogleMeetUrl(raw) {
            const val = String(raw || '').trim();
            if (!val) return '';
            if (/^https?:\/\//i.test(val)) return val;
            if (/^meet\.google\.com\//i.test(val)) return 'https://' + val;
            if (/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(val)) return 'https://meet.google.com/' + val.toLowerCase();
            return '';
        }

        window.copyLiveMeetLink = function(encodedUrl) {
            const url = decodeURIComponent(encodedUrl || '');
            if (!url) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(() => showToast('تم نسخ رابط Google Meet بنجاح 📋', 'success'));
            } else {
                showToast('الرابط: ' + url, 'success');
            }
        };

        function buildEmbeddedLiveStageHtml(session, isTeacherView) {
            if (!session || !session.isLive) {
                const schedText = (session && session.scheduledAt) ? formatScheduledLiveTime(session.scheduledAt) : '';
                const schedChip = schedText
                    ? '<div style="margin-top:4px; background:rgba(56,189,248,0.18); border:1px solid rgba(56,189,248,0.45); color:#7dd3fc; padding:5px 12px; border-radius:999px; font-size:12.5px; font-weight:800;">🕒 موعد الحصة: ' + escapeHtml(schedText) + '</div>'
                    : '';
                const reservedChip = (!isTeacherView && session && (session.isPaid || session.bookingOpen))
                    ? '<div style="background:rgba(16,185,129,0.2); border:1px solid rgba(16,185,129,0.45); color:#6ee7b7; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:900;">✅ مقعدك محجوز ومؤكّد في هذه الحصة</div>'
                    : '';
                return '<div class="tch-stage-placeholder">' +
                    '<div class="tch-stage-icon">' + (isTeacherView ? '🎥' : '🗓️') + '</div>' +
                    reservedChip +
                    '<h3 style="margin:0; font-size:17px;">' + (isTeacherView ? 'استوديو الأستاذ جاهز للبث' : 'بانتظار انطلاق البث المباشر') + '</h3>' +
                    schedChip +
                    '<p style="font-size:13px; color:#cbd5e1; max-width:420px; line-height:1.65;">' +
                    (isTeacherView
                        ? 'يمكنك الضغط على <b>فتح الحجز المسبق</b> الآن لاستقبال حجوزات الطلاب، وعند حلول الموعد اضغط <b>بدء البث المباشر</b>.'
                        : 'سيفتح البث هنا تلقائياً فور بدء الأستاذ دون الحاجة لإعادة تحميل الصفحة.') +
                    '</p></div>';
            }

            const provider = session.provider || 'youtube';
            const source = String(session.source || '').trim();

            if (provider === 'youtube') {
                const vid = extractLiveYoutubeId(source);
                if (!vid) {
                    return '<div class="tch-stage-placeholder"><div class="tch-stage-icon">⚠️</div><h3>رابط YouTube Live غير مكتمل</h3><p style="font-size:13px; color:#cbd5e1;">يرجى التحقق من رابط البث المباشر وإعادة الحفظ.</p></div>';
                }
                return '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?autoplay=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>';
            }

            if (provider === 'jitsi') {
                const room = cleanJitsiRoomSlug(source);
                const jitsiHash = '#config.disableDeepLinking=true&config.prejoinPageEnabled=false&interfaceConfig.SHOW_JITSI_WATERMARK=false&interfaceConfig.MOBILE_APP_PROMO=false';
                return '<iframe src="https://meet.jit.si/' + encodeURIComponent(room) + jitsiHash + '" allow="camera; microphone; fullscreen; display-capture; autoplay"></iframe>';
            }

            const meetUrl = normalizeGoogleMeetUrl(source);
            return '<div class="tch-stage-placeholder">' +
                '<div class="tch-stage-icon" style="background:linear-gradient(135deg,#059669,#0284c7);">📹</div>' +
                '<h3 style="margin:0; font-size:18px;">حصة تفاعلية مباشرة عبر Google Meet</h3>' +
                '<p style="font-size:13px; color:#cbd5e1; max-width:430px; line-height:1.6;">' + escapeHtml(session.title || 'حصة مباشرة') + '</p>' +
                (meetUrl
                    ? '<div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:6px;">' +
                          '<a href="' + escapeHtml(meetUrl) + '" target="_blank" rel="noopener" class="btn btn-success" style="width:auto; padding:11px 22px; text-decoration:none;">🚀 الانضمام الآن عبر Google Meet</a>' +
                          '<button type="button" class="btn btn-outline" style="width:auto; padding:10px 14px; color:#f8fafc; border-color:rgba(255,255,255,0.45); background:rgba(255,255,255,0.08);" onclick="copyLiveMeetLink(\'' + encodeURIComponent(meetUrl) + '\')">📋 نسخ الرابط</button>' +
                      '</div>' +
                      '<p style="font-size:11.5px; color:#94a3b8; margin-top:4px;">يفتح الاجتماع في Google Meet بينما تبقى الأسئلة والمذكرات والدردشة متاحة داخل المنصة.</p>'
                    : '<p style="color:#fca5a5; font-size:12.5px;">لم يتم إدخال رابط Google Meet صحيح بعد.</p>') +
                '</div>';
        }

        window.enterElementFullscreen = function(elId) {
            const el = document.getElementById(elId);
            if (!el) return;
            if (el.requestFullscreen) el.requestFullscreen();
            else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
            else showToast('اضغط على زر التكبير داخل مشغل الفيديو.', 'warning');
        };

        window.openTeacherCredsModal = function(userObj) {
            if (!userObj) return;
            activeTeacherCreds = userObj;
            document.getElementById('credTeacherName').innerText = userObj.name || '—';
            document.getElementById('credTeacherMeta').innerText = (userObj.subject || 'مادة عامة') + ' • ' + (userObj.grade || '');
            document.getElementById('credTeacherId').innerText = userObj.id || '—';
            document.getElementById('credTeacherPass').innerText = userObj.pass || '—';
            const m = document.getElementById('teacherCredsModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.openTeacherCredsById = function(docId) {
            closeAllDrawers();
            const u = appData.users.find(x => (x.docId || x.id) === docId);
            if (u) openTeacherCredsModal(u);
        };

        window.closeTeacherCredsModal = function() {
            const m = document.getElementById('teacherCredsModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };

        function buildTeacherCredsMessage() {
            if (!activeTeacherCreds) return '';
            const siteUrl = window.location.origin + window.location.pathname;
            return 'مرحباً ' + (activeTeacherCreds.name || 'أستاذنا الفاضل') + ' 👋\n' +
                'تم اعتماد حسابك في بوابة المعلمين — منصة نبراس المعرفة:\n' +
                '📘 المادة: ' + (activeTeacherCreds.subject || 'مادة عامة') + '\n' +
                '🎓 الصف: ' + (activeTeacherCreds.grade || '') + '\n' +
                '🔑 معرف الدخول (ID): ' + (activeTeacherCreds.id || '') + '\n' +
                '🔒 كلمة المرور: ' + (activeTeacherCreds.pass || '') + '\n' +
                '🌐 رابط المنصة: ' + siteUrl;
        }

        window.copyTeacherCredsText = function() {
            const txt = buildTeacherCredsMessage();
            if (!txt) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(() => showToast('تم نسخ بيانات دخول المعلم 📋', 'success'));
            } else {
                showToast('المعرف: ' + activeTeacherCreds.id + ' | الباسورد: ' + activeTeacherCreds.pass, 'success');
            }
        };

        window.shareTeacherCredsWhatsApp = function() {
            const txt = buildTeacherCredsMessage();
            if (!txt) return;
            window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
        };

        function getTeacherRoomId() {
            if (!currentLoggedInUser) return '';
            const rawId = String(currentLoggedInUser.id || currentLoggedInUser.docId || 'teacher').replace(/[^A-Za-z0-9_-]/g, '_');
            return 'teacher_' + rawId;
        }

        function getTeacherGradeCode() {
            if (!currentLoggedInUser) return 's3_sci';
            return currentLoggedInUser.gradeCode || reverseGradeNames[currentLoggedInUser.grade] || 's3_sci';
        }

        function syncTeacherProfileUI() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const name = currentLoggedInUser.name || 'أستاذ المادة';
            const subj = currentLoggedInUser.subject || 'مادة عامة';
            const gCode = getTeacherGradeCode();
            const gName = gradeNames[gCode] || currentLoggedInUser.grade || 'الثالث الثانوي - علمي';

            const elSum = document.getElementById('tchHeaderSummary');
            if (elSum) elSum.innerText = name + ' • ' + subj + ' • ' + gName;
            const av = document.getElementById('tchHeaderAvatarBtn');
            if (av) av.innerText = name.replace('أ.', '').trim().charAt(0) || 'أ';
            const dn = document.getElementById('tchDrawerName');
            if (dn) dn.innerText = name;
            const dm = document.getElementById('tchDrawerMeta');
            if (dm) dm.innerText = 'معلم ' + subj + ' • ' + gName;
            const did = document.getElementById('tchDrawerId');
            if (did) did.innerText = currentLoggedInUser.id || '';

            const pName = document.getElementById('tchProfNameInput');
            if (pName) pName.value = name;
            const pSubj = document.getElementById('tchProfSubjectInput');
            if (pSubj) pSubj.value = subj;
            const pGrade = document.getElementById('tchProfGradeInput');
            if (pGrade) pGrade.value = gCode;

            const hg = document.getElementById('tchHeroGreeting');
            if (hg) hg.innerText = 'أهلاً بك يا ' + name + ' 👋';
            const hs = document.getElementById('tchHeroSubjectPill');
            if (hs) hs.innerText = '📘 ' + subj;
            const hgr = document.getElementById('tchHeroGradePill');
            if (hgr) hgr.innerText = '🎓 ' + gName;

            const matS = document.getElementById('tchMatSubject');
            if (matS && !matS.value) matS.value = subj;
            const matG = document.getElementById('tchMatGrade');
            if (matG) matG.value = gCode;
            const qzS = document.getElementById('tchQzSubject');
            if (qzS && !qzS.value) qzS.value = subj;
            const qzG = document.getElementById('tchQzGrade');
            if (qzG) qzG.value = gCode;
        }

        function initTeacherDashboard(userObj) {
            syncTeacherProfileUI();
            switchTeacherScreen('tch-home-view');

            const qWrap = document.getElementById('tchQuizQuestionsWrap');
            if (qWrap && qWrap.children.length === 0) {
                addTeacherQuizQuestionCard();
            }

            const sGrade = document.getElementById('tchSessionGrade');
            if (sGrade) sGrade.value = getTeacherGradeCode();
            const sTitle = document.getElementById('tchSessionTitle');
            if (sTitle && !sTitle.value) {
                sTitle.value = 'حصة مباشرة في ' + (userObj.subject || 'المادة');
            }

            attachTeacherLiveListeners();
            refreshTeacherDataViews();
            if (typeof window.onAssignmentsUpdated === 'function') window.onAssignmentsUpdated();
            if (typeof window.onCourseBundlesUpdated === 'function') window.onCourseBundlesUpdated();
            updateTeacherProviderHint();
        }

        window.switchTeacherScreen = function(viewId) {
            document.querySelectorAll('.tch-screen').forEach(el => {
                el.classList.remove('active');
                el.style.display = 'none';
            });
            const target = document.getElementById(viewId);
            if (target) {
                if (viewId === 'tch-assignments-view' && typeof window.renderTeacherAssignments === 'function') {
                    window.renderTeacherAssignments();
                }
                if (viewId === 'tch-courses-view' && typeof window.renderTeacherCourseBundles === 'function') {
                    window.renderTeacherCourseBundles();
                }
                if (viewId === 'tch-analytics-view' && typeof window.renderTeacherAnalytics === 'function') {
                    window.renderTeacherAnalytics();
                }
                target.style.display = 'block';
                setTimeout(() => target.classList.add('active'), 10);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            const map = {
                'tch-home-view': 'home',
                'tch-content-view': 'content',
                'tch-studio-view': 'studio',
                'tch-quizzes-view': 'quizzes',
                'tch-notices-view': 'notices'
            };
            const key = map[viewId] || 'home';
            document.querySelectorAll('.stu-nav-item[data-tch-nav]').forEach(btn => {
                if (!btn.classList.contains('tch-nav-live')) {
                    btn.classList.toggle('active', btn.dataset.tchNav === key);
                }
            });
        };

        window.saveTeacherOwnProfile = async function() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const name = (document.getElementById('tchProfNameInput')?.value || '').trim();
            const subject = (document.getElementById('tchProfSubjectInput')?.value || '').trim();
            const gradeCode = document.getElementById('tchProfGradeInput')?.value || 's3_sci';
            if (!name || !subject) return showToast('أدخل الاسم والمادة الدراسية أولاً.', 'warning');
            const docId = currentLoggedInUser.docId || currentLoggedInUser.id;
            try {
                await updateDoc(doc(db, "users", docId), {
                    name: name,
                    subject: subject,
                    gradeCode: gradeCode,
                    grade: gradeNames[gradeCode] || gradeCode
                });
                closeAllDrawers();
                showToast('تم تحديث بيانات المعلم في السحابة ✅', 'success');
            } catch (e) {
                showToast('حدث خطأ أثناء حفظ البيانات.', 'error');
            }
        };

        function attachTeacherLiveListeners() {
            if (unsubTchMessages) { unsubTchMessages(); unsubTchMessages = null; }
            if (unsubTchQuestions) { unsubTchQuestions(); unsubTchQuestions = null; }
            if (unsubTchHands) { unsubTchHands(); unsubTchHands = null; }

            const roomId = getTeacherRoomId();
            if (!roomId) return;

            unsubTchMessages = onSnapshot(query(collection(db, "live_classes", roomId, "messages"), orderBy("createdAt", "asc")), (snap) => {
                tchLiveMessages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderTeacherStudioFeed();
            }, (err) => console.warn("live messages listener:", err));

            unsubTchQuestions = onSnapshot(query(collection(db, "live_classes", roomId, "questions"), orderBy("createdAt", "asc")), (snap) => {
                tchLiveQuestions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderTeacherStudioFeed();
                refreshTeacherKPIs();
            }, (err) => console.warn("live subcol listener:", err));

            if (unsubTchPayments) { unsubTchPayments(); unsubTchPayments = null; }
            unsubTchHands = onSnapshot(query(collection(db, "live_classes", roomId, "hands"), orderBy("createdAt", "asc")), (snap) => {
                tchLiveHands = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderTeacherStudioFeed();
                refreshTeacherKPIs();
            }, (err) => console.warn("live subcol listener:", err));

            unsubTchPayments = onSnapshot(query(collection(db, "live_classes", roomId, "payments"), orderBy("createdAt", "desc")), (snap) => {
                tchLivePayments = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderTeacherStudioFeed();
                refreshTeacherKPIs();
            }, (err) => console.warn("live payments listener:", err));

            syncTeacherLiveRoomState();
        }

        function syncTeacherLiveRoomState() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const roomId = getTeacherRoomId();
            const found = (appData.liveClasses || []).find(c => c.docId === roomId);
            tchLiveDoc = found || null;

            const isLive = Boolean(tchLiveDoc && tchLiveDoc.isLive);
            const chatLocked = Boolean(tchLiveDoc && tchLiveDoc.chatLocked);

            if (tchLiveDoc) {
                const tInp = document.getElementById('tchSessionTitle');
                if (tInp && document.activeElement !== tInp && tchLiveDoc.title) tInp.value = tchLiveDoc.title;
                const gSel = document.getElementById('tchSessionGrade');
                if (gSel && document.activeElement !== gSel && tchLiveDoc.grade) gSel.value = tchLiveDoc.grade;
                const pSel = document.getElementById('tchSessionProvider');
                if (pSel && document.activeElement !== pSel && tchLiveDoc.provider) pSel.value = (tchLiveDoc.provider === 'zoom' ? 'meet' : tchLiveDoc.provider);
                const sInp = document.getElementById('tchSessionSource');
                if (sInp && document.activeElement !== sInp && tchLiveDoc.source) sInp.value = tchLiveDoc.source;
                const priceInp = document.getElementById('tchSessionPrice');
                if (priceInp && document.activeElement !== priceInp && tchLiveDoc.price) priceInp.value = String(tchLiveDoc.price);
                const accInp = document.getElementById('tchBankakAccount');
                if (accInp && document.activeElement !== accInp && tchLiveDoc.bankakAccount) accInp.value = tchLiveDoc.bankakAccount;
                const ownInp = document.getElementById('tchBankakOwner');
                if (ownInp && document.activeElement !== ownInp && tchLiveDoc.bankakOwnerName) ownInp.value = tchLiveDoc.bankakOwnerName;
                const noteInp = document.getElementById('tchBankakNote');
                if (noteInp && document.activeElement !== noteInp && typeof tchLiveDoc.bankakNote === 'string') noteInp.value = tchLiveDoc.bankakNote;
                const schedInp = document.getElementById('tchSessionScheduledAt');
                if (schedInp && document.activeElement !== schedInp && typeof tchLiveDoc.scheduledAt === 'string') schedInp.value = tchLiveDoc.scheduledAt;
                const seatsInp = document.getElementById('tchSessionMaxSeats');
                if (seatsInp && document.activeElement !== seatsInp && tchLiveDoc.maxSeats !== undefined) seatsInp.value = String(tchLiveDoc.maxSeats || 0);
                const bkChk = document.getElementById('tchBookingOpenCheck');
                if (bkChk && document.activeElement !== bkChk) bkChk.checked = Boolean(tchLiveDoc.bookingOpen);
                const paidFocused = [priceInp, accInp, ownInp, noteInp].includes(document.activeElement);
                if (!paidFocused) {
                    applyTeacherPaidModeUI(Boolean(tchLiveDoc.isPaid), tchLiveDoc.price || 0);
                }
                updateTeacherBookingLabelUI();
            }

            const dot = document.getElementById('tchHeaderStatusDot');
            if (dot) dot.className = isLive ? 'tch-dot-live' : 'stu-brand-dot';

            const heroLive = document.getElementById('tchHeroLivePill');
            if (heroLive) heroLive.innerText = isLive ? '🔴 الحصة المباشرة جارية الآن' : '⚪ جاهز لبدء الحصة';

            const preview = document.getElementById('tchHomeSessionPreview');
            if (preview) {
                if (tchLiveDoc) {
                    preview.innerHTML =
                        '<div><b>العنوان:</b> ' + escapeHtml(tchLiveDoc.title || 'حصة مباشرة') + '</div>' +
                        (function(){
                            const st = getLiveRoomBookingState(tchLiveDoc, '');
                            const schedTxt = tchLiveDoc.scheduledAt ? (' • 🕒 ' + escapeHtml(formatScheduledLiveTime(tchLiveDoc.scheduledAt))) : '';
                            const seatTxt = st.maxSeats > 0 ? (' • 💺 ' + st.approvedCount + ' / ' + st.maxSeats) : (' • 👥 ' + st.approvedCount + ' مقبول');
                            const bkTxt = st.isFull
                                ? '<span style="color:var(--danger);">🚫 اكتملت المقاعد</span>'
                                : (st.bookingOpen ? '<span style="color:#0284c7;">📅 الحجز المسبق مفتوح</span>' : '<span style="color:var(--text-muted);">الحجز مغلق</span>');
                            return '<div><b>الصف:</b> ' + escapeHtml(gradeNames[tchLiveDoc.grade] || tchLiveDoc.grade || '') +
                                ' &nbsp;•&nbsp; <b>الحالة:</b> ' +
                                (isLive ? '<span style="color:var(--danger);">مباشر الآن للطلاب 🔴</span>' : bkTxt) +
                                schedTxt + seatTxt + ' &nbsp;•&nbsp; ' +
                                (tchLiveDoc.isPaid ? '<span style="color:var(--secondary-dark);">💳 ' + Number(tchLiveDoc.price || 0).toLocaleString('en-US') + ' ج.س</span>' : '<span style="color:var(--success);">🆓 مجانية</span>') + '</div>';
                        })();
                } else {
                    preview.innerText = 'اضغط "إدارة البث" لإعداد رابط الحصة وبدء البث المباشر لطلابك.';
                }
            }

            const liveChip = document.getElementById('tchStageLiveChip');
            if (liveChip) {
                liveChip.innerText = isLive ? '🔴 مباشر الآن' : '⚪ وضع التحضير';
                liveChip.className = 'tch-stage-chip' + (isLive ? ' is-live' : '');
            }
            const modeChip = document.getElementById('tchStageModeChip');
            if (modeChip) {
                const pName = tchLiveDoc ? (tchLiveDoc.provider === 'youtube' ? 'YouTube Live' : (tchLiveDoc.provider === 'jitsi' ? 'Jitsi مباشر' : 'Google Meet')) : 'إعداد';
                modeChip.innerText = pName;
            }

            const bBtn = document.getElementById('tchToggleBroadcastBtn');
            if (bBtn) {
                bBtn.innerText = isLive ? '⏹️ إنهاء البث المباشر' : '🔴 بدء البث المباشر للطلاب';
                bBtn.className = 'tch-mini-btn ' + (isLive ? 'danger' : 'success');
            }
            const lBtn = document.getElementById('tchLockChatBtn');
            if (lBtn) lBtn.innerText = chatLocked ? '🔓 فتح دردشة الطلاب' : '🔒 قفل الدردشة';

            const stageEl = document.getElementById('tchStageContent');
            const stageSig = isLive + '|' + (tchLiveDoc ? tchLiveDoc.provider : '') + '|' + (tchLiveDoc ? tchLiveDoc.source : '') + '|' + (tchLiveDoc ? (tchLiveDoc.scheduledAt || '') : '');
            if (stageEl && stageEl.dataset.sig !== stageSig) {
                stageEl.dataset.sig = stageSig;
                stageEl.innerHTML = buildEmbeddedLiveStageHtml(tchLiveDoc, true);
            }

            const pinBar = document.getElementById('tchPinnedQuestionBar');
            const pinTxt = document.getElementById('tchPinnedQuestionText');
            if (pinBar && pinTxt) {
                if (tchLiveDoc && tchLiveDoc.pinnedQuestion && tchLiveDoc.pinnedQuestion.text) {
                    pinTxt.innerText = '📌 سؤال من ' + (tchLiveDoc.pinnedQuestion.sender || 'طالب') + ': ' + tchLiveDoc.pinnedQuestion.text;
                    pinBar.classList.add('visible');
                } else {
                    pinBar.classList.remove('visible');
                }
            }
        }

        window.updateTeacherProviderHint = function() {
            const p = document.getElementById('tchSessionProvider')?.value || 'youtube';
            const lbl = document.getElementById('tchSourceLabel');
            const inp = document.getElementById('tchSessionSource');
            const tip = document.getElementById('tchProviderTip');
            if (p === 'youtube') {
                if (lbl) lbl.innerText = 'رابط بث YouTube Live (أو معرّف الفيديو)';
                if (inp) inp.placeholder = 'https://youtube.com/live/... أو https://youtu.be/...';
                if (tip) tip.innerHTML = '💡 في YouTube Studio اضبط البث على <b>غير مدرج (Unlisted)</b> وفعّل <b>السماح بالتضمين</b> ثم انسخ الرابط هنا، وسيشاهد الطلاب الحصة مباشرة داخل المنصة بنفس فكرة استعراض الكتب.';
            } else if (p === 'jitsi') {
                if (lbl) lbl.innerText = 'اسم غرفة Jitsi (أحرف إنجليزية وأرقام)';
                if (inp) {
                    inp.placeholder = 'مثال: NibrasPhysics2026';
                    if (!inp.value || inp.value.indexOf('http') === 0) inp.value = 'NibrasClass_' + (currentLoggedInUser ? String(currentLoggedInUser.id || '1').replace(/[^A-Za-z0-9]/g, '') : '2026');
                }
                if (tip) tip.innerHTML = '💡 غرفة فيديو مباشرة بالكاميرا والصوت ومشاركة الشاشة، مضبوطة بـ <b>disableDeepLinking</b> حتى تفتح للطلاب داخل المتصفح بدون تنزيل تطبيق.';
            } else {
                if (lbl) lbl.innerText = 'رابط اجتماع Google Meet (أو رمز الاجتماع)';
                if (inp) inp.placeholder = 'https://meet.google.com/abc-defg-hij أو abc-defg-hij';
                if (tip) tip.innerHTML = '💡 أنشئ اجتماعاً من تطبيق <b>Google Meet</b> أو <b>meet.google.com</b> وانسخ الرابط (أو الرمز) هنا — يمنحك <b>60 دقيقة مجانية</b> ويعمل باستقرار ممتاز على الهواتف، مع بقاء الأسئلة والدردشة داخل المنصة.';
            }
        };

        window.teacherSaveSession = async function(goLive, notifyPreBooking) {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const title = (document.getElementById('tchSessionTitle')?.value || '').trim();
            const grade = document.getElementById('tchSessionGrade')?.value || getTeacherGradeCode();
            const provider = document.getElementById('tchSessionProvider')?.value || 'youtube';
            let source = (document.getElementById('tchSessionSource')?.value || '').trim();

            if (!title) return showToast('اكتب عنوان الحصة أولاً.', 'warning');
            if (provider === 'youtube' && goLive && !extractLiveYoutubeId(source)) {
                return showToast('يرجى لصق رابط بث YouTube Live صحيح أولاً.', 'error');
            }
            if (provider === 'jitsi' && !source) {
                source = 'NibrasClass_' + String(currentLoggedInUser.id || '2026').replace(/[^A-Za-z0-9]/g, '');
            }
            if (provider === 'meet') {
                const normalizedMeet = normalizeGoogleMeetUrl(source);
                if (goLive && !normalizedMeet) {
                    return showToast('يرجى إدخال رابط Google Meet صحيح (مثال: https://meet.google.com/abc-defg-hij).', 'error');
                }
                if (normalizedMeet) source = normalizedMeet;
            }

            const isPaid = (document.getElementById('tchSessionIsPaid')?.value === '1');
            const price = isPaid ? Math.max(0, Number(document.getElementById('tchSessionPrice')?.value || 0)) : 0;
            const bankakAccount = (document.getElementById('tchBankakAccount')?.value || '').trim();
            const bankakOwnerName = (document.getElementById('tchBankakOwner')?.value || '').trim();
            const bankakNote = (document.getElementById('tchBankakNote')?.value || '').trim();

            if (isPaid) {
                if (!price || price < 50) return showToast('أدخل سعر الحصة بالجنيه السوداني أولاً.', 'warning');
                if (!bankakAccount || bankakAccount.length < 5) return showToast('أدخل رقم حساب بنكك الصحيح.', 'warning');
                if (!bankakOwnerName || bankakOwnerName.length < 4) return showToast('أدخل الاسم الرباعي لصاحب حساب بنكك للتأكيد.', 'warning');
            }

            const scheduledAt = (document.getElementById('tchSessionScheduledAt')?.value || '').trim();
            const maxSeats = Math.max(0, Math.floor(Number(document.getElementById('tchSessionMaxSeats')?.value || 0)));
            const existingApproved = (tchLiveDoc && Array.isArray(tchLiveDoc.approvedStudents)) ? tchLiveDoc.approvedStudents : [];
            let bookingOpen = Boolean(document.getElementById('tchBookingOpenCheck')?.checked);
            if (notifyPreBooking) {
                if (!scheduledAt) return showToast('حدد موعد انطلاق الحصة (التاريخ والساعة) قبل فتح الحجز المسبق 📅', 'warning');
                bookingOpen = true;
            }
            if (maxSeats > 0 && existingApproved.length >= maxSeats) {
                bookingOpen = false;
            }

            const roomId = getTeacherRoomId();
            const payload = {
                teacherId: currentLoggedInUser.id,
                teacherName: currentLoggedInUser.name || 'أستاذ',
                subject: currentLoggedInUser.subject || 'مادة دراسية',
                title: title,
                grade: grade,
                provider: provider,
                source: source,
                isPaid: isPaid,
                price: price,
                bankakAccount: bankakAccount,
                bankakOwnerName: bankakOwnerName,
                bankakNote: bankakNote,
                scheduledAt: scheduledAt,
                maxSeats: maxSeats,
                bookingOpen: bookingOpen,
                approvedStudents: existingApproved,
                usedTxIds: (tchLiveDoc && Array.isArray(tchLiveDoc.usedTxIds)) ? tchLiveDoc.usedTxIds : [],
                isLive: goLive ? true : (notifyPreBooking ? false : Boolean(tchLiveDoc && tchLiveDoc.isLive)),
                chatLocked: Boolean(tchLiveDoc && tchLiveDoc.chatLocked),
                pinnedQuestion: (tchLiveDoc && tchLiveDoc.pinnedQuestion) || null,
                updatedAt: Date.now()
            };
            if (goLive) payload.startedAt = Date.now();

            try {
                await setDoc(doc(db, "live_classes", roomId), payload, { merge: true });
                if (goLive) {
                    showToast('🔴 تم تشغيل الحصة المباشرة وإبلاغ الطلاب!', 'success');
                    triggerPushNotification({
                        targetRole: 'all_students',
                        title: '🔴 حصة مباشرة الآن: ' + title,
                        body: (currentLoggedInUser.name || 'الأستاذ') + ' بدأ البث لصف ' + (gradeNames[grade] || grade) + ' — ادخل المنصة للمشاهدة!',
                        url: '/'
                    });
                } else if (notifyPreBooking) {
                    const formattedTime = formatScheduledLiveTime(scheduledAt);
                    const seatsInfo = maxSeats > 0 ? (' • المقاعد المتاحة: ' + Math.max(0, maxSeats - existingApproved.length)) : '';
                    showToast('📅 تم فتح الحجز المسبق وإرسال إشعار للطلاب!', 'success');
                    triggerPushNotification({
                        targetRole: 'all_students',
                        title: '📅 الحجز مفتوح: ' + title,
                        body: 'أ. ' + (currentLoggedInUser.name || '') + ' فتح الحجز لحصة ' + (gradeNames[grade] || grade) + ' • الموعد: ' + formattedTime + seatsInfo,
                        url: '/'
                    });
                } else {
                    showToast('تم حفظ إعدادات الحصة في السحابة 💾', 'success');
                }
            } catch (e) {
                showToast('تعذر حفظ إعدادات البث. تأكد من الاتصال بالإنترنت.', 'error');
            }
        };

        window.teacherToggleBroadcast = async function() {
            const isCurrentlyLive = Boolean(tchLiveDoc && tchLiveDoc.isLive);
            if (!isCurrentlyLive) {
                await teacherSaveSession(true);
            } else {
                const roomId = getTeacherRoomId();
                try {
                    await setDoc(doc(db, "live_classes", roomId), { isLive: false, updatedAt: Date.now() }, { merge: true });
                    showToast('تم إنهاء البث المباشر بنجاح ⏹️', 'warning');
                } catch (e) {}
            }
        };

        window.teacherToggleChatLock = async function() {
            const roomId = getTeacherRoomId();
            const nextLocked = !(tchLiveDoc && tchLiveDoc.chatLocked);
            try {
                await setDoc(doc(db, "live_classes", roomId), { chatLocked: nextLocked, updatedAt: Date.now() }, { merge: true });
                showToast(nextLocked ? 'تم قفل دردشة الطلاب مؤقتاً 🔒' : 'تم فتح دردشة الطلاب 🔓', 'warning');
            } catch (e) {}
        };

        window.teacherClearLiveFeed = async function() {
            if (!confirm('هل تريد مسح جميع رسائل وأسئلة الحصة السابقة للبدء بحصة نظيفة؟')) return;
            const roomId = getTeacherRoomId();
            try {
                for (const sub of ['messages', 'questions', 'hands']) {
                    const snap = await getDocs(collection(db, "live_classes", roomId, sub));
                    for (const d of snap.docs) {
                        await deleteDoc(d.ref);
                    }
                }
                await setDoc(doc(db, "live_classes", roomId), { pinnedQuestion: null, updatedAt: Date.now() }, { merge: true });
                showToast('تم تصفير تفاعل الحصة بنجاح 🧹', 'success');
            } catch (e) {}
        };

        window.switchTeacherStudioTab = function(tab) {
            tchActiveStudioTab = tab;
            document.getElementById('tchTabChat')?.classList.toggle('active', tab === 'chat');
            document.getElementById('tchTabQuestions')?.classList.toggle('active', tab === 'questions');
            document.getElementById('tchTabHands')?.classList.toggle('active', tab === 'hands');
            document.getElementById('tchTabPayments')?.classList.toggle('active', tab === 'payments');
            renderTeacherStudioFeed();
        };

        function renderTeacherStudioFeed() {
            const feed = document.getElementById('tchStudioFeed');
            if (!feed) return;
            const unanswered = tchLiveQuestions.filter(q => !q.answered).length;
            const qBadge = document.getElementById('tchQCount');
            if (qBadge) qBadge.innerText = String(unanswered);
            const hBadge = document.getElementById('tchHCount');
            if (hBadge) hBadge.innerText = String(tchLiveHands.length);
            const pendingPayCount = tchLivePayments.filter(p => p.status === 'pending').length;
            const pBadge = document.getElementById('tchPCount');
            if (pBadge) pBadge.innerText = String(pendingPayCount);

            let out = '';
            if (tchActiveStudioTab === 'chat') {
                if (!tchLiveMessages.length) {
                    out = '<div style="text-align:center;color:var(--text-muted);padding:28px 10px;font-size:13px;font-weight:700;">لا توجد رسائل في دردشة الحصة بعد.</div>';
                } else {
                    out = tchLiveMessages.map(m =>
                        '<div class="tch-msg-item' + (m.isTeacher ? ' is-teacher' : '') + '">' +
                            '<div class="tch-msg-head"><span>' + escapeHtml(m.sender || 'طالب') + '</span><span>' + escapeHtml(m.time || '') + '</span></div>' +
                            '<div>' + escapeHtml(m.text || '') + '</div>' +
                        '</div>'
                    ).join('');
                }
            } else if (tchActiveStudioTab === 'questions') {
                if (!tchLiveQuestions.length) {
                    out = '<div style="text-align:center;color:var(--text-muted);padding:28px 10px;font-size:13px;font-weight:700;">لا توجد أسئلة من الطلاب حتى الآن.</div>';
                } else {
                    out = tchLiveQuestions.map(q =>
                        '<div class="tch-msg-item' + (q.answered ? ' is-answered' : '') + '">' +
                            '<div class="tch-msg-head"><span>🙋 ' + escapeHtml(q.sender || 'طالب') + '</span><span>' + escapeHtml(q.time || '') + '</span></div>' +
                            '<div>' + escapeHtml(q.text || '') + '</div>' +
                            '<div class="tch-msg-actions">' +
                                '<button type="button" class="tch-mini-btn warning" onclick="teacherPinQuestion(\'' + q.id + '\')">📌 تثبيت للشرح</button>' +
                                '<button type="button" class="tch-mini-btn" onclick="teacherToggleQuestionDone(\'' + q.id + '\', ' + (!q.answered) + ')">' + (q.answered ? '↩️ إعادة فتح' : '✅ تمت الإجابة') + '</button>' +
                            '</div>' +
                        '</div>'
                    ).join('');
                }
            } else if (tchActiveStudioTab === 'hands') {
                if (!tchLiveHands.length) {
                    out = '<div style="text-align:center;color:var(--text-muted);padding:28px 10px;font-size:13px;font-weight:700;">لا يوجد طلاب يرفعون أيديهم حالياً ✋</div>';
                } else {
                    out = tchLiveHands.map(h =>
                        '<div class="tch-msg-item">' +
                            '<div class="tch-msg-head"><span>✋ ' + escapeHtml(h.sender || 'طالب') + '</span><span>' + escapeHtml(h.time || '') + '</span></div>' +
                            '<div style="font-size:12px; color:var(--text-muted);">' + escapeHtml(h.grade || '') + ' يطلب المشاركة في الحصة</div>' +
                            '<div class="tch-msg-actions">' +
                                '<button type="button" class="tch-mini-btn success" onclick="teacherHandleHand(\'' + h.id + '\', true)">🎤 السماح بالمداخلة</button>' +
                                '<button type="button" class="tch-mini-btn" onclick="teacherHandleHand(\'' + h.id + '\', false)">إزالة</button>' +
                            '</div>' +
                        '</div>'
                    ).join('');
                }
            } else {
                const bkStateTch = getLiveRoomBookingState(tchLiveDoc, '');
                const seatSummaryTxt = bkStateTch.maxSeats > 0
                    ? (' • 💺 <b>' + bkStateTch.approvedCount + '/' + bkStateTch.maxSeats + '</b>' + (bkStateTch.isFull ? ' <span style="color:var(--danger);">(مكتمل)</span>' : ''))
                    : (' • ✅ مقبولين: <b>' + bkStateTch.approvedCount + '</b>');
                const summaryHtml =
                    '<div class="bk-pay-summary">' +
                        '<span>⏳ معلّق: <b>' + pendingPayCount + '</b>' + seatSummaryTxt + '</span>' +
                        '<button type="button" class="tch-mini-btn" style="padding:4px 8px; font-size:11px;" onclick="teacherResetPaidSessionRoster()" title="تصفير قائمة المقبولين لبدء حصة جديدة">🧹 حصة جديدة</button>' +
                    '</div>';
                if (!tchLivePayments.length) {
                    out = summaryHtml + '<div style="text-align:center;color:var(--text-muted);padding:24px 10px;font-size:12.5px;font-weight:700;">لا توجد إشعارات تحويل بنكك حتى الآن 💳<br><small style="opacity:0.85;">فعّل خيار "مدفوعة عبر بنكك" في الإعدادات لاستقبال إشعارات الطلاب هنا.</small></div>';
                } else {
                    out = summaryHtml + tchLivePayments.map(p => {
                        const st = p.status || 'pending';
                        const stBadge = st === 'approved'
                            ? '<span class="bk-badge-approved">✅ مقبول</span>'
                            : (st === 'rejected' ? '<span class="bk-badge-rejected">❌ مرفوض</span>' : '<span class="bk-badge-pending">⏳ بانتظار التحقق</span>');
                        const safeId = escapeHtml(p.id);
                        const safeTx = escapeHtml(p.txId || '');
                        return '<div class="bk-pay-card is-' + st + '">' +
                            '<div class="tch-msg-head"><span>👨‍🎓 ' + escapeHtml(p.studentName || p.id) + '</span>' + stBadge + '</div>' +
                            '<div style="font-size:11.5px; color:var(--text-muted); font-weight:700;">🎓 ' + escapeHtml(p.studentGrade || '') + ' • 💵 ' + Number(p.amount || 0).toLocaleString('en-US') + ' ج.س • ' + escapeHtml(p.time || '') + '</div>' +
                            '<div class="bk-tx-chip" onclick="copyTextWithToast(\'' + safeTx + '\', \'تم نسخ رقم العملية 📋\')" title="اضغط لنسخ رقم العملية">رقم العملية: ' + safeTx + ' 📋</div>' +
                            (p.receiptDataUrl ? '<img src="' + p.receiptDataUrl + '" alt="إشعار بنكك" class="bk-receipt-thumb" onclick="openAiImageLightbox(this.src)" title="اضغط لتكبير الإشعار">' : '') +
                            (p.rejectReason ? '<div style="font-size:11.5px; color:var(--danger); font-weight:700;">سبب الرفض: ' + escapeHtml(p.rejectReason) + '</div>' : '') +
                            '<div class="tch-msg-actions">' +
                                (st !== 'approved'
                                    ? '<button type="button" class="tch-mini-btn success" onclick="teacherReviewBankakPayment(\'' + safeId + '\', \'approved\')">✅ موافقة وفتح الحصة</button>'
                                    : '<button type="button" class="tch-mini-btn warning" onclick="teacherReviewBankakPayment(\'' + safeId + '\', \'rejected\')">🚫 إلغاء الصلاحية</button>') +
                                (st === 'pending'
                                    ? '<button type="button" class="tch-mini-btn danger" onclick="teacherReviewBankakPayment(\'' + safeId + '\', \'rejected\')">❌ رفض</button>'
                                    : '') +
                            '</div>' +
                        '</div>';
                    }).join('');
                }
            }
            feed.innerHTML = out;
            if (tchActiveStudioTab !== 'payments') feed.scrollTop = feed.scrollHeight;
        }

        window.teacherSendLiveChat = async function(e) {
            e.preventDefault();
            const inp = document.getElementById('tchChatInput');
            const text = (inp?.value || '').trim();
            if (!text || !currentLoggedInUser) return;
            const roomId = getTeacherRoomId();
            inp.value = '';
            try {
                await addDoc(collection(db, "live_classes", roomId, "messages"), {
                    sender: (currentLoggedInUser.name || 'الأستاذ') + ' (الأستاذ)',
                    senderId: currentLoggedInUser.id,
                    isTeacher: true,
                    text: text,
                    time: getNowHm(),
                    createdAt: Date.now()
                });
                if (tchActiveStudioTab !== 'chat') switchTeacherStudioTab('chat');
            } catch (err) {}
        };

        window.teacherPinQuestion = async function(qId) {
            const q = tchLiveQuestions.find(x => x.id === qId);
            if (!q) return;
            const roomId = getTeacherRoomId();
            try {
                await setDoc(doc(db, "live_classes", roomId), {
                    pinnedQuestion: { id: q.id, sender: q.sender || 'طالب', text: q.text || '' },
                    updatedAt: Date.now()
                }, { merge: true });
                showToast('تم تثبيت السؤال للجميع أسفل الشاشة 📌', 'success');
            } catch (e) {}
        };

        window.teacherUnpinQuestion = async function() {
            const roomId = getTeacherRoomId();
            try {
                await setDoc(doc(db, "live_classes", roomId), { pinnedQuestion: null, updatedAt: Date.now() }, { merge: true });
            } catch (e) {}
        };

        window.teacherToggleQuestionDone = async function(qId, nextVal) {
            const roomId = getTeacherRoomId();
            try {
                await updateDoc(doc(db, "live_classes", roomId, "questions", qId), { answered: Boolean(nextVal) });
            } catch (e) {}
        };

        window.teacherHandleHand = async function(handId, allow) {
            const roomId = getTeacherRoomId();
            const target = tchLiveHands.find(h => h.id === handId);
            try {
                await deleteDoc(doc(db, "live_classes", roomId, "hands", handId));
                if (allow && target && currentLoggedInUser) {
                    await addDoc(collection(db, "live_classes", roomId, "messages"), {
                        sender: (currentLoggedInUser.name || 'الأستاذ') + ' (الأستاذ)',
                        senderId: currentLoggedInUser.id,
                        isTeacher: true,
                        text: '🎤 تفضل يا ' + (target.sender || 'بطل') + '، يمكنك طرح سؤالك أو مداخلتك الآن.',
                        time: getNowHm(),
                        createdAt: Date.now()
                    });
                }
                showToast(allow ? 'تم السماح للطالب بالمشاركة 🎤' : 'تمت إزالة الطلب.', 'success');
            } catch (e) {}
        };

        window.teacherAddMaterial = async function() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const title = (document.getElementById('tchMatTitle')?.value || '').trim();
            const category = document.getElementById('tchMatCategory')?.value || 'worksheets';
            const grade = document.getElementById('tchMatGrade')?.value || getTeacherGradeCode();
            const subject = (document.getElementById('tchMatSubject')?.value || currentLoggedInUser.subject || '').trim();
            const url = (document.getElementById('tchMatUrl')?.value || '').trim();

            if (!title || !subject || !url) return showToast('يرجى تعبئة العنوان والمادة والرابط.', 'warning');
            const btn = document.getElementById('tchAddMatBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري النشر... ⏳'; }
            try {
                await addDoc(collection(db, "books"), {
                    title: title, subject: subject, grade: grade, category: category,
                    price: 0, storageType: 'link', externalUrl: url, fileName: title, downloads: 0,
                    teacherId: currentLoggedInUser.id, teacherName: currentLoggedInUser.name || 'أستاذ',
                    date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now()
                });
                document.getElementById('tchMatTitle').value = '';
                document.getElementById('tchMatUrl').value = '';
                showToast('تم نشر الملف للطلاب في المكتبة بنجاح 📚', 'success');
            } catch (e) {
                showToast('حدث خطأ أثناء نشر الملف.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.innerText = 'نشر الملف في مقررات الطلاب فوراً 📤'; }
            }
        };

        window.addTeacherQuizQuestionCard = function() {
            const wrap = document.getElementById('tchQuizQuestionsWrap');
            if (!wrap) return;
            const idx = wrap.children.length + 1;
            const card = document.createElement('div');
            card.className = 'tch-q-card';
            card.style.cssText = 'background:var(--bg-color); border:1px solid var(--border-color); border-right:4px solid var(--pink); border-radius:14px; padding:12px; margin-bottom:10px;';
            card.innerHTML =
                '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                    '<b class="tch-q-num" style="color:var(--pink); font-size:13.5px;">سؤال رقم ' + idx + '</b>' +
                    (idx > 1 ? '<button type="button" class="tch-mini-btn danger" onclick="this.closest(\'.tch-q-card\').remove()">حذف</button>' : '') +
                '</div>' +
                '<input type="text" class="tch-input tch-q-text" placeholder="اكتب نص السؤال هنا..." style="margin-bottom:8px;">' +
                '<div class="tch-form-grid" style="margin-bottom:8px;">' +
                    '<input type="text" class="tch-input tch-q-opt" placeholder="الخيار (أ)">' +
                    '<input type="text" class="tch-input tch-q-opt" placeholder="الخيار (ب)">' +
                    '<input type="text" class="tch-input tch-q-opt" placeholder="الخيار (ج) اختياري">' +
                    '<input type="text" class="tch-input tch-q-opt" placeholder="الخيار (د) اختياري">' +
                '</div>' +
                '<select class="tch-input tch-q-correct">' +
                    '<option value="0">الإجابة الصحيحة: الخيار (أ)</option>' +
                    '<option value="1">الإجابة الصحيحة: الخيار (ب)</option>' +
                    '<option value="2">الإجابة الصحيحة: الخيار (ج)</option>' +
                    '<option value="3">الإجابة الصحيحة: الخيار (د)</option>' +
                '</select>';
            wrap.appendChild(card);
        };

        window.teacherPublishQuiz = async function() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const title = (document.getElementById('tchQzTitle')?.value || '').trim();
            const grade = document.getElementById('tchQzGrade')?.value || getTeacherGradeCode();
            const subject = (document.getElementById('tchQzSubject')?.value || currentLoggedInUser.subject || '').trim();
            const timeLimit = parseInt(document.getElementById('tchQzTime')?.value, 10) || 5;
            const pts = parseInt(document.getElementById('tchQzPts')?.value, 10) || 10;

            if (!title || !subject) return showToast('أدخل عنوان الاختبار والمادة أولاً.', 'warning');
            const cards = Array.from(document.querySelectorAll('#tchQuizQuestionsWrap .tch-q-card'));
            const questions = [];
            for (const c of cards) {
                const qText = (c.querySelector('.tch-q-text')?.value || '').trim();
                const rawOpts = Array.from(c.querySelectorAll('.tch-q-opt')).map(i => i.value.trim());
                const rawCorrect = parseInt(c.querySelector('.tch-q-correct')?.value, 10) || 0;
                const opts = [];
                let mappedCorrect = 0;
                rawOpts.forEach((txt, i) => {
                    if (txt) {
                        if (i === rawCorrect) mappedCorrect = opts.length;
                        opts.push(txt);
                    }
                });
                if (!qText || opts.length < 2) return showToast('تأكد من كتابة نص كل سؤال وخيارين على الأقل.', 'warning');
                questions.push({ text: qText, options: opts, correctIndex: mappedCorrect });
            }
            if (!questions.length) return showToast('أضف سؤالاً واحداً على الأقل.', 'warning');

            const btn = document.getElementById('tchSaveQzBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري النشر... ⏳'; }
            try {
                await addDoc(collection(db, "quizzes"), {
                    title: title, grade: grade, subject: subject, timeLimit: timeLimit, pointsPerQuestion: pts,
                    questions: questions, teacherId: currentLoggedInUser.id, teacherName: currentLoggedInUser.name || 'أستاذ',
                    date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now()
                });
                document.getElementById('tchQzTitle').value = '';
                const wrap = document.getElementById('tchQuizQuestionsWrap');
                if (wrap) { wrap.innerHTML = ''; addTeacherQuizQuestionCard(); }
                showToast('تم نشر الاختبار للطلاب بنجاح 🧠', 'success');
            } catch (e) {
                showToast('تعذر نشر الاختبار.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.innerText = '🚀 نشر الاختبار في ساحة التحديات'; }
            }
        };

        window.teacherPublishNotice = async function() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const title = (document.getElementById('tchNoticeTitle')?.value || '').trim();
            const body = (document.getElementById('tchNoticeBody')?.value || '').trim();
            if (!title || !body) return showToast('أدخل عنوان التنبيه ونصه.', 'warning');

            const btn = document.getElementById('tchAddNoticeBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري البث... 📡'; }
            const prefix = '👨‍🏫 ' + (currentLoggedInUser.name || 'أستاذ') + ' (' + (currentLoggedInUser.subject || 'المادة') + '): ';
            try {
                await addDoc(collection(db, "announcements"), {
                    title: prefix + title, content: body, teacherId: currentLoggedInUser.id,
                    teacherName: currentLoggedInUser.name || 'أستاذ', subject: currentLoggedInUser.subject || '',
                    grade: getTeacherGradeCode(), date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now()
                });
                triggerPushNotification({
                    targetRole: 'all_students',
                    title: '📢 ' + title,
                    body: (currentLoggedInUser.name || 'الأستاذ') + ': ' + body.slice(0, 160),
                    url: '/'
                });
                document.getElementById('tchNoticeTitle').value = '';
                document.getElementById('tchNoticeBody').value = '';
                showToast('تم نشر التنبيه وإرسال إشعار للطلاب 📢', 'success');
            } catch (e) {
                showToast('تعذر بث التنبيه.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.innerText = '📣 بث التنبيه وإشعار الطلاب'; }
            }
        };

        function refreshTeacherKPIs() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const myId = currentLoggedInUser.id;
            const myBooks = (appData.books || []).filter(b => b.teacherId === myId);
            const myQuizzes = (appData.quizzes || []).filter(q => q.teacherId === myId);
            const pendingQ = tchLiveQuestions.filter(q => !q.answered).length;
            const pendingP = tchLivePayments.filter(p => p.status === 'pending').length;
            const totalAlerts = pendingQ + tchLiveHands.length + pendingP;

            const kQ = document.getElementById('tchKpiQuestions');
            if (kQ) kQ.innerText = String(pendingQ);
            const kF = document.getElementById('tchKpiFiles');
            if (kF) kF.innerText = String(myBooks.length);
            const kQz = document.getElementById('tchKpiQuizzes');
            if (kQz) kQz.innerText = String(myQuizzes.length);

            const hb = document.getElementById('tchHeaderBadge');
            if (hb) {
                hb.innerText = String(totalAlerts);
                hb.style.display = totalAlerts > 0 ? 'inline-flex' : 'none';
            }
        }

        function refreshTeacherDataViews() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const myId = currentLoggedInUser.id;
            refreshTeacherKPIs();

            const myBooks = (appData.books || []).filter(b => b.teacherId === myId);
            const matLbl = document.getElementById('tchMatCountLabel');
            if (matLbl) matLbl.innerText = myBooks.length + ' ملف';
            const matWrap = document.getElementById('tchMaterialsList');
            if (matWrap) {
                matWrap.innerHTML = myBooks.length
                    ? myBooks.map(b =>
                        '<div class="item-card" style="padding:16px; border-right-color:#0f766e;">' +
                            '<div>' +
                                '<h4 style="font-size:15.5px; font-weight:900; margin-bottom:6px;">' + escapeHtml(b.title) + '</h4>' +
                                '<div style="font-size:12px; color:var(--text-muted); font-weight:700;">📘 ' + escapeHtml(b.subject || '') + ' • 🎓 ' + escapeHtml(gradeNames[b.grade] || b.grade || '') + '</div>' +
                            '</div>' +
                            '<div style="display:flex; gap:8px; margin-top:12px;">' +
                                '<a href="' + escapeHtml(b.externalUrl || '#') + '" target="_blank" rel="noopener" class="tch-mini-btn primary" style="text-decoration:none; flex:1; justify-content:center;">🔗 فتح الرابط</a>' +
                                '<button type="button" class="tch-mini-btn danger" onclick="deleteBook(\'' + b.docId + '\')">🗑️ حذف</button>' +
                            '</div>' +
                        '</div>'
                    ).join('')
                    : '<div class="adm-panel" style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700;">لم تقم بنشر أي مذكرات أو ملفات بعد.</div>';
            }

            const myQuizzes = (appData.quizzes || []).filter(q => q.teacherId === myId);
            const qzLbl = document.getElementById('tchQzCountLabel');
            if (qzLbl) qzLbl.innerText = myQuizzes.length + ' اختبار';
            const qzWrap = document.getElementById('tchQuizzesList');
            if (qzWrap) {
                qzWrap.innerHTML = myQuizzes.length
                    ? myQuizzes.map(q =>
                        '<div class="item-card" style="padding:16px; border-right-color:var(--pink);">' +
                            '<div>' +
                                '<h4 style="font-size:15.5px; font-weight:900; margin-bottom:6px;">🧠 ' + escapeHtml(q.title) + '</h4>' +
                                '<div style="font-size:12px; color:var(--text-muted); font-weight:700;">📘 ' + escapeHtml(q.subject || '') + ' • 🎓 ' + escapeHtml(gradeNames[q.grade] || q.grade || '') + ' • ❓ ' + ((q.questions && q.questions.length) || 0) + ' أسئلة</div>' +
                            '</div>' +
                            '<div style="display:flex; justify-content:flex-end; margin-top:12px;">' +
                                '<button type="button" class="tch-mini-btn danger" onclick="deleteQuiz(\'' + q.docId + '\')">🗑️ حذف الاختبار</button>' +
                            '</div>' +
                        '</div>'
                    ).join('')
                    : '<div class="adm-panel" style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700;">لم تقم بنشر أي اختبارات بعد.</div>';
            }

            const myNotices = (appData.announcements || []).filter(a => a.teacherId === myId);
            const ntWrap = document.getElementById('tchNoticesList');
            if (ntWrap) {
                ntWrap.innerHTML = myNotices.length
                    ? myNotices.map(a =>
                        '<div class="item-card" style="padding:16px; border-right-color:var(--secondary);">' +
                            '<div>' +
                                '<h4 style="font-size:15px; font-weight:900; margin-bottom:6px;">' + escapeHtml(a.title) + '</h4>' +
                                '<p style="font-size:13px; color:var(--text-muted); font-weight:600; line-height:1.6;">' + escapeHtml(a.content || '') + '</p>' +
                            '</div>' +
                            '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px;">' +
                                '<span style="font-size:11.5px; color:var(--text-muted); font-weight:700;">📅 ' + escapeHtml(a.date || '') + '</span>' +
                                '<button type="button" class="tch-mini-btn danger" onclick="deleteAd(\'' + a.docId + '\')">🗑️ حذف</button>' +
                            '</div>' +
                        '</div>'
                    ).join('')
                    : '<div class="adm-panel" style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700;">لا توجد تنبيهات منشورة من قبلك بعد.</div>';
            }
        }

        function onLiveClassesUpdated() {
            if (currentLoggedInUser && currentLoggedInUser.role === 'teacher') {
                syncTeacherLiveRoomState();
            }
            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                renderStudentLiveHomeBanner();
                if (document.getElementById('studentLiveClassModal')?.classList.contains('active')) {
                    if (stuActiveLiveRoomId) {
                        syncStudentActiveLiveRoom();
                    } else {
                        renderStudentLiveList();
                    }
                }
            }
        }

        function renderStudentLiveHomeBanner() {
            const slot = document.getElementById('stu-live-banner-slot');
            const pill = document.getElementById('stuQuickLivePill');
            if (!slot) return;

            const allRooms = appData.liveClasses || [];
            const activeList = allRooms.filter(c => c.isLive);
            const myGradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
            const myStuId = currentLoggedInUser ? String(currentLoggedInUser.id || '') : '';
            const myGradeLive = activeList.find(c => c.grade === myGradeCode) || activeList[0] || null;

            // الحصص المجدولة / المفتوح حجزها قبل البث (خاصة بصف الطالب أو محجوزة له)
            const scheduledCandidates = allRooms.filter(c => {
                if (c.isLive) return false;
                const st = getLiveRoomBookingState(c, myStuId);
                return st.isApproved || st.bookingOpen || Boolean(c.scheduledAt);
            }).sort((a, b) => {
                const aAp = getLiveRoomBookingState(a, myStuId).isApproved ? 1 : 0;
                const bAp = getLiveRoomBookingState(b, myStuId).isApproved ? 1 : 0;
                if (bAp !== aAp) return bAp - aAp;
                const aG = a.grade === myGradeCode ? 1 : 0;
                const bG = b.grade === myGradeCode ? 1 : 0;
                if (bG !== aG) return bG - aG;
                return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
            const featuredUpcoming = scheduledCandidates[0] || null;
            const openPrebookCount = scheduledCandidates.filter(c => {
                const st = getLiveRoomBookingState(c, myStuId);
                return st.bookingOpen && !st.isFull;
            }).length;

            if (pill) {
                if (activeList.length > 0) {
                    pill.innerHTML = '<span class="tch-dot-live"></span> بث مباشر (' + activeList.length + ')';
                } else if (openPrebookCount > 0) {
                    pill.innerHTML = '📅 حجز مفتوح (' + openPrebookCount + ')';
                } else {
                    pill.innerHTML = '🎥 الحصص الأونلاين';
                }
            }

            if (typeof updateStudentFloatingLiveAlert === 'function') {
                updateStudentFloatingLiveAlert(myGradeLive);
            }

            let htmlBlocks = '';

            if (myGradeLive) {
                htmlBlocks +=
                    '<div class="stu-live-banner" onclick="openStudentLiveClassesModal(\'' + myGradeLive.docId + '\')">' +
                        '<div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">' +
                            '<div style="width:42px; height:42px; border-radius:13px; background:#ef4444; color:#fff; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0;">🎥</div>' +
                            '<div style="min-width:0;">' +
                                '<div style="display:flex; align-items:center; gap:6px; font-size:12px; font-weight:900; color:#ef4444;">' +
                                    '<span class="tch-dot-live"></span><span>حصة مباشرة الآن' + (activeList.length > 1 ? ' (+' + (activeList.length - 1) + ' أخرى)' : '') + '</span>' +
                                '</div>' +
                                '<div style="font-size:14.5px; font-weight:900; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(myGradeLive.title || 'حصة مباشرة') + '</div>' +
                                '<div style="font-size:12px; font-weight:700; color:var(--text-muted);">👨‍🏫 ' + escapeHtml(myGradeLive.teacherName || 'الأستاذ') + ' • ' + escapeHtml(gradeNames[myGradeLive.grade] || myGradeLive.grade || '') + '</div>' +
                            '</div>' +
                        '</div>' +
                        '<span class="tch-mini-btn danger" style="flex-shrink:0; padding:8px 13px;">دخول الآن ↗️</span>' +
                    '</div>';
            }

            if (featuredUpcoming) {
                const st = getLiveRoomBookingState(featuredUpcoming, myStuId);
                const timeStr = featuredUpcoming.scheduledAt ? formatScheduledLiveTime(featuredUpcoming.scheduledAt) : 'يُحدد قريباً';
                const extraCount = scheduledCandidates.length > 1 ? (' (+' + (scheduledCandidates.length - 1) + ')') : '';
                const bannerCls = st.isApproved ? ' is-reserved' : (st.isFull ? ' is-full' : '');
                const iconBg = st.isApproved ? 'linear-gradient(135deg,#10b981,#059669)' : (st.isFull ? 'linear-gradient(135deg,#ef4444,#b91c1c)' : 'linear-gradient(135deg,#0284c7,#06b6d4)');
                const iconChar = st.isApproved ? '✅' : (st.isFull ? '🚫' : '📅');
                const kickerHtml = st.isApproved
                    ? '<span style="color:var(--success);">✅ تذكير: مقعدك محجوز للحصة القادمة' + extraCount + '</span>'
                    : (st.isFull
                        ? '<span style="color:var(--danger);">🚫 اكتملت المقاعد للحصة القادمة</span>'
                        : '<span style="color:#0284c7;">📅 الحجز المسبق مفتوح الآن' + extraCount + '</span>');
                const seatsSub = st.maxSeats > 0
                    ? (st.isFull ? ' • اكتمل العدد (' + st.maxSeats + '/' + st.maxSeats + ')' : ' • متبقي ' + st.seatsLeft + ' من ' + st.maxSeats + ' مقعد')
                    : '';
                const ctaBtn = st.isApproved
                    ? '<span class="tch-mini-btn success" style="flex-shrink:0; padding:8px 12px;">عرض التذكير</span>'
                    : (st.isFull
                        ? '<span class="tch-mini-btn" style="flex-shrink:0; padding:8px 12px; opacity:0.75;">مكتمل</span>'
                        : '<span class="tch-mini-btn primary" style="flex-shrink:0; padding:8px 12px;">احجز الآن ↗️</span>');

                htmlBlocks +=
                    '<div class="stu-prebook-banner' + bannerCls + '" onclick="openStudentLiveClassesModal(\'' + featuredUpcoming.docId + '\')">' +
                        '<div style="display:flex; align-items:center; gap:11px; min-width:0; flex:1;">' +
                            '<div style="width:42px; height:42px; border-radius:13px; background:' + iconBg + '; color:#fff; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0;">' + iconChar + '</div>' +
                            '<div style="min-width:0;">' +
                                '<div style="font-size:12px; font-weight:900;">' + kickerHtml + '</div>' +
                                '<div style="font-size:14.5px; font-weight:900; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(featuredUpcoming.title || 'حصة قادمة') + '</div>' +
                                '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">🕒 ' + escapeHtml(timeStr) + ' • 👨‍🏫 ' + escapeHtml(featuredUpcoming.teacherName || 'الأستاذ') + seatsSub + '</div>' +
                            '</div>' +
                        '</div>' +
                        ctaBtn +
                    '</div>';
            }

            if (!htmlBlocks) {
                slot.style.display = 'none';
                slot.innerHTML = '';
                return;
            }
            slot.style.display = 'block';
            slot.innerHTML = htmlBlocks;
        }

        window.openStudentLiveClassesModal = function(directRoomId) {
            if (typeof hideFloatingLiveAlertEl === 'function') hideFloatingLiveAlertEl();
            const m = document.getElementById('studentLiveClassModal');
            if (!m) return;
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
            if (directRoomId) {
                enterStudentLiveRoom(directRoomId);
            } else {
                leaveStudentLiveRoom();
                renderStudentLiveList();
            }
        };

        window.closeStudentLiveClassesModal = function() {
            detachStudentLiveRoomListeners();
            stuActiveLiveRoomId = null;
            const m = document.getElementById('studentLiveClassModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };

        function detachStudentLiveRoomListeners() {
            if (unsubStuLiveMsgs) { unsubStuLiveMsgs(); unsubStuLiveMsgs = null; }
            if (unsubStuLiveQs) { unsubStuLiveQs(); unsubStuLiveQs = null; }
            if (unsubStuLiveHands) { unsubStuLiveHands(); unsubStuLiveHands = null; }
            if (unsubStuMyPayment) { unsubStuMyPayment(); unsubStuMyPayment = null; }
            stuMyPaymentDoc = null;
            stuSelectedReceiptDataUrl = '';
            stuSelectedReceiptKb = 0;
            const mount = document.getElementById('stuLiveVideoMount');
            if (mount) { mount.innerHTML = ''; mount.dataset.sig = ''; }
        }

        function renderStudentLiveList() {
            const container = document.getElementById('stuLiveListContainer');
            if (!container) return;
            const myGradeCode = currentLoggedInUser ? (reverseGradeNames[currentLoggedInUser.grade] || '') : '';
            const rooms = (appData.liveClasses || []).slice().sort((a, b) => {
                const aMatch = a.grade === myGradeCode ? 1 : 0;
                const bMatch = b.grade === myGradeCode ? 1 : 0;
                if (Boolean(b.isLive) !== Boolean(a.isLive)) return b.isLive ? 1 : -1;
                if (bMatch !== aMatch) return bMatch - aMatch;
                return (b.updatedAt || 0) - (a.updatedAt || 0);
            });

            if (!rooms.length) {
                container.innerHTML =
                    '<div class="adm-panel" style="text-align:center; padding:34px 18px;">' +
                        '<div style="font-size:46px; margin-bottom:10px;">🎥</div>' +
                        '<h4 style="font-size:17px; font-weight:900; margin-bottom:6px;">لا توجد حصص أونلاين مجدولة حالياً</h4>' +
                        '<p style="font-size:13.5px; color:var(--text-muted); font-weight:700;">فور بدء أي أستاذ لحصة مباشرة، ستظهر هنا فوراً مع إشعار تنبيهي لتشاهدها مباشرة داخل المنصة.</p>' +
                    '</div>';
                return;
            }

            const myStuId = currentLoggedInUser ? String(currentLoggedInUser.id || '') : '';
            container.innerHTML = rooms.map(r => {
                const isLive = Boolean(r.isLive);
                const gLabel = gradeNames[r.grade] || r.grade || '';
                const isMyGrade = r.grade === myGradeCode;
                const isPaid = Boolean(r.isPaid);
                const st = getLiveRoomBookingState(r, myStuId);
                const hasAccess = isStudentAllowedInRoom(r);
                const schedStr = r.scheduledAt ? formatScheduledLiveTime(r.scheduledAt) : '';

                const statusBadge = isLive
                    ? '<span style="display:inline-flex; align-items:center; gap:5px; font-size:11.5px; font-weight:900; color:#ef4444; background:var(--danger-light); padding:3px 9px; border-radius:999px;"><span class="tch-dot-live"></span>مباشر الآن</span>'
                    : (st.isFull
                        ? '<span class="bk-badge-full">🚫 اكتملت المقاعد</span>'
                        : (st.bookingOpen
                            ? '<span class="bk-badge-open">📅 الحجز مفتوح</span>'
                            : '<span style="font-size:11.5px; font-weight:800; color:var(--text-muted); background:var(--bg-color); padding:3px 9px; border-radius:999px;">⚪ بانتظار البث</span>'));

                const priceBadge = !isPaid
                    ? (st.isApproved
                        ? '<span class="bk-badge-approved">✅ مجانية • مقعدك محجوز</span>'
                        : '<span class="bk-badge-free">🆓 مجانية</span>')
                    : (st.isApproved
                        ? '<span class="bk-badge-approved">✅ مدفوعة • تم التفعيل</span>'
                        : '<span class="bk-badge-paid">💳 مدفوعة • ' + Number(r.price || 0).toLocaleString('en-US') + ' ج.س</span>');

                const timeBadge = schedStr ? '<span class="bk-badge-time">🕒 ' + escapeHtml(schedStr) + '</span>' : '';
                const seatsBadge = st.maxSeats > 0
                    ? '<span class="bk-seats-pill' + (!st.isFull && st.seatsLeft <= 5 ? ' is-low' : '') + '">💺 ' + (st.isFull ? ('مكتمل (' + st.maxSeats + '/' + st.maxSeats + ')') : ('متبقي ' + st.seatsLeft + ' من ' + st.maxSeats)) + '</span>'
                    : '';

                const seatBarHtml = st.maxSeats > 0
                    ? '<div class="bk-seat-bar-track"><div class="bk-seat-bar-fill' + (st.isFull ? ' is-full' : '') + '" style="width:' + Math.min(100, Math.round((st.approvedCount / st.maxSeats) * 100)) + '%;"></div></div>'
                    : '';

                let actionBtnHtml = '';
                if (hasAccess) {
                    const lbl = isLive ? '🎥 مشاهدة الحصة الآن' : (st.isApproved ? '✅ مقعدك محجوز • الغرفة' : '🚪 دخول الغرفة');
                    const cls = isLive ? 'danger' : (st.isApproved ? 'success' : 'primary');
                    actionBtnHtml = '<button type="button" class="tch-mini-btn ' + cls + '" style="padding:10px 16px; font-size:13px;" onclick="enterStudentLiveRoom(\'' + r.docId + '\')">' + lbl + '</button>';
                } else if (st.isFull && !isPaid) {
                    actionBtnHtml = '<button type="button" class="tch-mini-btn" style="padding:10px 14px; font-size:12.5px; opacity:0.65; cursor:not-allowed;" disabled>🚫 اكتملت المقاعد</button>';
                } else if (!isPaid && st.bookingOpen && !st.isFull) {
                    actionBtnHtml = '<button type="button" class="tch-mini-btn primary" style="padding:10px 16px; font-size:13px;" onclick="studentReserveFreeSeat(\'' + r.docId + '\')">📅 احجز مقعدك مجاناً</button>';
                } else if (isPaid) {
                    const paidLbl = st.isFull ? '🚫 اكتملت المقاعد' : (!st.bookingOpen && !isLive ? '🔒 الحجز مغلق' : '💳 حجز عبر بنكك');
                    const paidCls = (st.isFull || (!st.bookingOpen && !isLive)) ? '' : 'warning';
                    actionBtnHtml = '<button type="button" class="tch-mini-btn ' + paidCls + '" style="padding:10px 16px; font-size:13px;" onclick="enterStudentLiveRoom(\'' + r.docId + '\')">' + paidLbl + '</button>';
                } else {
                    actionBtnHtml = '<button type="button" class="tch-mini-btn" style="padding:10px 14px; font-size:12.5px; opacity:0.65; cursor:not-allowed;" disabled>🔒 الحجز مغلق</button>';
                }

                return '<div class="stu-live-room-card' + (isLive ? ' is-live-now' : '') + '">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:5px;">' +
                            statusBadge + priceBadge + timeBadge + seatsBadge +
                            (isMyGrade ? '<span style="font-size:11px; font-weight:900; color:var(--primary); background:var(--primary-light); padding:3px 9px; border-radius:999px;">صفك</span>' : '') +
                        '</div>' +
                        '<div style="font-size:15.5px; font-weight:900; color:var(--text-dark); margin-bottom:3px;">' + escapeHtml(r.title || 'حصة مباشرة') + '</div>' +
                        '<div style="font-size:12.5px; font-weight:700; color:var(--text-muted);">👨‍🏫 ' + escapeHtml(r.teacherName || 'الأستاذ') + ' • 📘 ' + escapeHtml(r.subject || '') + ' • 🎓 ' + escapeHtml(gLabel) + '</div>' +
                        seatBarHtml +
                    '</div>' +
                    actionBtnHtml +
                '</div>';
            }).join('');
        }

        function isStudentAllowedInRoom(session) {
            if (!session) return true;
            const myId = currentLoggedInUser ? String(currentLoggedInUser.id || '') : '';
            const approved = Array.isArray(session.approvedStudents) && session.approvedStudents.includes(myId);
            if (session.isPaid) return approved;
            // للحصص المجانية: إذا حدد المعلم حداً أقصى للمقاعد أو فتح حجزاً مسبقاً قبل البث، يلزم حجز مقعد مجاني
            const maxSeats = Math.max(0, Number(session.maxSeats || 0));
            if (maxSeats > 0) return approved;
            if (!session.isLive && session.bookingOpen) return approved;
            return true;
        }

        function attachStudentLiveStreamListeners(roomId) {
            if (unsubStuLiveMsgs) return;
            unsubStuLiveMsgs = onSnapshot(query(collection(db, "live_classes", roomId, "messages"), orderBy("createdAt", "asc")), (snap) => {
                stuLiveMessages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderStudentLiveFeed();
            }, (err) => console.warn("student live listener:", err));

            unsubStuLiveQs = onSnapshot(query(collection(db, "live_classes", roomId, "questions"), orderBy("createdAt", "asc")), (snap) => {
                stuLiveQuestions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                renderStudentLiveFeed();
            }, (err) => console.warn("student live listener:", err));

            unsubStuLiveHands = onSnapshot(collection(db, "live_classes", roomId, "hands"), (snap) => {
                stuLiveHands = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                const myHand = currentLoggedInUser && stuLiveHands.some(h => h.id === currentLoggedInUser.id);
                const btn = document.getElementById('stuRaiseHandBtn');
                if (btn) btn.innerText = myHand ? '✋ تم رفع يدك (إلغاء)' : '✋ رفع اليد';
            });
        }

        window.enterStudentLiveRoom = function(roomId) {
            detachStudentLiveRoomListeners();
            stuActiveLiveRoomId = roomId;
            document.getElementById('stuLiveListPane').style.display = 'none';
            document.getElementById('stuLiveBackBtn').style.display = 'inline-flex';

            if (currentLoggedInUser && currentLoggedInUser.id) {
                unsubStuMyPayment = onSnapshot(doc(db, "live_classes", roomId, "payments", String(currentLoggedInUser.id)), (snap) => {
                    stuMyPaymentDoc = snap.exists() ? { id: snap.id, ...snap.data() } : null;
                    syncStudentActiveLiveRoom();
                }, (err) => console.warn("student payment listener:", err));
            }

            syncStudentActiveLiveRoom();
        };

        window.leaveStudentLiveRoom = function() {
            detachStudentLiveRoomListeners();
            stuActiveLiveRoomId = null;
            document.getElementById('stuLiveListPane').style.display = 'block';
            const pw = document.getElementById('stuLivePaywallPane');
            if (pw) pw.style.display = 'none';
            document.getElementById('stuLiveRoomPane').style.display = 'none';
            document.getElementById('stuLiveBackBtn').style.display = 'none';
            document.getElementById('stuLiveModalHeading').innerText = '🎥 الحصص المباشرة الأونلاين';
            renderStudentLiveList();
        };

        function syncStudentActiveLiveRoom() {
            if (!stuActiveLiveRoomId) return;
            const session = (appData.liveClasses || []).find(c => c.docId === stuActiveLiveRoomId);
            if (!session) return;

            const pwPane = document.getElementById('stuLivePaywallPane');
            const roomPane = document.getElementById('stuLiveRoomPane');
            const allowed = isStudentAllowedInRoom(session);

            if (!allowed) {
                document.getElementById('stuLiveModalHeading').innerText = '💳 حجز الحصة عبر بنكك';
                if (roomPane) roomPane.style.display = 'none';
                const mount = document.getElementById('stuLiveVideoMount');
                if (mount) { mount.innerHTML = ''; mount.dataset.sig = ''; }
                if (pwPane) {
                    pwPane.style.display = 'block';
                    renderStudentBankakPaywall(session);
                }
                return;
            }

            const wasOnPaywall = Boolean(pwPane && pwPane.style.display !== 'none');
            if (pwPane) pwPane.style.display = 'none';
            if (roomPane) roomPane.style.display = 'block';
            attachStudentLiveStreamListeners(stuActiveLiveRoomId);
            if (wasOnPaywall) {
                showToast('🎉 تم تأكيد تحويل بنكك! أهلاً بك في الحصة المباشرة.', 'success');
            }

            document.getElementById('stuLiveModalHeading').innerText = '🎥 ' + (session.title || 'حصة مباشرة');
            const chip = document.getElementById('stuLiveChip');
            if (chip) {
                chip.innerText = session.isLive ? '🔴 مباشر الآن' : '⚪ بانتظار الأستاذ';
                chip.className = 'tch-stage-chip' + (session.isLive ? ' is-live' : '');
            }
            const mChip = document.getElementById('stuLiveModeChip');
            if (mChip) {
                mChip.innerText = session.provider === 'youtube' ? 'YouTube Live' : (session.provider === 'jitsi' ? 'فيديو مباشر' : 'Google Meet');
            }

            const mount = document.getElementById('stuLiveVideoMount');
            const sig = Boolean(session.isLive) + '|' + (session.provider || '') + '|' + (session.source || '') + '|' + (session.scheduledAt || '');
            if (mount && mount.dataset.sig !== sig) {
                mount.dataset.sig = sig;
                mount.innerHTML = buildEmbeddedLiveStageHtml(session, false);
            }

            const pinBar = document.getElementById('stuLivePinnedBar');
            const pinTxt = document.getElementById('stuLivePinnedText');
            if (pinBar && pinTxt) {
                if (session.pinnedQuestion && session.pinnedQuestion.text) {
                    pinTxt.innerText = '📌 سؤال مثبت من ' + (session.pinnedQuestion.sender || 'طالب') + ': ' + session.pinnedQuestion.text;
                    pinBar.classList.add('visible');
                } else {
                    pinBar.classList.remove('visible');
                }
            }

            const inp = document.getElementById('stuLiveMsgInput');
            const sBtn = document.getElementById('stuLiveSendBtn');
            const locked = Boolean(session.chatLocked) && stuActiveLiveTab === 'chat';
            if (inp) {
                inp.disabled = locked;
                inp.placeholder = locked
                    ? 'الأستاذ أوقف الدردشة مؤقتاً (يمكنك كتابة سؤالك في تبويب اسأل الأستاذ)'
                    : (stuActiveLiveTab === 'chat' ? 'اكتب تعليقك في دردشة الحصة...' : 'اكتب سؤالك للأستاذ هنا...');
            }
            if (sBtn) sBtn.disabled = locked;
        }

        window.switchStudentLiveTab = function(tab) {
            stuActiveLiveTab = tab;
            document.getElementById('stuTabChat')?.classList.toggle('active', tab === 'chat');
            document.getElementById('stuTabQuestions')?.classList.toggle('active', tab === 'questions');
            syncStudentActiveLiveRoom();
            renderStudentLiveFeed();
        };

        function renderStudentLiveFeed() {
            const feed = document.getElementById('stuLiveFeed');
            if (!feed) return;
            const list = stuActiveLiveTab === 'chat' ? stuLiveMessages : stuLiveQuestions;
            if (!list.length) {
                feed.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:26px 10px;font-size:13px;font-weight:700;">' +
                    (stuActiveLiveTab === 'chat' ? 'أهلاً بك في دردشة الحصة!' : 'اكتب أي سؤال وسيصل مباشرة لشاشة الأستاذ 🙋') +
                    '</div>';
                return;
            }
            feed.innerHTML = list.map(m =>
                '<div class="tch-msg-item' + (m.isTeacher ? ' is-teacher' : '') + (m.answered ? ' is-answered' : '') + '">' +
                    '<div class="tch-msg-head"><span>' + escapeHtml(m.sender || 'طالب') + '</span><span>' + escapeHtml(m.time || '') + '</span></div>' +
                    '<div>' + escapeHtml(m.text || '') + '</div>' +
                '</div>'
            ).join('');
            feed.scrollTop = feed.scrollHeight;
        }

        window.studentSendLiveInteraction = async function(e) {
            e.preventDefault();
            if (!stuActiveLiveRoomId || !currentLoggedInUser) return;
            const inp = document.getElementById('stuLiveMsgInput');
            const text = (inp?.value || '').trim();
            if (!text) return;

            const session = (appData.liveClasses || []).find(c => c.docId === stuActiveLiveRoomId);
            if (stuActiveLiveTab === 'chat' && session && session.chatLocked) {
                return showToast('الأستاذ أوقف الدردشة مؤقتاً. اطرح سؤالك في تبويب الأسئلة.', 'warning');
            }

            inp.value = '';
            const colName = stuActiveLiveTab === 'chat' ? 'messages' : 'questions';
            const payload = {
                sender: currentLoggedInUser.name || 'طالب',
                senderId: currentLoggedInUser.id,
                isTeacher: false,
                text: text,
                time: getNowHm(),
                createdAt: Date.now()
            };
            if (colName === 'questions') payload.answered = false;

            try {
                await addDoc(collection(db, "live_classes", stuActiveLiveRoomId, colName), payload);
                if (colName === 'questions') showToast('تم إرسال سؤالك للأستاذ 🙋', 'success');
            } catch (err) {}
        };

        window.studentSendQuickReaction = async function(text) {
            if (!stuActiveLiveRoomId || !currentLoggedInUser) return;
            const session = (appData.liveClasses || []).find(c => c.docId === stuActiveLiveRoomId);
            if (session && session.chatLocked) return showToast('الدردشة مغلقة مؤقتاً أثناء الشرح.', 'warning');
            try {
                await addDoc(collection(db, "live_classes", stuActiveLiveRoomId, "messages"), {
                    sender: currentLoggedInUser.name || 'طالب',
                    senderId: currentLoggedInUser.id,
                    isTeacher: false,
                    text: text,
                    time: getNowHm(),
                    createdAt: Date.now()
                });
            } catch (e) {}
        };

        window.studentToggleRaiseHand = async function() {
            if (!stuActiveLiveRoomId || !currentLoggedInUser) return;
            const myId = currentLoggedInUser.id;
            const ref = doc(db, "live_classes", stuActiveLiveRoomId, "hands", myId);
            const alreadyRaised = stuLiveHands.some(h => h.id === myId);
            try {
                if (alreadyRaised) {
                    await deleteDoc(ref);
                    showToast('تم إنزال يدك.', 'warning');
                } else {
                    await setDoc(ref, {
                        sender: currentLoggedInUser.name || 'طالب',
                        studentId: myId,
                        grade: currentLoggedInUser.grade || '',
                        time: getNowHm(),
                        createdAt: Date.now()
                    });
                    showToast('✋ تم إرسال طلب رفع اليد للأستاذ!', 'success');
                }
            } catch (e) {}
        };




        // ===== V18: Floating Live Class Alert (All Screens) & Network Status Monitor =====
        let stuFlaActiveRoomId = null;
        let stuFlaActiveSig = '';
        let stuFlaLastChimedSig = '';
        let nibrasNetHideTimer = null;

        function playSoftLiveChime() {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                if (ctx.state === 'suspended') { ctx.close().catch(() => {}); return; }
                const now = ctx.currentTime;
                [659.25, 880].forEach((freq, i) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, now + i * 0.14);
                    gain.gain.setValueAtTime(0.0001, now + i * 0.14);
                    gain.gain.exponentialRampToValueAtTime(0.07, now + i * 0.14 + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.24);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(now + i * 0.14);
                    osc.stop(now + i * 0.14 + 0.26);
                });
                setTimeout(() => { try { ctx.close(); } catch (e) {} }, 700);
            } catch (e) {}
        }

        function hideFloatingLiveAlertEl() {
            const el = document.getElementById('stuFloatingLiveAlert');
            if (el) el.classList.remove('is-visible');
        }

        function updateStudentFloatingLiveAlert(liveRoom) {
            const el = document.getElementById('stuFloatingLiveAlert');
            if (!el) return;
            const isStudentDash = currentLoggedInUser && currentLoggedInUser.role === 'student';
            const modalOpen = Boolean(document.getElementById('studentLiveClassModal')?.classList.contains('active'));
            const homeActive = Boolean(document.getElementById('student-home-view')?.classList.contains('active'));

            if (!isStudentDash || !liveRoom || !liveRoom.isLive || modalOpen) {
                hideFloatingLiveAlertEl();
                return;
            }

            const sig = liveRoom.docId + '_' + (liveRoom.startedAt || liveRoom.updatedAt || '1');
            let dismissedSig = '';
            try { dismissedSig = sessionStorage.getItem('nibras_dismissed_live_sig') || ''; } catch (e) {}
            if (dismissedSig === sig) {
                hideFloatingLiveAlertEl();
                return;
            }

            // On the home screen, the inline banner already shows prominently; show floating alert on sub-screens OR when a brand-new session starts
            if (homeActive && stuFlaLastChimedSig === sig) {
                hideFloatingLiveAlertEl();
                return;
            }

            stuFlaActiveRoomId = liveRoom.docId;
            stuFlaActiveSig = sig;
            const titleEl = document.getElementById('stuFlaTitle');
            const subEl = document.getElementById('stuFlaSub');
            if (titleEl) titleEl.innerText = liveRoom.title || 'حصة مباشرة الآن';
            if (subEl) subEl.innerText = '👨‍🏫 ' + (liveRoom.teacherName || 'الأستاذ') + ' • ' + (gradeNames[liveRoom.grade] || liveRoom.grade || '');
            el.classList.add('is-visible');

            if (stuFlaLastChimedSig !== sig) {
                stuFlaLastChimedSig = sig;
                playSoftLiveChime();
            }
        }

        window.joinFloatingLiveAlert = function() {
            const rid = stuFlaActiveRoomId;
            hideFloatingLiveAlertEl();
            if (rid) openStudentLiveClassesModal(rid);
            else openStudentLiveClassesModal();
        };

        window.dismissFloatingLiveAlert = function() {
            if (stuFlaActiveSig) {
                try { sessionStorage.setItem('nibras_dismissed_live_sig', stuFlaActiveSig); } catch (e) {}
            }
            hideFloatingLiveAlertEl();
        };

        function initNetworkStatusMonitor() {
            const bar = document.getElementById('nibrasNetBanner');
            if (!bar) return;

            const showNetState = (online) => {
                if (nibrasNetHideTimer) { clearTimeout(nibrasNetHideTimer); nibrasNetHideTimer = null; }
                if (!online) {
                    bar.className = 'nibras-net-banner is-offline is-visible';
                    bar.innerText = '📡 انقطع الاتصال بالإنترنت — ستعود المزامنة تلقائياً فور توفر الشبكة';
                } else {
                    bar.className = 'nibras-net-banner is-online is-visible';
                    bar.innerText = '✅ عاد الاتصال بالإنترنت — تم استئناف المزامنة السحابية';
                    nibrasNetHideTimer = setTimeout(() => {
                        bar.classList.remove('is-visible');
                    }, 3400);
                }
            };

            window.addEventListener('offline', () => showNetState(false));
            window.addEventListener('online', () => showNetState(true));
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                showNetState(false);
            }
        }


        // =========================================================================
        // V30: Pre-Booking Helpers (موعد الحصة، الحجز المسبق، وحد المقاعد التلقائي)
        // =========================================================================
        function formatScheduledLiveTime(isoLocalStr) {
            const raw = String(isoLocalStr || '').trim();
            if (!raw) return '';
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

        function getLiveRoomBookingState(room, studentId) {
            const r = room || {};
            const approved = Array.isArray(r.approvedStudents) ? r.approvedStudents : [];
            const approvedCount = approved.length;
            const maxSeats = Math.max(0, Math.floor(Number(r.maxSeats || 0)));
            const isFull = maxSeats > 0 && approvedCount >= maxSeats;
            const seatsLeft = maxSeats > 0 ? Math.max(0, maxSeats - approvedCount) : null;
            const isApproved = Boolean(studentId && approved.includes(String(studentId)));
            const bookingOpen = Boolean(r.bookingOpen) && !isFull;
            return { approvedCount, maxSeats, isFull, seatsLeft, isApproved, bookingOpen };
        }

        window.updateTeacherBookingLabelUI = function() {
            const bkChk = document.getElementById('tchBookingOpenCheck');
            const seatsInp = document.getElementById('tchSessionMaxSeats');
            const lbl = document.getElementById('tchBookingStatusLbl');
            const counter = document.getElementById('tchSeatsCounterPill');
            const approvedCount = (tchLiveDoc && Array.isArray(tchLiveDoc.approvedStudents)) ? tchLiveDoc.approvedStudents.length : 0;
            const maxSeats = Math.max(0, Math.floor(Number(seatsInp?.value || 0)));
            const isFull = maxSeats > 0 && approvedCount >= maxSeats;
            const isOpen = Boolean(bkChk?.checked) && !isFull;

            if (lbl) {
                if (isFull) {
                    lbl.className = 'bk-badge-full';
                    lbl.innerText = '🚫 اكتملت المقاعد (مغلق تلقائياً)';
                } else if (isOpen) {
                    lbl.className = 'bk-badge-open';
                    lbl.innerText = '📅 الحجز المسبق مفتوح';
                } else {
                    lbl.className = 'bk-seats-pill';
                    lbl.innerText = '🔒 الحجز المسبق مغلق';
                }
            }
            if (counter) {
                counter.className = 'bk-seats-pill' + (maxSeats > 0 && !isFull && (maxSeats - approvedCount) <= 5 ? ' is-low' : '');
                counter.innerText = maxSeats > 0
                    ? ('💺 المحجوز: ' + approvedCount + ' / ' + maxSeats)
                    : ('👥 المحجوز: ' + approvedCount + ' (غير محدود)');
            }
        };

        window.teacherOpenPreBooking = async function() {
            const bkChk = document.getElementById('tchBookingOpenCheck');
            if (bkChk) bkChk.checked = true;
            updateTeacherBookingLabelUI();
            await teacherSaveSession(false, true);
        };

        window.studentReserveFreeSeat = async function(roomId) {
            if (!roomId || !currentLoggedInUser) return;
            const myId = String(currentLoggedInUser.id || '');
            if (!myId) return;
            try {
                const roomRef = doc(db, "live_classes", roomId);
                const snap = await getDoc(roomRef);
                if (!snap.exists()) return showToast('الحصة غير متوفرة حالياً.', 'error');
                const data = snap.data() || {};
                if (data.isPaid) {
                    enterStudentLiveRoom(roomId);
                    return;
                }
                const approved = Array.isArray(data.approvedStudents) ? data.approvedStudents : [];
                if (approved.includes(myId)) {
                    showToast('✅ مقعدك محجوز بالفعل في هذه الحصة!', 'success');
                    enterStudentLiveRoom(roomId);
                    return;
                }
                const maxS = Math.max(0, Math.floor(Number(data.maxSeats || 0)));
                if (maxS > 0 && approved.length >= maxS) {
                    return showToast('🚫 عذراً، اكتملت المقاعد للتو وأُغلق الحجز!', 'error');
                }
                if (!data.bookingOpen && !data.isLive) {
                    return showToast('🔒 الحجز مغلق حالياً لهذه الحصة.', 'warning');
                }
                const reachedFull = maxS > 0 && (approved.length + 1) >= maxS;
                const patch = {
                    approvedStudents: arrayUnion(myId),
                    updatedAt: Date.now()
                };
                if (reachedFull) patch.bookingOpen = false;
                await setDoc(roomRef, patch, { merge: true });
                showToast('🎉 تم حجز مقعدك المجاني بنجاح! سيظهر لك تذكير في الرئيسية.', 'success');
                renderStudentLiveList();
                renderStudentLiveHomeBanner();
                if (stuActiveLiveRoomId === roomId) {
                    syncStudentActiveLiveRoom();
                }
            } catch (e) {
                showToast('تعذر تأكيد الحجز الآن، تأكد من الاتصال بالإنترنت.', 'error');
            }
        };

        // =========================================================================
        // V29: Optional Paid Online Classes via Bankak (تحويل بنكك + رقم العملية + التحقق)
        // =========================================================================
        function applyTeacherPaidModeUI(isPaid, priceVal) {
            const hidden = document.getElementById('tchSessionIsPaid');
            const btnFree = document.getElementById('tchPriceFreeBtn');
            const btnPaid = document.getElementById('tchPricePaidBtn');
            const panel = document.getElementById('tchBankakFieldsPanel');
            const lbl = document.getElementById('tchPricingStatusLbl');
            if (hidden) hidden.value = isPaid ? '1' : '0';
            if (btnFree) btnFree.classList.toggle('active', !isPaid);
            if (btnPaid) btnPaid.classList.toggle('active', isPaid);
            if (panel) panel.classList.toggle('visible', isPaid);
            if (lbl) {
                const pNum = Number(priceVal || document.getElementById('tchSessionPrice')?.value || 0);
                lbl.className = isPaid ? 'bk-badge-paid' : 'bk-badge-free';
                lbl.innerText = isPaid ? ('💳 مدفوعة' + (pNum > 0 ? ' • ' + pNum.toLocaleString('en-US') + ' ج.س' : '')) : '🆓 مجانية حالياً';
            }
        }

        window.teacherSetPaidMode = function(isPaid) {
            applyTeacherPaidModeUI(Boolean(isPaid));
        };

        window.copyTextWithToast = function(txt, msg) {
            const clean = String(txt || '').trim();
            if (!clean) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(clean).then(() => {
                    showToast(msg || 'تم النسخ بنجاح 📋', 'success');
                }).catch(() => {
                    window.prompt('انسخ النص التالي:', clean);
                });
            } else {
                window.prompt('انسخ النص التالي:', clean);
            }
        };

        window.teacherReviewBankakPayment = async function(studentId, nextStatus) {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            const roomId = getTeacherRoomId();
            const payObj = tchLivePayments.find(p => p.id === studentId);
            if (!payObj) return;

            let rejectReason = '';
            if (nextStatus === 'rejected') {
                const entered = window.prompt('سبب الرفض أو إلغاء الصلاحية (اختياري، يظهر للطالب):', 'رقم العملية أو المبلغ غير مطابق في تطبيق بنكك');
                if (entered === null) return;
                rejectReason = String(entered || '').trim();
            }

            try {
                await setDoc(doc(db, "live_classes", roomId, "payments", studentId), {
                    status: nextStatus,
                    rejectReason: rejectReason,
                    reviewedAt: Date.now(),
                    reviewedBy: currentLoggedInUser.name || 'الأستاذ'
                }, { merge: true });

                const roomRef = doc(db, "live_classes", roomId);
                if (nextStatus === 'approved') {
                    const latestRoomSnap = await getDoc(roomRef);
                    const latestRoom = latestRoomSnap.exists() ? latestRoomSnap.data() : {};
                    const currentAppr = Array.isArray(latestRoom.approvedStudents) ? latestRoom.approvedStudents : [];
                    const maxS = Math.max(0, Number(latestRoom.maxSeats || 0));
                    const nextCount = currentAppr.includes(studentId) ? currentAppr.length : (currentAppr.length + 1);
                    const reachedCapacity = maxS > 0 && nextCount >= maxS;
                    const approvePatch = {
                        approvedStudents: arrayUnion(studentId),
                        updatedAt: Date.now()
                    };
                    if (reachedCapacity) approvePatch.bookingOpen = false;
                    await setDoc(roomRef, approvePatch, { merge: true });
                    showToast(
                        reachedCapacity
                            ? ('🎯 تمت الموافقة للطالب ' + (payObj.studentName || studentId) + ' واكتملت المقاعد (' + maxS + '/' + maxS + ') — أُغلق الحجز تلقائياً!')
                            : ('✅ تمت الموافقة وفُتحت الحصة للطالب ' + (payObj.studentName || studentId)),
                        'success'
                    );
                    triggerPushNotification({
                        targetRole: 'student',
                        studentId: studentId,
                        title: '✅ تم تفعيل مقعدك في الحصة المباشرة!',
                        body: 'أكّد الأستاذ ' + (currentLoggedInUser.name || '') + ' إشعار بنكك — يمكنك الدخول للمشاهدة الآن.',
                        url: '/'
                    });
                } else {
                    const updatePayload = {
                        approvedStudents: arrayRemove(studentId),
                        updatedAt: Date.now()
                    };
                    if (payObj.txId) {
                        updatePayload.usedTxIds = arrayRemove(String(payObj.txId).trim());
                    }
                    await setDoc(roomRef, updatePayload, { merge: true });
                    showToast('تم رفض الإشعار وإبلاغ الطالب ❌', 'warning');
                }
            } catch (e) {
                showToast('حدث خطأ أثناء تحديث حالة الدفع.', 'error');
            }
        };

        window.teacherResetPaidSessionRoster = async function() {
            if (!currentLoggedInUser || currentLoggedInUser.role !== 'teacher') return;
            if (!confirm('هل تريد تصفير قائمة الطلاب المقبولين وإشعارات الدفع للبدء بحصة مدفوعة جديدة؟\n(ملاحظة: ستبقى أرقام العمليات القديمة محفوظة لمنع تكرار استخدامها)')) return;
            const roomId = getTeacherRoomId();
            try {
                const snap = await getDocs(collection(db, "live_classes", roomId, "payments"));
                for (const d of snap.docs) {
                    await deleteDoc(d.ref);
                }
                await setDoc(doc(db, "live_classes", roomId), {
                    approvedStudents: [],
                    updatedAt: Date.now()
                }, { merge: true });
                showToast('تم تجهيز الحصة المدفوعة الجديدة بنجاح 🧹', 'success');
            } catch (e) {
                showToast('تعذر تصفير القائمة الآن.', 'error');
            }
        };

        function compressBankakReceiptImage(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () => reject(new Error('read_failed'));
                reader.onload = (ev) => {
                    const img = new Image();
                    img.onerror = () => reject(new Error('img_failed'));
                    img.onload = () => {
                        const maxDim = 920;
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
                        let quality = 0.65;
                        let dataUrl = canvas.toDataURL('image/jpeg', quality);
                        if (dataUrl.length > 320000) {
                            quality = 0.45;
                            dataUrl = canvas.toDataURL('image/jpeg', quality);
                        }
                        const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
                        resolve({ dataUrl, kb });
                    };
                    img.src = ev.target.result;
                };
                reader.readAsDataURL(file);
            });
        }

        window.handleBankakReceiptPicked = async function(inputEl) {
            const file = inputEl && inputEl.files && inputEl.files[0];
            if (!file) return;
            if (!file.type || file.type.indexOf('image/') !== 0) {
                showToast('الرجاء اختيار صورة إشعار بنكك فقط.', 'error');
                return;
            }
            try {
                const res = await compressBankakReceiptImage(file);
                stuSelectedReceiptDataUrl = res.dataUrl;
                stuSelectedReceiptKb = res.kb;
                const prevWrap = document.getElementById('bkReceiptPreviewWrap');
                const prevImg = document.getElementById('bkReceiptPreviewImg');
                const prevInfo = document.getElementById('bkReceiptPreviewInfo');
                if (prevImg) prevImg.src = res.dataUrl;
                if (prevInfo) prevInfo.innerText = '✅ تم ضغط صورة الإشعار بنجاح (' + res.kb + ' كيلوبايت)';
                if (prevWrap) prevWrap.style.display = 'block';
            } catch (e) {
                showToast('تعذر معالجة الصورة، جرّب صورة أخرى.', 'error');
            }
        };

        function renderStudentBankakPaywall(session) {
            const box = document.getElementById('stuLivePaywallContent');
            if (!box || !session) return;

            const myId = currentLoggedInUser ? String(currentLoggedInUser.id || '') : '';
            const bkState = getLiveRoomBookingState(session, myId);
            const schedStr = session.scheduledAt ? formatScheduledLiveTime(session.scheduledAt) : '';
            const schedHeroLine = schedStr
                ? '<div style="font-size:12px; font-weight:800; color:#7dd3fc; margin-top:6px;">🕒 موعد الحصة: ' + escapeHtml(schedStr) + (bkState.maxSeats > 0 ? (' &nbsp;•&nbsp; 💺 متبقي ' + bkState.seatsLeft + ' من ' + bkState.maxSeats + ' مقعد') : '') + '</div>'
                : (bkState.maxSeats > 0 ? '<div style="font-size:12px; font-weight:800; color:#7dd3fc; margin-top:6px;">💺 المقاعد المتاحة: ' + bkState.seatsLeft + ' من ' + bkState.maxSeats + '</div>' : '');

            // حالة الحصة المجانية ذات الحجز المسبق أو المقاعد المحدودة
            if (!session.isPaid) {
                let freeHtml =
                    '<div class="bk-paywall-hero">' +
                        '<div style="font-size:12px; font-weight:800; opacity:0.88;">📅 الحجز المسبق للحصة المجانية</div>' +
                        '<h3 style="font-size:18px; font-weight:900; margin:5px 0 3px; color:#fff;">' + escapeHtml(session.title || 'حصة مباشرة') + '</h3>' +
                        '<div style="font-size:12.5px; opacity:0.9;">👨‍🏫 ' + escapeHtml(session.teacherName || 'الأستاذ') + ' • 📘 ' + escapeHtml(session.subject || '') + '</div>' +
                        schedHeroLine +
                    '</div>';
                if (bkState.isFull) {
                    freeHtml +=
                        '<div class="bk-status-box is-rejected">' +
                            '<div style="font-size:38px;">🚫</div>' +
                            '<div style="font-size:16px; font-weight:900; color:var(--danger);">عذراً، اكتملت جميع المقاعد لهذه الحصة</div>' +
                            '<div style="font-size:12.5px; font-weight:700; color:var(--text-dark); line-height:1.65;">تم إغلاق الحجز تلقائياً لاكتمال العدد المطلوب (' + bkState.maxSeats + ' مقعد). تابع الحصص القادمة للأستاذ.</div>' +
                        '</div>';
                } else {
                    freeHtml +=
                        '<div class="bk-status-box">' +
                            '<div style="font-size:38px;">🎫</div>' +
                            '<div style="font-size:16px; font-weight:900; color:var(--primary);">احجز مقعدك المجاني الآن</div>' +
                            '<div style="font-size:12.5px; font-weight:700; color:var(--text-muted); line-height:1.65;">بالحجز المسبق تضمن مقعدك ويظهر لك تذكير تلقائي بالموعد في الصفحة الرئيسية.</div>' +
                            '<button type="button" class="btn btn-primary" style="width:100%; max-width:300px; padding:12px; margin-top:6px;" onclick="studentReserveFreeSeat(\'' + session.docId + '\')">✅ تأكيد حجز مقعدي مجاناً</button>' +
                        '</div>';
                }
                box.innerHTML = freeHtml;
                return;
            }

            const priceStr = Number(session.price || 0).toLocaleString('en-US');
            const acc = escapeHtml(session.bankakAccount || 'غير محدد');
            const owner = escapeHtml(session.bankakOwnerName || session.teacherName || 'الأستاذ');
            const note = (session.bankakNote || '').trim();
            const pay = stuMyPaymentDoc;
            const st = pay ? (pay.status || 'pending') : 'none';

            let bodyHtml =
                '<div class="bk-paywall-hero">' +
                    '<div style="font-size:12px; font-weight:800; opacity:0.88;">🔒 حصة أونلاين مدفوعة عبر تطبيق بنكك</div>' +
                    '<h3 style="font-size:18px; font-weight:900; margin:5px 0 3px; color:#fff;">' + escapeHtml(session.title || 'حصة مباشرة') + '</h3>' +
                    '<div style="font-size:12.5px; opacity:0.9;">👨‍🏫 ' + escapeHtml(session.teacherName || 'الأستاذ') + ' • 📘 ' + escapeHtml(session.subject || '') + '</div>' +
                    schedHeroLine +
                    '<div class="bk-paywall-price">💵 رسوم الحصة: ' + priceStr + ' ج.س</div>' +
                '</div>';

            if (st !== 'pending' && (bkState.isFull || (!bkState.bookingOpen && !session.isLive))) {
                bodyHtml +=
                    '<div class="bk-status-box is-rejected">' +
                        '<div style="font-size:38px;">' + (bkState.isFull ? '🚫' : '🔒') + '</div>' +
                        '<div style="font-size:16px; font-weight:900; color:var(--danger);">' + (bkState.isFull ? 'عذراً، اكتملت مقاعد هذه الحصة وأُغلق الحجز' : 'الحجز مغلق حالياً لهذه الحصة') + '</div>' +
                        '<div style="font-size:12.5px; font-weight:700; color:var(--text-dark); line-height:1.65;">' + (bkState.isFull ? ('تم حجز جميع المقاعد المتاحة (' + bkState.maxSeats + ' مقعد). يرجى عدم تحويل مبلغ عبر بنكك لهذه الحصة.') : 'لم يفتح الأستاذ الحجز بعد أو أغلقه مؤقتاً. يرجى عدم التحويل حالياً.') + '</div>' +
                    '</div>';
                box.innerHTML = bodyHtml;
                return;
            }

            bodyHtml +=
                '<div class="bk-account-card">' +
                    '<div style="font-size:13.5px; font-weight:900; color:var(--secondary-dark);">🏦 خطوة 1: حوّل المبلغ عبر تطبيق بنكك للحساب التالي</div>' +
                    '<div class="bk-account-row">' +
                        '<div>' +
                            '<div style="font-size:11px; font-weight:800; color:var(--text-muted);">رقم حساب بنكك</div>' +
                            '<div class="bk-account-num">' + acc + '</div>' +
                        '</div>' +
                        '<button type="button" class="bk-copy-btn" onclick="copyTextWithToast(\'' + acc + '\', \'تم نسخ رقم حساب بنكك 📋\')">📋 نسخ الرقم</button>' +
                    '</div>' +
                    '<div style="font-size:13px; font-weight:800; color:var(--text-dark);">👤 اسم صاحب الحساب: <span style="color:var(--primary);">' + owner + '</span></div>' +
                    (note ? '<div style="font-size:12px; font-weight:700; color:var(--text-muted); background:var(--bg-color); padding:8px 10px; border-radius:9px;">📝 ' + escapeHtml(note) + '</div>' : '') +
                '</div>';

            if (st === 'pending') {
                bodyHtml +=
                    '<div class="bk-status-box is-pending">' +
                        '<div style="font-size:36px;">⏳</div>' +
                        '<div style="font-size:16px; font-weight:900; color:var(--secondary-dark);">تم استلام إشعارك وبانتظار تأكيد الأستاذ</div>' +
                        '<div style="font-size:12.5px; font-weight:700; color:var(--text-dark); line-height:1.65;">بمجرد ضغط الأستاذ على <b>موافقة</b> ستفتح لك الحصة تلقائياً في نفس هذه الشاشة بدون الحاجة لإعادة التحميل.</div>' +
                        '<div class="bk-tx-chip">رقم العملية: ' + escapeHtml(pay.txId || '') + '</div>' +
                        (pay.receiptDataUrl ? '<img src="' + pay.receiptDataUrl + '" alt="إشعارك المرفوع" class="bk-receipt-thumb" style="max-width:260px;" onclick="openAiImageLightbox(this.src)">' : '') +
                    '</div>';
            } else {
                const rejectBanner = st === 'rejected'
                    ? '<div class="bk-status-box is-rejected" style="padding:12px;">' +
                          '<div style="font-size:14px; font-weight:900; color:var(--danger);">❌ تم رفض الإشعار السابق</div>' +
                          '<div style="font-size:12.5px; font-weight:700; color:var(--text-dark);">' + escapeHtml(pay.rejectReason || 'يرجى التأكد من رقم العملية وصورة الإشعار والمحاولة مجدداً.') + '</div>' +
                      '</div>'
                    : '';

                const prevTxVal = document.getElementById('bkStudentTxInput')?.value || '';
                bodyHtml += rejectBanner +
                    '<div class="bk-form-card">' +
                        '<div style="font-size:13.5px; font-weight:900; color:var(--primary);">📤 خطوة 2: ارفع صورة الإشعار وأدخل رقم العملية</div>' +
                        '<div class="tch-field">' +
                            '<label>رقم العملية (Transaction ID) الموجود في إشعار بنكك</label>' +
                            '<input id="bkStudentTxInput" class="tch-input" type="text" inputmode="numeric" value="' + escapeHtml(prevTxVal) + '" placeholder="مثال: 984512036" style="direction:ltr; text-align:left; font-family:monospace; font-size:15px;">' +
                        '</div>' +
                        '<div class="bk-upload-zone" onclick="document.getElementById(\'bkReceiptFileInput\').click()">' +
                            '<div style="font-size:28px; margin-bottom:4px;">🧾</div>' +
                            '<div style="font-size:13.5px; font-weight:900; color:var(--primary);">اضغط هنا لاختيار صورة إشعار بنكك</div>' +
                            '<div style="font-size:11.5px; font-weight:700; color:var(--text-muted); margin-top:3px;">سيتم ضغط الصورة تلقائياً لتكون خفيفة وسريعة مع الشبكة الضعيفة</div>' +
                            '<input type="file" id="bkReceiptFileInput" accept="image/*" style="display:none;" onchange="handleBankakReceiptPicked(this)">' +
                        '</div>' +
                        '<div id="bkReceiptPreviewWrap" style="display:' + (stuSelectedReceiptDataUrl ? 'block' : 'none') + '; text-align:center;">' +
                            '<img id="bkReceiptPreviewImg" src="' + (stuSelectedReceiptDataUrl || '') + '" alt="معاينة الإشعار" class="bk-receipt-thumb" style="max-height:170px;" onclick="openAiImageLightbox(this.src)">' +
                            '<div id="bkReceiptPreviewInfo" style="font-size:11.5px; font-weight:800; color:var(--success); margin-top:5px;">' + (stuSelectedReceiptKb ? ('✅ تم ضغط صورة الإشعار بنجاح (' + stuSelectedReceiptKb + ' كيلوبايت)') : '') + '</div>' +
                        '</div>' +
                        '<button type="button" id="bkSubmitPayBtn" class="btn btn-primary" style="width:100%; padding:13px; font-size:14.5px;" onclick="submitStudentBankakPayment()">📤 إرسال إشعار بنكك وتأكيد الحجز</button>' +
                    '</div>';
            }

            box.innerHTML = bodyHtml;
        }

        window.submitStudentBankakPayment = async function() {
            if (!stuActiveLiveRoomId || !currentLoggedInUser) return;
            const session = (appData.liveClasses || []).find(c => c.docId === stuActiveLiveRoomId);
            if (!session) return;

            const rawTx = (document.getElementById('bkStudentTxInput')?.value || '').trim();
            const normalizedTx = rawTx.replace(/\s+/g, '');
            if (!normalizedTx || normalizedTx.length < 4) {
                return showToast('الرجاء إدخال رقم العملية (Transaction ID) الصحيح من إشعار بنكك.', 'warning');
            }
            if (!stuSelectedReceiptDataUrl) {
                return showToast('الرجاء إرفاق صورة إشعار التحويل من بنكك أولاً.', 'warning');
            }

            const btn = document.getElementById('bkSubmitPayBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري التحقق والإرسال... ⏳'; }

            try {
                const roomRef = doc(db, "live_classes", stuActiveLiveRoomId);
                const latestSnap = await getDoc(roomRef);
                const latestData = latestSnap.exists() ? latestSnap.data() : {};
                const latestMax = Math.max(0, Number(latestData.maxSeats || 0));
                const latestAppr = Array.isArray(latestData.approvedStudents) ? latestData.approvedStudents : [];
                if (latestMax > 0 && latestAppr.length >= latestMax) {
                    if (btn) { btn.disabled = false; btn.innerText = '📤 إرسال إشعار بنكك وتأكيد الحجز'; }
                    return showToast('🚫 عذراً، اكتملت جميع المقاعد للتو وأُغلق الحجز!', 'error');
                }
                const usedIds = Array.isArray(latestData.usedTxIds) ? latestData.usedTxIds : [];
                if (usedIds.includes(normalizedTx)) {
                    if (btn) { btn.disabled = false; btn.innerText = '📤 إرسال إشعار بنكك وتأكيد الحجز'; }
                    return showToast('⚠️ رقم العملية هذا تم استخدامه مسبقاً ولا يمكن تكرار نفس الإشعار!', 'error');
                }

                const myId = String(currentLoggedInUser.id);
                await setDoc(doc(db, "live_classes", stuActiveLiveRoomId, "payments", myId), {
                    studentId: myId,
                    studentName: currentLoggedInUser.name || 'طالب',
                    studentGrade: currentLoggedInUser.grade || '',
                    txId: normalizedTx,
                    receiptDataUrl: stuSelectedReceiptDataUrl,
                    amount: Number(session.price || 0),
                    status: 'pending',
                    rejectReason: '',
                    time: getNowHm(),
                    createdAt: Date.now()
                });

                await setDoc(roomRef, {
                    usedTxIds: arrayUnion(normalizedTx),
                    updatedAt: Date.now()
                }, { merge: true });

                stuSelectedReceiptDataUrl = '';
                stuSelectedReceiptKb = 0;
                showToast('✅ تم إرسال إشعار بنكك للأستاذ! ستفتح لك الحصة فور التأكيد.', 'success');
            } catch (e) {
                if (btn) { btn.disabled = false; btn.innerText = '📤 إرسال إشعار بنكك وتأكيد الحجز'; }
                showToast('حدث خطأ أثناء إرسال الإشعار، تأكد من الاتصال بالإنترنت.', 'error');
            }
        };


window.initTeacherDashboard = initTeacherDashboard;
window.onLiveClassesUpdated = onLiveClassesUpdated;
window.refreshTeacherDataViews = refreshTeacherDataViews;
window.renderStudentLiveHomeBanner = renderStudentLiveHomeBanner;
window.syncTeacherProfileUI = syncTeacherProfileUI;
window.initNetworkStatusMonitor = initNetworkStatusMonitor;
export {
    initTeacherDashboard,
    onLiveClassesUpdated,
    refreshTeacherDataViews,
    renderStudentLiveHomeBanner,
    syncTeacherProfileUI,
    initNetworkStatusMonitor
};
