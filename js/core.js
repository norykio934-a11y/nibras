
        import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-app.js";
        import { 
            getFirestore, initializeFirestore, collection, doc, getDoc, setDoc, addDoc, getDocs, updateDoc, deleteDoc, 
            onSnapshot, query, where, orderBy, increment, serverTimestamp, arrayUnion, arrayRemove
        } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js";
        import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-messaging.js";

        const firebaseConfig = {
            apiKey: "AIzaSyBvexPuxWYXDfqOpgOBt1Oue1y994NcPyI",
            authDomain: "alkouda-portal.firebaseapp.com",
            projectId: "alkouda-portal",
            storageBucket: "alkouda-portal.firebasestorage.app",
            messagingSenderId: "620324501176",
            appId: "1:620324501176:web:49b58ff7035b578ff0a64d",
            measurementId: "G-23NHZDDDQ2"
        };

        const app = initializeApp(firebaseConfig);
        let db;
        try {
            db = initializeFirestore(app, {
                experimentalAutoDetectLongPolling: true,
                useFetchStreams: false
            });
        } catch (e) {
            db = getFirestore(app);
        }
        
        let messaging;
        try {
            messaging = typeof window !== 'undefined' ? getMessaging(app) : null;
        } catch (e) { console.log('Messaging not supported on this browser.'); }

        const gradeNames = {
            'p1':'الأول الابتدائي', 'p2':'الثاني الابتدائي', 'p3':'الثالث الابتدائي', 'p4':'الرابع الابتدائي', 'p5':'الخامس الابتدائي', 'p6':'السادس الابتدائي',
            'm1':'الأول المتوسط', 'm2':'الثاني المتوسط', 'm3':'الثالث المتوسط',
            's1':'الأول الثانوي', 's2':'الثاني الثانوي', 's3':'الثالث الثانوي (عام/قديم)', 's3_sci':'الثالث الثانوي - علمي', 's3_lit':'الثالث الثانوي - أدبي',
            'u1':'المستوى الجامعي'
        };

        const categoryNames = { 'books': 'الكتب المدرسية الأساسية', 'worksheets': 'أوراق العمل والمذكرات', 'exams': 'الامتحانات السابقة' };
        const reverseGradeNames = Object.fromEntries(Object.entries(gradeNames).map(([k, v]) => [v, k]));

        const defaultUsers = [
            { id: 'admin', pass: 'admin', role: 'admin', name: 'المدير العام', grade: 'الإدارة العليا', points: 0, completedQuizzes: [], unlockedBooks: [], createdAt: 1 },
            { id: 'ads', pass: 'ads', role: 'ads', name: 'مسؤول الإعلانات', grade: 'قسم الإعلانات', points: 0, completedQuizzes: [], unlockedBooks: [], createdAt: 2 },
            { id: 'lib', pass: 'lib', role: 'lib', name: 'مسؤول المكتبة', grade: 'قسم المكتبة', points: 0, completedQuizzes: [], unlockedBooks: [], createdAt: 3 }
        ];

        let appData = { users: [], announcements: [], books: [], inquiries: [], quizzes: [], subjects: [], flashcards: [], reports: [], liveClasses: [], assignments: [], courseBundles: [], examCountdown: null };
        let currentLoggedInUser = null;
        let currentActiveGradeCode = ''; let currentActiveGradeName = ''; 
        let currentActiveSubjectName = ''; let currentActiveCategoryCode = '';
        let currentUploadMode = 'file'; let selectedBookFile = null; let appLoadTime = Date.now();

        
        // ===== V37: Secure SHA-256 Password Hashing (Transparent Migration) =====
        function isHashedPassword(val) {
            return typeof val === 'string' && val.indexOf('sha256:') === 0 && val.length === 71;
        }

        async function hashPasswordSha256(plain) {
            const raw = String(plain || '');
            if (!raw) return '';
            if (isHashedPassword(raw)) return raw;
            try {
                if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
                    const bytes = new TextEncoder().encode('nibras_v1::' + raw);
                    const digest = await crypto.subtle.digest('SHA-256', bytes);
                    const hex = Array.from(new Uint8Array(digest))
                        .map(b => b.toString(16).padStart(2, '0'))
                        .join('');
                    return 'sha256:' + hex;
                }
            } catch (e) {}
            return raw;
        }

        async function verifyUserPassword(inputPlain, storedPass) {
            const inp = String(inputPlain || '');
            const stored = String(storedPass || '');
            if (!inp || !stored) return false;
            if (isHashedPassword(stored)) {
                const hashed = await hashPasswordSha256(inp);
                return hashed === stored;
            }
            return inp === stored;
        }

        // ---------------- Notification System (Toasts) ---------------- //
        window.showToast = function(msg, type = 'success') {
            const toast = document.createElement('div');
            toast.style.padding = '15px 25px';
            toast.style.borderRadius = '12px';
            toast.style.color = 'white';
            toast.style.fontWeight = '800';
            toast.style.fontSize = '14px';
            toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.3)';
            toast.style.background = type === 'error' ? 'var(--danger)' : (type === 'warning' ? 'var(--secondary)' : 'var(--success)');
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(50px)';
            toast.style.transition = 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
            toast.innerText = msg;
            toast.style.pointerEvents = 'none';
            
            document.getElementById('toast-container').appendChild(toast);
            
            setTimeout(() => {
                toast.style.opacity = '1';
                toast.style.transform = 'translateX(0)';
            }, 10);
            
            setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transform = 'translateX(50px)';
                setTimeout(() => toast.remove(), 400);
            }, 4000);
        };

        // UI Interactions
        // Hide error message as soon as user types
        document.getElementById('username').addEventListener('input', () => { document.getElementById('errorMsg').style.display = 'none'; });
        document.getElementById('password').addEventListener('input', () => { document.getElementById('errorMsg').style.display = 'none'; });

        window.toggleDarkMode = function() {
            document.body.classList.toggle('dark-mode');
            localStorage.setItem('nibras_dark_mode', document.body.classList.contains('dark-mode') ? 'enabled' : 'disabled');
        };

        window.toggleUserDrawer = function(id) {
            const drawer = document.getElementById(id);
            const isActive = drawer.classList.contains('active');
            closeAllDrawers();
            if (!isActive) {
                drawer.classList.add('active');
                document.getElementById('drawer-overlay').classList.add('active');
            }
        };
        
        window.closeAllDrawers = function() {
            document.querySelectorAll('.user-drawer').forEach(d => d.classList.remove('active'));
            document.querySelectorAll('.action-dropdown').forEach(d => d.classList.remove('active'));
            const overlay = document.getElementById('drawer-overlay');
            if(overlay) overlay.classList.remove('active');
        };

        window.toggleActionMenu = function(menuId) {
            const menu = document.getElementById(menuId);
            const isActive = menu ? menu.classList.contains('active') : false;
            closeAllDrawers(); 
            if (!isActive && menu) menu.classList.add('active');
        };

        window.toggleLibFab = function() {
            document.getElementById('lib-fab-container').classList.toggle('active');
        };

        window.toggleAddUserForm = function() {
            const container = document.getElementById('addUserContainer');
            container.classList.toggle('active');
            document.getElementById('addUserArrow').style.transform = container.classList.contains('active') ? 'rotate(180deg)' : 'rotate(0deg)';
        };

        window.toggleAdminAccordion = function(id) {
            document.getElementById(id).classList.toggle('active');
        };

        // V27.5 Pro: Native-App Library Screen Navigation & Reports Sheet
        window.switchLibScreen = function(viewId) {
            document.querySelectorAll('.lib-screen').forEach(el => {
                el.classList.remove('active');
                el.style.display = 'none';
            });
            const target = document.getElementById(viewId);
            if (target) {
                target.style.display = 'block';
                setTimeout(() => target.classList.add('active'), 10);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            const navMap = {
                'lib-overview-view': 'overview',
                'lib-books-view': 'books',
                'lib-quizzes-view': 'quizzes',
                'lib-flashcards-view': 'flashcards',
                'lib-subjects-view': 'subjects'
            };
            const activeKey = navMap[viewId] || 'overview';
            document.querySelectorAll('.stu-nav-item[data-lib-nav]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.libNav === activeKey);
            });
        };

        window.switchLibTab = function(tabName) {
            const map = { books: 'lib-books-view', quizzes: 'lib-quizzes-view', flashcards: 'lib-flashcards-view', subjects: 'lib-subjects-view', overview: 'lib-overview-view' };
            switchLibScreen(map[tabName] || 'lib-overview-view');
        };

        window.openLibReportsModal = function() {
            renderLibReports();
            const m = document.getElementById('libReportsModal');
            if (!m) return;
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };
        window.closeLibReportsModal = function() {
            const m = document.getElementById('libReportsModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };

        document.addEventListener('click', function(event) {
            if (!event.target.closest('.user-info-container') && !event.target.closest('.action-menu-container') && !event.target.closest('.drawer-overlay')) {
                closeAllDrawers();
            }
            if (!event.target.closest('.fab-container')) {
                document.getElementById('lib-fab-container')?.classList.remove('active');
            }
            
            // إغلاق النوافذ المنبثقة عند الضغط خارج المربع الأبيض (مع حماية الاختبار النشط من الإغلاق بالخطأ)
            if (event.target.classList.contains('modal')) {
                if (event.target.id === 'takeQuizModal' && !quizIsReviewed) return;
                if (event.target.id === 'takeQuizModal') clearQuizTimer();
                if (event.target.id === 'filePreviewModal') { closeFilePreviewModal(); return; }
                if (event.target.id === 'aiTeacherModal') { closeAiTeacherModal(); return; }
                event.target.classList.remove('active');
                setTimeout(() => event.target.style.display = 'none', 300);
            }
        });

        function closeLibFab() {
            document.getElementById('lib-fab-container')?.classList.remove('active');
        }

        function escapeHtml(str) {
            return String(str == null ? '' : str)
                .split('&').join('&amp;')
                .split('<').join('&lt;')
                .split('>').join('&gt;')
                .split('"').join('&quot;')
                .split("'").join('&#39;');
        }

        function formatCompactPoints(n) {
            const num = Number(n) || 0;
            if (num >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
            if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
            if (num >= 1e4) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
            return num.toLocaleString('en-US');
        }

        function getAdUniqueKey(a) {
            return String(a?.docId || `${a?.title || ''}_${a?.date || ''}`);
        }
        function getSeenAdsStorageKey() {
            const uid = currentLoggedInUser?.id || 'guest';
            return `nibras_seen_ads_${uid}`;
        }
        function getSeenAdSet() {
            try {
                const raw = localStorage.getItem(getSeenAdsStorageKey());
                const arr = raw ? JSON.parse(raw) : [];
                return new Set(Array.isArray(arr) ? arr : []);
            } catch (_) { return new Set(); }
        }
        function markAllAdsAsSeen() {
            try {
                const allKeys = appData.announcements.map(getAdUniqueKey);
                localStorage.setItem(getSeenAdsStorageKey(), JSON.stringify(allKeys));
            } catch (_) {}
            updateStudentAdsBadges();
        }
        function updateStudentAdsBadges() {
            const total = appData.announcements.length;
            const seenSet = getSeenAdSet();
            const unreadCount = appData.announcements.filter(a => !seenSet.has(getAdUniqueKey(a))).length;

            const hAdsBadge = document.getElementById('stuHeaderAdsBadge');
            if (hAdsBadge) {
                if (unreadCount > 0) {
                    hAdsBadge.innerText = unreadCount > 9 ? '9+' : unreadCount;
                    hAdsBadge.style.display = 'inline-flex';
                } else {
                    hAdsBadge.style.display = 'none';
                }
            }

            const adsCountPill = document.getElementById('stu-ads-count-pill');
            if (adsCountPill) {
                if (unreadCount > 0) {
                    adsCountPill.innerText = `${unreadCount} جديد`;
                    adsCountPill.style.background = 'var(--danger-light)';
                    adsCountPill.style.color = 'var(--danger)';
                } else if (total > 0) {
                    adsCountPill.innerText = `${total} إعلان`;
                    adsCountPill.style.background = 'var(--bg-color)';
                    adsCountPill.style.color = 'var(--text-muted)';
                } else {
                    adsCountPill.innerText = '0';
                    adsCountPill.style.background = 'var(--bg-color)';
                    adsCountPill.style.color = 'var(--text-muted)';
                }
            }

            const adsPreview = document.getElementById('stu-ads-preview');
            if (adsPreview) {
                adsPreview.innerText = total > 0
                    ? `${appData.announcements[0].title || 'تعميم هام'}${appData.announcements[0].date ? ' • ' + appData.announcements[0].date : ''}`
                    : 'لا توجد إعلانات جديدة حالياً ✨';
            }
        }

        window.openStudentAdsModal = function() {
            const seenBefore = getSeenAdSet();
            const studentAdsEl = document.getElementById('student-ads-list');
            if (studentAdsEl) {
                studentAdsEl.innerHTML = appData.announcements.map((a, i) => {
                    const isNew = !seenBefore.has(getAdUniqueKey(a));
                    return `
                    <div class="stu-ad-item delay-${(i%3)+1}">
                        <div class="stu-ad-top">
                            <h4 class="stu-ad-title">📣 ${escapeHtml(a.title || 'تعميم هام')}${isNew ? '<span class="stu-ad-new-tag">جديد</span>' : ''}</h4>
                            <span class="stu-ad-date">${escapeHtml(a.date || '')}</span>
                        </div>
                        <p class="stu-ad-body">${escapeHtml(a.content || '')}</p>
                    </div>`;
                }).join('') || '<p style="text-align:center; padding:28px; color:var(--text-muted); font-weight:700; font-size:14px;">لا توجد إعلانات جديدة حالياً ✨</p>';
            }

            // فور فتح حائط الإعلانات، نعتمدها كمقروءة وتختفي علامة الإشعار تلقائياً
            markAllAdsAsSeen();

            const m = document.getElementById('studentAdsModal');
            if (!m) return;
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        // ===== V27.5 Pro: Admin Dashboard Navigation & Live Filters =====
        let adminUsersRoleFilter = 'all';

        window.switchAdminScreen = function(viewId) {
            document.querySelectorAll('.admin-screen').forEach(el => {
                el.classList.remove('active');
                el.style.display = 'none';
            });
            const target = document.getElementById(viewId);
            if (target) {
                if (viewId === 'admin-analytics-view' && typeof window.renderAdminAnalytics === 'function') {
                    window.renderAdminAnalytics();
                }
                target.style.display = 'block';
                setTimeout(() => target.classList.add('active'), 10);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            const navMap = {
                'admin-overview-view': 'overview',
                'admin-chat-view': 'chat',
                'admin-users-view': 'users',
                'admin-ads-view': 'ads',
                'admin-books-view': 'books'
            };
            const activeKey = navMap[viewId] || 'overview';
            document.querySelectorAll('.stu-nav-item[data-adm-nav]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.admNav === activeKey);
            });
        };

        window.openAdminAddUserQuick = function() {
            switchAdminScreen('admin-users-view');
            const c = document.getElementById('addUserContainer');
            if (c && !c.classList.contains('active')) toggleAddUserForm();
            setTimeout(() => document.getElementById('newUserName')?.focus(), 180);
        };

        window.setAdminUsersFilter = function(roleKey, btnEl) {
            adminUsersRoleFilter = roleKey;
            document.querySelectorAll('.adm-filter-pill[data-adm-role]').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');
            filterAdminUsersTable();
        };

        window.filterAdminUsersTable = function() {
            const q = (document.getElementById('adminUsersSearch')?.value || '').trim().toLowerCase();
            const tbody = document.getElementById('users-table-body');
            if (!tbody) return;
            tbody.querySelectorAll('tr').forEach(tr => {
                const text = (tr.innerText || '').toLowerCase();
                const rKey = tr.dataset.role || 'staff';
                const matchRole = adminUsersRoleFilter === 'all'
                    || (adminUsersRoleFilter === 'student' && rKey === 'student')
                    || (adminUsersRoleFilter === 'teacher' && rKey === 'teacher')
                    || (adminUsersRoleFilter === 'staff' && rKey === 'staff');
                const matchText = !q || text.includes(q);
                tr.style.display = (matchRole && matchText) ? '' : 'none';
            });
        };

        window.filterAdminBooksTable = function() {
            const q = (document.getElementById('adminBooksSearch')?.value || '').trim().toLowerCase();
            const tbody = document.getElementById('admin-books-table');
            if (!tbody) return;
            tbody.querySelectorAll('tr').forEach(tr => {
                const text = (tr.innerText || '').toLowerCase();
                tr.style.display = (!q || text.includes(q)) ? '' : 'none';
            });
        };
        window.closeStudentAdsModal = function() {
            const m = document.getElementById('studentAdsModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };
        window.openStudentHonorModal = function() {
            renderHonorBoard();
            const m = document.getElementById('studentHonorModal');
            if (!m) return;
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };
        window.closeStudentHonorModal = function() {
            const m = document.getElementById('studentHonorModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };

        // Modals
        window.openAddSubjectModal = function() { closeLibFab(); document.getElementById('addSubjectModal').style.display = 'flex'; setTimeout(()=>document.getElementById('addSubjectModal').classList.add('active'),10); };
        window.closeAddSubjectModal = function() { document.getElementById('addSubjectModal').classList.remove('active'); setTimeout(()=>document.getElementById('addSubjectModal').style.display = 'none',300); };
        
        window.openAddBookModal = function() { closeLibFab(); document.getElementById('addBookModal').style.display = 'flex'; setTimeout(()=>document.getElementById('addBookModal').classList.add('active'),10); };
        window.closeAddBookModal = function() { document.getElementById('addBookModal').classList.remove('active'); setTimeout(()=>document.getElementById('addBookModal').style.display = 'none',300); };
        
        window.openAddQuizModal = function() {
            closeLibFab();
            const wrap = document.getElementById('quizBuilderQuestions');
            if (wrap && wrap.children.length === 0) { addQuizQuestionField(); }
            document.getElementById('addQuizModal').style.display = 'flex';
            setTimeout(()=>document.getElementById('addQuizModal').classList.add('active'),10);
        };
        window.closeAddQuizModal = function() { document.getElementById('addQuizModal').classList.remove('active'); setTimeout(()=>document.getElementById('addQuizModal').style.display = 'none',300); };
        
        window.toggleAuthPassword = function(inputId, btn) {
            const inp = document.getElementById(inputId);
            if (!inp) return;
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            if (btn) {
                btn.innerHTML = show
                    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
                    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
            }
        };

        document.body.classList.add('on-auth-screen');
        window.showRegister = function() { document.body.classList.add('on-auth-screen'); document.getElementById('login-section').classList.remove('active'); document.getElementById('login-section').style.display = 'none'; document.getElementById('register-section').style.display = 'flex'; setTimeout(()=>document.getElementById('register-section').classList.add('active'),10); updateReferralRegisterBanner(); };
        window.hideRegister = function() { document.body.classList.add('on-auth-screen'); document.getElementById('register-section').classList.remove('active'); document.getElementById('register-section').style.display = 'none'; document.getElementById('login-section').style.display = 'flex'; setTimeout(()=>document.getElementById('login-section').classList.add('active'),10); };

        window.updateSubjectsDropdown = function() {
            const grade = document.getElementById('bookGrade').value;
            let subsSet = new Set();
            appData.subjects.forEach(s => { if(s.grade === grade && s.name) subsSet.add(s.name.trim()); });
            appData.books.forEach(b => { 
                let g = b.grade;
                if(g === grade || (g === 's3' && (grade === 's3_sci' || grade === 's3_lit'))) {
                    if(b.subject) subsSet.add(b.subject.trim()); 
                }
            });
            const allSubs = Array.from(subsSet).sort();
            const sel = document.getElementById('bookSubject');
            sel.innerHTML = allSubs.length ? allSubs.map(s => `<option value="${s}">${s}</option>`).join('') : '<option value="" disabled selected>لا توجد مواد لهذا الصف. أضف مادة أولاً.</option>';
        };

        window.updateQuizSubjectsDropdown = function() {
            const grade = document.getElementById('quizGrade').value;
            let subsSet = new Set();
            appData.subjects.forEach(s => { if(s.grade === grade && s.name) subsSet.add(s.name.trim()); });
            appData.quizzes.forEach(q => { 
                let g = q.grade;
                if(g === grade || (g === 's3' && (grade === 's3_sci' || grade === 's3_lit'))) {
                    if(q.subject) subsSet.add(q.subject.trim()); 
                }
            });
            appData.books.forEach(b => { 
                let g = b.grade;
                if(g === grade || (g === 's3' && (grade === 's3_sci' || grade === 's3_lit'))) {
                    if(b.subject) subsSet.add(b.subject.trim()); 
                }
            }); 
            const allSubs = Array.from(subsSet).sort();
            const sel = document.getElementById('quizSubject');
            sel.innerHTML = allSubs.length ? allSubs.map(s => `<option value="${s}">${s}</option>`).join('') : '<option value="" disabled selected>لا توجد مواد مضافة لهذا الصف.</option>';
        };

        window.exportUsersToCSV = function() {
            let csvContent = "\uFEFFالاسم,الرقم الأكاديمي,كلمة المرور,الصلاحية/الصف,النقاط\n";
            appData.users.forEach(u => {
                const roleAr = u.role === 'admin' ? 'المدير العام' : (u.role === 'student' ? `طالب (${u.grade || ''})` : ((u.role === 'lib' || u.role === 'lib_manager') ? 'مسؤول مكتبة' : 'مسؤول إعلانات'));
                csvContent += `"${u.name}","${u.id}","${isHashedPassword(u.pass) ? '[مشفّرة SHA-256]' : (u.pass || '')}","${roleAr}","${u.points || 0}"\n`;
            });
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "بيانات_طلاب_نبراس.csv"; link.click();
            showToast('تم استخراج وتصدير قاعدة البيانات بنجاح!', 'success');
        };

        // ===== V25.1: Bulletproof Push Notifications + Serene WhatsApp/Telegram-Grade Chat =====
        const FCM_VAPID_KEY = 'BHRHbTjOA79Q62GqcfZy6YQKws6X4DHwh6lTDZd6IAiM--FPVgjMnKxBC2sRr6l6W6VcvHmj6e1OCrU1Qv8hNhs';
        const NC_AVATAR_COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#0284c7', '#059669', '#d97706', '#e11d48', '#4f46e5'];
        const NC_TICKS_SVG = '<svg class="nc-ticks" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 12 5 16 15 6"/><polyline points="8 12 12 16 22 6"/></svg>';

        let adminChatsData = [];
        let adminChatTab = 'all';
        let adminActiveChatId = null;
        let unsubAdminInbox = null;
        let unsubAdminThread = null;
        let unsubStudentChatDoc = null;
        let unsubStudentThread = null;
        let adminInboxFirstLoad = true;
        let studentUnreadFirstLoad = true;
        let studentLastUnread = 0;
        const adminKnownUnread = new Map();

        function getAvatarColor(seed = '') {
            let h = 0;
            const s = String(seed);
            for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
            return NC_AVATAR_COLORS[h % NC_AVATAR_COLORS.length];
        }

        function playLiveChatChime() {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(740, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.14);
                gain.gain.setValueAtTime(0.12, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.24);
                setTimeout(() => { try { ctx.close(); } catch(_) {} }, 400);
            } catch (_) {}
        }

        function showLiveChatToast(title, body, onClickFn) {
            const box = document.getElementById('liveChatToast');
            if (!box) return;
            box.innerHTML = `<div style="font-weight:800; font-size:13.5px; margin-bottom:2px;">${escapeHtml(title)}</div><div style="font-size:12.5px; color:var(--nc-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(body)}</div>`;
            box.style.display = 'block';
            box.onclick = () => {
                box.style.display = 'none';
                if (typeof onClickFn === 'function') onClickFn();
            };
            clearTimeout(box._t);
            box._t = setTimeout(() => { box.style.display = 'none'; }, 5500);
        }

        function formatChatTime(ts) {
            if (!ts) return 'الآن';
            const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
            if (isNaN(d.getTime())) return 'الآن';
            return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
        }

        function formatChatDateLabel(ts) {
            if (!ts) return '';
            const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
            if (isNaN(d.getTime())) return '';
            const today = new Date();
            const yesterday = new Date();
            yesterday.setDate(today.getDate() - 1);
            if (d.toDateString() === today.toDateString()) return 'اليوم';
            if (d.toDateString() === yesterday.toDateString()) return 'أمس';
            return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
        }

        window.autoResizeChatInput = function(el) {
            if (!el) return;
            el.style.height = '36px';
            el.style.height = Math.min(el.scrollHeight, 120) + 'px';
        };

        window.syncChatSendBtn = function(inputId, btnId) {
            const inp = document.getElementById(inputId);
            const btn = document.getElementById(btnId);
            if (!inp || !btn) return;
            btn.disabled = inp.disabled || !inp.value.trim();
        };

        window.handleChatScroll = function(boxId, btnId) {
            const box = document.getElementById(boxId);
            const btn = document.getElementById(btnId);
            if (!box || !btn) return;
            const farFromBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) > 140;
            btn.style.display = farFromBottom ? 'inline-flex' : 'none';
        };

        window.scrollChatToBottom = function(boxId) {
            const box = document.getElementById(boxId);
            if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
        };

        function buildGroupedMessagesHtml(docs, viewerRole) {
            const items = docs.map(d => d.data() || {});
            let lastDate = '';
            const parts = [];

            items.forEach((m, idx) => {
                const dLabel = formatChatDateLabel(m.timestamp);
                const prev = idx > 0 ? items[idx - 1] : null;
                const next = idx < items.length - 1 ? items[idx + 1] : null;

                let dateChanged = false;
                if (dLabel && dLabel !== lastDate) {
                    parts.push(`<div class="nc-date-chip">${escapeHtml(dLabel)}</div>`);
                    lastDate = dLabel;
                    dateChanged = true;
                }

                const isMe = m.sender === viewerRole;
                const samePrev = !dateChanged && prev && prev.sender === m.sender;
                const nextDateLabel = next ? formatChatDateLabel(next.timestamp) : '';
                const sameNext = next && next.sender === m.sender && (!nextDateLabel || nextDateLabel === lastDate);

                const cls = [
                    'nc-msg',
                    isMe ? 'me' : 'other',
                    !samePrev ? 'group-start' : '',
                    !sameNext ? 'group-last' : ''
                ].filter(Boolean).join(' ');

                const senderTag = (!isMe && viewerRole === 'student' && !samePrev)
                    ? '<div class="nc-msg-sender">الإدارة</div>'
                    : '';

                const cleanText = escapeHtml(String(m.text || '').trim());
                parts.push(`<div class="${cls}">${senderTag}<div class="nc-msg-text">${cleanText}</div><div class="nc-msg-foot"><span>${formatChatTime(m.timestamp)}</span>${isMe ? NC_TICKS_SVG : ''}</div></div>`);
            });

            return parts.join('');
        }

        async function triggerPushNotification(payload) {
            try {
                await fetch('/.netlify/functions/send-push', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } catch (e) {
                console.log('Push dispatch skipped/offline:', e.message);
            }
        }

        function updateAdminNotifButtonUI() {
            const btn = document.getElementById('alcNotifBtn');
            if (!btn) return;
            btn.classList.remove('is-granted', 'is-danger');
            if (!('Notification' in window)) {
                btn.title = 'المتصفح لا يدعم الإشعارات';
                return;
            }
            if (Notification.permission === 'granted') {
                btn.classList.add('is-granted');
                btn.title = 'إشعارات الخلفية مفعّلة على هذا الجهاز';
            } else if (Notification.permission === 'denied') {
                btn.classList.add('is-danger');
                btn.title = 'الإشعارات محظورة من إعدادات المتصفح';
            } else {
                btn.title = 'اضغط لتفعيل إشعارات الخلفية';
            }
        }

        window.enableAdminPushNotifications = async function() {
            playLiveChatChime();
            if (!currentLoggedInUser) return;
            const ok = await setupFCMToken(currentLoggedInUser.docId || currentLoggedInUser.id, true);
            updateAdminNotifButtonUI();
            if (ok) showToast('تم تفعيل إشعارات الخلفية وربط هذا الجهاز بنجاح', 'success');
            else if (Notification.permission === 'denied') showToast('الإشعارات محظورة من إعدادات المتصفح لهذا الموقع', 'warning');
        };

        const NC_ICON_EXPAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
        const NC_ICON_MINIMIZE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';

        window.toggleAdminChatFullscreen = function(forceState) {
            const card = document.getElementById('admin-live-chat-section');
            if (!card) return;
            const currentlyFs = card.classList.contains('nc-fullscreen');
            const targetFs = typeof forceState === 'boolean' ? forceState : !currentlyFs;
            if (targetFs === currentlyFs) return;

            if (targetFs) {
                // نقل البطاقة مؤقتاً إلى document.body للهروب من transform و z-index في الحاوية الأب
                let ph = document.getElementById('alcFsPlaceholder');
                if (!ph && card.parentNode) {
                    ph = document.createElement('div');
                    ph.id = 'alcFsPlaceholder';
                    ph.style.display = 'none';
                    card.parentNode.insertBefore(ph, card);
                }
                document.body.appendChild(card);
                card.classList.add('nc-fullscreen');
                document.body.style.overflow = 'hidden';
            } else {
                card.classList.remove('nc-fullscreen');
                const ph = document.getElementById('alcFsPlaceholder');
                if (ph && ph.parentNode) {
                    ph.parentNode.insertBefore(card, ph);
                    ph.remove();
                }
                document.body.style.overflow = '';
            }

            ['alcFsBtn', 'alcStageFsBtn'].forEach(id => {
                const btn = document.getElementById(id);
                if (!btn) return;
                btn.innerHTML = targetFs ? NC_ICON_MINIMIZE : NC_ICON_EXPAND;
                btn.title = targetFs ? 'تصغير الشاشة (Esc)' : 'توسيع ملء الشاشة';
                btn.classList.toggle('is-active', targetFs);
            });
        };

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const card = document.getElementById('admin-live-chat-section');
                if (card && card.classList.contains('nc-fullscreen')) {
                    toggleAdminChatFullscreen(false);
                }
            }
        });

        window.toggleAdminNewChatMode = function() {
            const targetTab = adminChatTab === 'students' ? 'all' : 'students';
            const btn = document.querySelector(`.nc-tab[data-alc-tab="${targetTab}"]`);
            setAdminChatTab(targetTab, btn);
            document.getElementById('alcSearchInput')?.focus();
        };

        window.toggleAdminQuickPopover = function(e) {
            if (e) e.stopPropagation();
            const pop = document.getElementById('alcQuickPopover');
            if (!pop || !adminActiveChatId) return;
            pop.classList.toggle('open');
        };

        document.addEventListener('click', (e) => {
            const pop = document.getElementById('alcQuickPopover');
            if (pop && pop.classList.contains('open') && !e.target.closest('#alcQuickPopover') && !e.target.closest('#alcQuickToggleBtn')) {
                pop.classList.remove('open');
            }
        });

        async function setupFCMToken(userDocId, askInteractive = false) {
            if (!messaging || !('Notification' in window) || !('serviceWorker' in navigator)) return false;
            try {
                let permission = Notification.permission;
                if (permission === 'default') {
                    try { permission = await Notification.requestPermission(); } catch(_) {}
                }
                updateAdminNotifButtonUI();
                if (permission !== 'granted') return false;

                const swReg = await navigator.serviceWorker.register('./firebase-messaging-sw.js');
                await navigator.serviceWorker.ready;
                const token = await getToken(messaging, {
                    vapidKey: FCM_VAPID_KEY,
                    serviceWorkerRegistration: swReg
                });
                if (!token) return false;

                await setDoc(doc(db, "users", userDocId), {
                    fcmToken: token,
                    fcmTokens: arrayUnion(token),
                    lastTokenUpdatedAt: Date.now()
                }, { merge: true });

                const role = (currentLoggedInUser?.role || '').toLowerCase().trim();
                if (role === 'admin') {
                    await setDoc(doc(db, "admin_devices", "main_admin"), {
                        tokens: arrayUnion(token),
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                } else if (role === 'student' && currentLoggedInUser?.id) {
                    await setDoc(doc(db, "chats", currentLoggedInUser.id), {
                        studentTokens: arrayUnion(token),
                        studentName: currentLoggedInUser.name || 'طالب',
                        studentGrade: currentLoggedInUser.grade || ''
                    }, { merge: true });
                }
                return true;
            } catch (error) {
                console.log("FCM Setup Error:", error);
                return false;
            }
        }

        if (messaging) {
            onMessage(messaging, (payload) => {
                const title = payload.notification?.title || payload.data?.title || 'رسالة جديدة';
                const body = payload.notification?.body || payload.data?.body || '';
                const sid = payload.data?.studentId || '';
                playLiveChatChime();
                showLiveChatToast(title, body, () => {
                    if (currentLoggedInUser?.role === 'admin' && sid) {
                        const found = adminChatsData.find(c => c.id === sid);
                        openAdminStudentChat(sid, found?.studentName || sid, found?.studentGrade || '');
                    } else if (currentLoggedInUser?.role === 'student') {
                        openInquiryModal();
                    }
                });
                if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
                    new Notification(title, { body });
                }
            });
        }

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data?.type === 'OPEN_CHAT_FROM_PUSH') {
                    const sid = event.data.studentId || '';
                    if (currentLoggedInUser?.role === 'admin' && sid) {
                        const found = adminChatsData.find(c => c.id === sid);
                        openAdminStudentChat(sid, found?.studentName || sid, found?.studentGrade || '');
                        document.getElementById('admin-live-chat-section')?.scrollIntoView({ behavior: 'smooth' });
                    } else if (currentLoggedInUser?.role === 'student') {
                        openInquiryModal();
                    }
                }
            });
        }

        // ---------- محرك صندوق الوارد الحي للأدمن ----------
        function startAdminLiveInbox() {
            if (unsubAdminInbox) { unsubAdminInbox(); unsubAdminInbox = null; }
            adminInboxFirstLoad = true;
            adminKnownUnread.clear();
            updateAdminNotifButtonUI();

            const inboxQ = query(collection(db, "chats"), orderBy("lastTimestamp", "desc"));
            unsubAdminInbox = onSnapshot(inboxQ, (snapshot) => {
                let totalUnread = 0;

                snapshot.docs.forEach((d) => {
                    const data = d.data() || {};
                    const id = d.id;
                    const unread = Number(data.unreadByAdmin) || 0;
                    const prev = adminKnownUnread.get(id) || 0;

                    if (!adminInboxFirstLoad && unread > prev && id !== adminActiveChatId) {
                        const sName = data.studentName || id;
                        const lastMsg = data.lastMessage || 'رسالة جديدة';
                        playLiveChatChime();
                        showLiveChatToast(sName, lastMsg, () => {
                            openAdminStudentChat(id, sName, data.studentGrade || '');
                            document.getElementById('admin-live-chat-section')?.scrollIntoView({ behavior: 'smooth' });
                        });
                        if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
                            const n = new Notification(`رسالة من ${sName}`, { body: lastMsg, tag: `chat-${id}` });
                            n.onclick = () => {
                                window.focus();
                                openAdminStudentChat(id, sName, data.studentGrade || '');
                                n.close();
                            };
                        }
                    }

                    adminKnownUnread.set(id, unread);
                    totalUnread += unread;
                });

                adminInboxFirstLoad = false;
                adminChatsData = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

                const badge = document.getElementById('alcTotalUnread');
                const hChatBadge = document.getElementById('admHeaderChatBadge');
                const navChatBadge = document.getElementById('admNavChatBadge');
                const tileChatBadge = document.getElementById('admTileChatBadge');
                if (totalUnread > 0) {
                    const txt = totalUnread > 99 ? '99+' : String(totalUnread);
                    if (badge) { badge.innerText = txt; badge.style.display = 'inline-block'; }
                    if (hChatBadge) { hChatBadge.innerText = txt; hChatBadge.style.display = 'inline-flex'; }
                    if (navChatBadge) { navChatBadge.innerText = txt; navChatBadge.style.display = 'inline-flex'; }
                    if (tileChatBadge) {
                        tileChatBadge.innerText = `${txt} غير مقروءة`;
                        tileChatBadge.style.background = 'var(--danger-light)';
                        tileChatBadge.style.color = 'var(--danger)';
                    }
                    document.title = `(${totalUnread}) رسائل جديدة - نبراس المعرفة`;
                } else {
                    if (badge) badge.style.display = 'none';
                    if (hChatBadge) hChatBadge.style.display = 'none';
                    if (navChatBadge) navChatBadge.style.display = 'none';
                    if (tileChatBadge) {
                        tileChatBadge.innerText = 'مباشر';
                        tileChatBadge.style.background = 'var(--primary-light)';
                        tileChatBadge.style.color = 'var(--primary)';
                    }
                    document.title = 'نبراس المعرفة - النظام الشامل الاحترافي V27.5 Pro';
                }
                renderAdminChatList();
            }, (err) => {
                console.log('Admin inbox listener error:', err);
            });
        }

        window.setAdminChatTab = function(tab, btnEl) {
            adminChatTab = tab;
            document.querySelectorAll('.nc-tab').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');
            document.getElementById('alcNewChatBtn')?.classList.toggle('is-active', tab === 'students');
            renderAdminChatList();
        };

        window.renderAdminChatList = function() {
            const listEl = document.getElementById('alcChatList');
            if (!listEl) return;
            const q = (document.getElementById('alcSearchInput')?.value || '').trim().toLowerCase();

            if (adminChatTab === 'students') {
                const students = appData.users.filter(u => u.role === 'student' && (
                    !q || (u.name || '').toLowerCase().includes(q) || (u.id || '').toLowerCase().includes(q) || (u.grade || '').toLowerCase().includes(q)
                ));
                if (students.length === 0) {
                    listEl.innerHTML = '<div class="nc-empty-state"><div class="nc-empty-desc">لا يوجد طلاب مطابقون للبحث.</div></div>';
                    return;
                }
                listEl.innerHTML = students.map(u => {
                    const nm = u.name || u.id;
                    const bg = getAvatarColor(u.id);
                    return `
                    <div class="nc-chat-row ${u.id === adminActiveChatId ? 'active' : ''}" onclick="openAdminStudentChat('${escapeHtml(u.id)}', '${escapeHtml(nm)}', '${escapeHtml(u.grade || '')}')">
                        <div class="nc-avatar" style="background:${bg};">${escapeHtml(nm.trim().charAt(0) || 'ط')}</div>
                        <div class="nc-row-body">
                            <div class="nc-row-top">
                                <span class="nc-row-name">${escapeHtml(nm)}</span>
                                <span class="nc-row-time">${escapeHtml(u.id)}</span>
                            </div>
                            <div class="nc-row-bottom">
                                <span class="nc-row-preview">${escapeHtml(u.grade || 'طالب')}</span>
                            </div>
                        </div>
                    </div>`;
                }).join('');
                return;
            }

            const filtered = adminChatsData.filter(c => {
                if (!c.lastMessage && !(c.unreadByAdmin > 0)) return false;
                const matchTab = adminChatTab === 'all' || (Number(c.unreadByAdmin) || 0) > 0;
                const matchQ = !q ||
                    (c.studentName || '').toLowerCase().includes(q) ||
                    (c.id || '').toLowerCase().includes(q) ||
                    (c.lastMessage || '').toLowerCase().includes(q);
                return matchTab && matchQ;
            });

            if (filtered.length === 0) {
                listEl.innerHTML = `<div class="nc-empty-state"><div class="nc-empty-desc">${adminChatTab === 'unread' ? 'لا توجد رسائل غير مقروءة حالياً.' : 'لا توجد محادثات بعد. ستظهر رسائل الطلاب هنا تلقائياً.'}</div></div>`;
                return;
            }

            listEl.innerHTML = filtered.map(c => {
                const sName = c.studentName || c.id;
                const unread = Number(c.unreadByAdmin) || 0;
                const prefix = c.lastSender === 'admin' ? 'أنت: ' : '';
                const bg = getAvatarColor(c.id);
                return `
                    <div class="nc-chat-row ${c.id === adminActiveChatId ? 'active' : ''} ${unread > 0 ? 'unread' : ''}" onclick="openAdminStudentChat('${escapeHtml(c.id)}', '${escapeHtml(sName)}', '${escapeHtml(c.studentGrade || '')}')">
                        <div class="nc-avatar" style="background:${bg};">${escapeHtml(sName.trim().charAt(0) || 'ط')}</div>
                        <div class="nc-row-body">
                            <div class="nc-row-top">
                                <span class="nc-row-name">${escapeHtml(sName)}</span>
                                <span class="nc-row-time">${formatChatTime(c.lastTimestamp)}</span>
                            </div>
                            <div class="nc-row-bottom">
                                <span class="nc-row-preview">${escapeHtml(prefix + (c.lastMessage || ''))}</span>
                                ${unread > 0 ? `<span class="nc-unread-dot">${unread}</span>` : ''}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        };

        window.openAdminStudentChat = function(studentId, studentName, studentGrade = '') {
            if (!studentId) return;
            closeAllDrawers();
            if (currentLoggedInUser?.role === 'admin') {
                switchAdminScreen('admin-chat-view');
            }
            adminActiveChatId = studentId;

            const userObj = appData.users.find(u => u.id === studentId);
            const finalName = studentName || userObj?.name || studentId;
            const finalGrade = studentGrade || userObj?.grade || '';

            document.getElementById('alcShell')?.classList.add('chat-open');
            const av = document.getElementById('alcActiveAvatar');
            if (av) {
                av.innerText = finalName.trim().charAt(0) || 'ط';
                av.style.background = getAvatarColor(studentId);
                av.style.display = 'flex';
            }
            const nm = document.getElementById('alcActiveName');
            if (nm) nm.innerText = finalName;
            const sub = document.getElementById('alcActiveSub');
            if (sub) sub.innerText = `${finalGrade ? finalGrade + ' • ' : ''}${studentId}`;
            const clr = document.getElementById('alcClearBtn');
            if (clr) clr.style.display = 'inline-flex';
            const qBtn = document.getElementById('alcQuickToggleBtn');
            if (qBtn) qBtn.disabled = false;

            const inp = document.getElementById('alcInput');
            if (inp) {
                inp.disabled = false;
                inp.focus();
                syncChatSendBtn('alcInput', 'alcSendBtn');
            }
            document.getElementById('alcQuickPopover')?.classList.remove('open');

            renderAdminChatList();
            setDoc(doc(db, "chats", studentId), { unreadByAdmin: 0 }, { merge: true }).catch(() => {});

            if (unsubAdminThread) { unsubAdminThread(); unsubAdminThread = null; }
            const box = document.getElementById('alcMessages');
            if (box) box.innerHTML = '<div class="nc-empty-state"><div class="nc-empty-desc">جاري التحميل...</div></div>';

            const msgQ = query(collection(db, "chats", studentId, "messages"), orderBy("timestamp", "asc"));
            unsubAdminThread = onSnapshot(msgQ, (snap) => {
                if (!box) return;
                if (snap.empty) {
                    box.innerHTML = '<div class="nc-empty-state"><div class="nc-empty-title">محادثة جديدة</div><div class="nc-empty-desc">اكتب أول رسالة للطالب بالأسفل.</div></div>';
                    return;
                }
                box.innerHTML = buildGroupedMessagesHtml(snap.docs, 'admin');
                box.scrollTop = box.scrollHeight;
                handleChatScroll('alcMessages', 'alcScrollDown');
                setDoc(doc(db, "chats", studentId), { unreadByAdmin: 0 }, { merge: true }).catch(() => {});
            });
        };

        window.closeAdminActiveChat = function() {
            document.getElementById('alcShell')?.classList.remove('chat-open');
            document.getElementById('alcQuickPopover')?.classList.remove('open');
            adminActiveChatId = null;
            if (unsubAdminThread) { unsubAdminThread(); unsubAdminThread = null; }
            renderAdminChatList();
        };

        window.useAdminQuickReply = function(chipBtn) {
            const inp = document.getElementById('alcInput');
            if (!inp || !adminActiveChatId) return;
            inp.value = chipBtn.innerText;
            autoResizeChatInput(inp);
            syncChatSendBtn('alcInput', 'alcSendBtn');
            document.getElementById('alcQuickPopover')?.classList.remove('open');
            inp.focus();
        };

        window.handleAdminChatKey = function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendAdminChatMessage();
            }
        };

        window.sendAdminChatMessage = async function() {
            const inp = document.getElementById('alcInput');
            const text = (inp?.value || '').trim();
            if (!text || !adminActiveChatId) return;

            const sid = adminActiveChatId;
            const userObj = appData.users.find(u => u.id === sid);
            inp.value = '';
            inp.style.height = '36px';
            syncChatSendBtn('alcInput', 'alcSendBtn');

            try {
                const chatRef = doc(db, "chats", sid);
                await addDoc(collection(chatRef, "messages"), {
                    text,
                    sender: 'admin',
                    senderName: currentLoggedInUser?.name || 'المدير العام',
                    timestamp: serverTimestamp()
                });
                await setDoc(chatRef, {
                    studentName: userObj?.name || document.getElementById('alcActiveName')?.innerText || sid,
                    studentGrade: userObj?.grade || '',
                    lastMessage: text,
                    lastSender: 'admin',
                    lastTimestamp: serverTimestamp(),
                    unreadByAdmin: 0,
                    unreadByStudent: increment(1)
                }, { merge: true });

                triggerPushNotification({
                    targetRole: 'student',
                    studentId: sid,
                    title: 'رد جديد من إدارة نبراس المعرفة',
                    body: text,
                    url: '/'
                });
            } catch (e) {
                showToast('تعذر إرسال الرد، تحقق من الاتصال.', 'error');
            }
        };

        window.clearActiveStudentChat = async function() {
            if (!adminActiveChatId) return;
            if (!confirm('هل تريد مسح جميع رسائل هذه المحادثة؟')) return;
            const sid = adminActiveChatId;
            try {
                const snap = await getDocs(collection(db, "chats", sid, "messages"));
                for (const d of snap.docs) { await deleteDoc(doc(db, "chats", sid, "messages", d.id)); }
                await deleteDoc(doc(db, "chats", sid));
                closeAdminActiveChat();
                showToast('تم مسح المحادثة بنجاح.', 'success');
            } catch (e) { showToast('تعذر مسح المحادثة.', 'error'); }
        };

        // ---------- محرك الدردشة الحية للطالب ----------
        function startStudentUnreadWatcher(studentId) {
            if (unsubStudentChatDoc) { unsubStudentChatDoc(); unsubStudentChatDoc = null; }
            studentUnreadFirstLoad = true;
            studentLastUnread = 0;

            unsubStudentChatDoc = onSnapshot(doc(db, "chats", studentId), (snap) => {
                const data = snap.exists() ? (snap.data() || {}) : {};
                const unread = Number(data.unreadByStudent) || 0;
                const badge = document.getElementById('studentChatUnreadBadge');
                const modalOpen = document.getElementById('inquiryModal')?.classList.contains('active');

                const hBadge = document.getElementById('stuHeaderUnreadBadge');
                [badge, hBadge].forEach(el => {
                    if (!el) return;
                    if (unread > 0 && !modalOpen) {
                        el.innerText = unread;
                        el.style.display = 'inline-flex';
                    } else {
                        el.style.display = 'none';
                    }
                });

                if (!studentUnreadFirstLoad && unread > studentLastUnread && !modalOpen) {
                    playLiveChatChime();
                    showLiveChatToast('رد جديد من الإدارة', data.lastMessage || 'لديك رسالة جديدة', () => openInquiryModal());
                }
                studentLastUnread = unread;
                studentUnreadFirstLoad = false;
            });
        }

        window.openInquiryModal = function() {
            if (!currentLoggedInUser) return;
            const m = document.getElementById('inquiryModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);

            const sid = currentLoggedInUser.id;
            const box = document.getElementById('studentChatMessages');
            const badge = document.getElementById('studentChatUnreadBadge');
            if (badge) badge.style.display = 'none';
            const hBadge = document.getElementById('stuHeaderUnreadBadge');
            if (hBadge) hBadge.style.display = 'none';

            setDoc(doc(db, "chats", sid), { unreadByStudent: 0 }, { merge: true }).catch(() => {});

            if (unsubStudentThread) { unsubStudentThread(); unsubStudentThread = null; }
            const msgQ = query(collection(db, "chats", sid, "messages"), orderBy("timestamp", "asc"));
            unsubStudentThread = onSnapshot(msgQ, (snap) => {
                if (!box) return;
                if (snap.empty) {
                    box.innerHTML = `<div class="nc-empty-state"><div class="nc-empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></div><div class="nc-empty-title">مرحباً بك في الدعم المباشر</div><div class="nc-empty-desc">اكتب سؤالك أو مشكلتك هنا وسيصل فوراً للإدارة، ويصلك الرد في نفس المحادثة.</div></div>`;
                    return;
                }
                box.innerHTML = buildGroupedMessagesHtml(snap.docs, 'student');
                box.scrollTop = box.scrollHeight;
                handleChatScroll('studentChatMessages', 'studentScrollDown');
                setDoc(doc(db, "chats", sid), { unreadByStudent: 0 }, { merge: true }).catch(() => {});
            });

            syncChatSendBtn('inquiryText', 'studentChatSendBtn');
            setTimeout(() => document.getElementById('inquiryText')?.focus(), 180);
        };

        window.closeInquiryModal = function() {
            const m = document.getElementById('inquiryModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
            if (unsubStudentThread) { unsubStudentThread(); unsubStudentThread = null; }
        };

        window.handleStudentChatKey = function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendInquiry();
            }
        };

        window.sendInquiry = async function() {
            if (!currentLoggedInUser) return;
            const inp = document.getElementById('inquiryText');
            const text = (inp?.value || '').trim();
            if (!text) return;

            const sid = currentLoggedInUser.id;
            const sName = currentLoggedInUser.name || sid;
            const sGrade = currentLoggedInUser.grade || '';
            inp.value = '';
            inp.style.height = '36px';
            syncChatSendBtn('inquiryText', 'studentChatSendBtn');

            try {
                const chatRef = doc(db, "chats", sid);
                await addDoc(collection(chatRef, "messages"), {
                    text,
                    sender: 'student',
                    senderName: sName,
                    timestamp: serverTimestamp()
                });

                await setDoc(chatRef, {
                    studentName: sName,
                    studentGrade: sGrade,
                    lastMessage: text,
                    lastSender: 'student',
                    lastTimestamp: serverTimestamp(),
                    unreadByAdmin: increment(1)
                }, { merge: true });

                triggerPushNotification({
                    targetRole: 'admin',
                    studentId: sid,
                    title: `رسالة جديدة من ${sName}`,
                    body: text,
                    url: '/'
                });
            } catch (e) {
                showToast('حدث انقطاع في الاتصال السحابي.', 'error');
            }
        };

        async function addPointsToStudent(pointsToAdd) {
            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                const docId = currentLoggedInUser.docId || currentLoggedInUser.id;
                try {
                    await updateDoc(doc(db, "users", docId), { points: increment(pointsToAdd) });
                } catch(e) {}
            }
        }

        async function ensureDefaultData() {
            try {
                const usersSnap = await getDocs(collection(db, "users"));
                if (usersSnap.empty) { for (const u of defaultUsers) { await setDoc(doc(db, "users", u.id), u); } }
                else {
                    const existingIds = usersSnap.docs.map(d => d.data().id);
                    for (const u of defaultUsers) { if (!existingIds.includes(u.id)) { await setDoc(doc(db, "users", u.id), u); } }
                }
            } catch (err) {}
        }

        function startRealtimeListeners() {
            onSnapshot(collection(db, "users"), (snapshot) => {
                appData.users = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.users.sort((a, b) => {
                    const roleOrder = { 'admin': 1, 'ads': 2, 'lib': 3, 'teacher': 3.5, 'student': 4 };
                    if (roleOrder[a.role] !== roleOrder[b.role]) return roleOrder[a.role] - roleOrder[b.role];
                    return (a.createdAt || 0) - (b.createdAt || 0); 
                });
                
                const dot = document.getElementById('login-sync-dot');
                if (dot) { dot.classList.add('online'); document.getElementById('login-sync-text').innerText = 'متصل بالسحابة'; }

                if (currentLoggedInUser) {
                    const updatedMe = appData.users.find(u => u.docId === currentLoggedInUser.docId || u.id === currentLoggedInUser.id);
                    if (updatedMe) {
                        currentLoggedInUser = updatedMe;
                        sessionStorage.setItem('nibrasActiveUser', JSON.stringify(updatedMe));
                        if (updatedMe.role === 'student') {
                            syncStudentProfileVisuals(updatedMe);
                            processDailyStreak(updatedMe);
                            renderHonorBoard();
                            if(document.getElementById('favorites-view').classList.contains('active')){ renderFavoritesList(); }
                            if(document.getElementById('storeModal')?.classList.contains('active')){ renderStoreUI(); }
                            if(document.getElementById('referralModal')?.classList.contains('active')){ renderReferralModalStats(); }
                        } else if (updatedMe.role === 'teacher') {
                            if (typeof window.syncTeacherProfileUI === 'function') window.syncTeacherProfileUI();
                        }
                    }
                }
                updateReferralRegisterBanner();
                updateUI();
            }, (err) => {
                console.error("Firestore users sync error:", err);
                const syncEl = document.getElementById('login-sync-text');
                if (syncEl) syncEl.innerText = 'خطأ اتصال: ' + (err && err.code ? err.code : 'تعذر الاتصال بالسحابة');
            });

            onSnapshot(collection(db, "subjects"), (snapshot) => {
                appData.subjects = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                if (document.getElementById('subjects-view').classList.contains('active')) { renderSubjectsList(); }
                updateUI();
            });

            onSnapshot(collection(db, "announcements"), (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === "added") {
                        const adData = change.doc.data();
                        if (adData.createdAt > appLoadTime && currentLoggedInUser && currentLoggedInUser.role === 'student') {
                            if ("Notification" in window && Notification.permission === "granted") {
                                new Notification("📢 إعلان أكاديمي عاجل!", { body: adData.title });
                            }
                        }
                    }
                });
                appData.announcements = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.announcements.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                updateUI();
            });

            onSnapshot(collection(db, "books"), (snapshot) => {
                appData.books = snapshot.docs.map(d => {
                    let data = d.data();
                    let s = (data.subject || '').trim();
                    let t = (data.title || '').trim();
                    // Auto-correction Magic for mistakenly swapped names
                    if ((s.includes('كتاب') || s.includes('الكتاب') || s.includes('نشاط') || s.includes('مذكرة') || s.includes('ورقة')) && (t.includes('مادة') || t.includes('ماده'))) {
                        data.subject = t.replace('مادة', '').replace('ماده', '').trim();
                        data.title = s;
                    }
                    return { docId: d.id, ...data };
                });
                appData.books.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                updateUI();
                if (currentActiveGradeCode && currentActiveSubjectName && currentActiveCategoryCode) { filterBooks(); }
                if(document.getElementById('favorites-view').classList.contains('active')){ renderFavoritesList(); }
            });
            
            onSnapshot(collection(db, "inquiries"), (snapshot) => {
                appData.inquiries = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.inquiries.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                updateUI();
            });

            onSnapshot(collection(db, "quizzes"), (snapshot) => {
                appData.quizzes = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                if (document.getElementById('quizzes-view').classList.contains('active')) { renderQuizzesList(); }
                updateUI();
            });

            onSnapshot(doc(db, "settings", "examCountdown"), (docSnap) => {
                appData.examCountdown = docSnap.exists() ? docSnap.data() : null;
                renderExamCountdown();
                updateCountdownAdminLabels();
            });

            onSnapshot(collection(db, "flashcards"), (snapshot) => {
                appData.flashcards = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.flashcards.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                if (document.getElementById('flashcards-view')?.classList.contains('active') && document.getElementById('flashcard-study-stage')?.style.display !== 'block') {
                    renderFlashcardsList();
                }
                updateUI();
            });

            onSnapshot(collection(db, "reports"), (snapshot) => {
                appData.reports = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.reports.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                updateUI();
            });

            onSnapshot(collection(db, "live_classes"), (snapshot) => {
                appData.liveClasses = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.liveClasses.sort((a, b) => {
                    if (Boolean(b.isLive) !== Boolean(a.isLive)) return b.isLive ? 1 : -1;
                    return (b.updatedAt || 0) - (a.updatedAt || 0);
                });
                if (typeof window.onLiveClassesUpdated === 'function') window.onLiveClassesUpdated();
            }, (err) => console.warn("live_classes listener:", err));

            onSnapshot(collection(db, "assignments"), (snapshot) => {
                appData.assignments = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.assignments.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                if (typeof window.onAssignmentsUpdated === 'function') window.onAssignmentsUpdated();
            }, (err) => console.warn("assignments listener:", err));

            onSnapshot(collection(db, "course_bundles"), (snapshot) => {
                appData.courseBundles = snapshot.docs.map(d => ({ docId: d.id, ...d.data() }));
                appData.courseBundles.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                if (typeof window.onCourseBundlesUpdated === 'function') window.onCourseBundlesUpdated();
            }, (err) => console.warn("course_bundles listener:", err));
        }

        window.switchUploadMode = function(mode) {
            currentUploadMode = mode; 
            const tabFile = document.getElementById('tab-file');
            const tabLink = document.getElementById('tab-link');
            const highlight = document.getElementById('segment-highlight-upload');
            
            if(mode === 'file') {
                tabFile.classList.add('active'); tabLink.classList.remove('active');
                highlight.style.right = '8px'; highlight.style.left = 'auto';
                document.getElementById('upload-file-box').style.display = 'block'; 
                document.getElementById('upload-link-box').style.display = 'none';
            } else {
                tabLink.classList.add('active'); tabFile.classList.remove('active');
                highlight.style.right = 'auto'; highlight.style.left = '8px';
                document.getElementById('upload-file-box').style.display = 'none'; 
                document.getElementById('upload-link-box').style.display = 'block';
            }
        };

        window.handleFileSelect = function(input) {
            if (input.files && input.files[0]) { 
                selectedBookFile = input.files[0]; 
                document.getElementById('selectedFileName').innerText = `✅ تم اختيار الملف: ${selectedBookFile.name}`; 
                document.getElementById('file-icon').innerText = '📦';
            }
        };

        const REFERRAL_REWARD_INVITER = 25;
        const REFERRAL_REWARD_NEW_USER = 10;
        const REFERRAL_DAILY_CAP = 5;

        function updateReferralRegisterBanner() {
            const banner = document.getElementById('ref-welcome-banner');
            const nameEl = document.getElementById('ref-inviter-name');
            if (!banner || !nameEl) return;
            const pendingRef = (localStorage.getItem('nibras_pending_ref') || '').trim();
            const deviceClaimed = !!localStorage.getItem('nibras_ref_claimed_device');
            if (!pendingRef || deviceClaimed) {
                banner.style.display = 'none';
                return;
            }
            const inviter = appData.users.find(u => u.id === pendingRef);
            if (inviter) {
                nameEl.innerText = inviter.name || pendingRef;
                banner.style.display = 'block';
            } else if (appData.users.length === 0) {
                nameEl.innerText = 'صديقك';
                banner.style.display = 'block';
            } else {
                banner.style.display = 'none';
            }
        }

        function getMyReferralLink() {
            const uid = currentLoggedInUser ? currentLoggedInUser.id : '';
            const base = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
                ? (window.location.origin + window.location.pathname)
                : 'https://nibras-almaarefa.netlify.app/';
            return `${base}?ref=${encodeURIComponent(uid)}`;
        }

        function renderReferralModalStats() {
            if (!currentLoggedInUser) return;
            const totalEl = document.getElementById('ref-total-count');
            const todayEl = document.getElementById('ref-today-count');
            const linkEl = document.getElementById('refLinkInput');
            const todayISO = getLocalISODate(0);
            const todayCount = (currentLoggedInUser.referralRewardDate === todayISO)
                ? (Number(currentLoggedInUser.referralRewardCountToday) || 0)
                : 0;
            if (totalEl) totalEl.innerText = Number(currentLoggedInUser.referralsCount) || 0;
            if (todayEl) todayEl.innerText = `${todayCount} / ${REFERRAL_DAILY_CAP}`;
            if (linkEl) linkEl.value = getMyReferralLink();
        }

        window.openReferralModal = function() {
            if (!currentLoggedInUser) return;
            renderReferralModalStats();
            const m = document.getElementById('referralModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closeReferralModal = function() {
            const m = document.getElementById('referralModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        window.copyReferralLink = async function() {
            const link = getMyReferralLink();
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(link);
                } else {
                    const inp = document.getElementById('refLinkInput');
                    inp.select();
                    document.execCommand('copy');
                }
                showToast('📋 تم نسخ رابط الدعوة الخاص بك! شاركه الآن واكسب الجواهر 💎', 'success');
            } catch (e) {
                showToast('انسخ الرابط يدوياً من المربع بالأعلى.', 'warning');
            }
        };

        window.shareReferralWhatsApp = function() {
            const link = getMyReferralLink();
            const msg = `🎓 أنصحك بمنصة *نبراس المعرفة* التعليمية!
كتب، مذكرات، اختبارات تفاعلية، وبطاقات مراجعة لكل المراحل.

🎁 سجّل عبر رابطي واحصل على *+10 جواهر* هدية ترحيبية فوراً:
${link}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
        };

        window.registerStudent = async function() {
            const name = document.getElementById('regName').value.trim(); const id = document.getElementById('regId').value.trim();
            const grade = document.getElementById('regGrade').value; const pass = document.getElementById('regPass').value.trim();
            if(!name || !id || !pass) return showToast('خطأ فني: يرجى استكمال تعبئة جميع الحقول.', 'error');
            const exists = appData.users.find(u => u.id === id); if(exists) return showToast('تنبيه أمني: هذا المعرف الأكاديمي مسجل بالفعل.', 'warning');
            const regBtn = document.getElementById('regBtn'); regBtn.disabled = true; regBtn.innerText = 'جاري المعالجة... ⏳';
            try {
                const pendingRef = (localStorage.getItem('nibras_pending_ref') || '').trim();
                const deviceAlreadyClaimed = !!localStorage.getItem('nibras_ref_claimed_device');
                const inviter = (pendingRef && pendingRef !== id && !deviceAlreadyClaimed)
                    ? appData.users.find(u => u.id === pendingRef)
                    : null;

                const isValidReferral = !!inviter;
                const startingPoints = isValidReferral ? REFERRAL_REWARD_NEW_USER : 0;

                const safePassHash = await hashPasswordSha256(pass);
                const newUser = {
                    id, pass, passHash: safePassHash, role: 'student', name, grade,
                    points: startingPoints,
                    streak: 0, lastLoginISO: '',
                    ownedTitles: [], activeTitle: '', ownedFrames: [], activeFrame: '',
                    favorites: {}, completedQuizzes: [], unlockedBooks: [],
                    referredBy: isValidReferral ? inviter.id : '',
                    referralsCount: 0,
                    createdAt: Date.now()
                };
                await setDoc(doc(db, "users", id), newUser);

                if (isValidReferral) {
                    try {
                        const inviterDocId = inviter.docId || inviter.id;
                        const todayISO = getLocalISODate(0);
                        const todayCount = (inviter.referralRewardDate === todayISO)
                            ? (Number(inviter.referralRewardCountToday) || 0)
                            : 0;

                        const inviterUpdate = { referralsCount: increment(1) };
                        if (todayCount < REFERRAL_DAILY_CAP) {
                            inviterUpdate.points = increment(REFERRAL_REWARD_INVITER);
                            inviterUpdate.referralRewardDate = todayISO;
                            inviterUpdate.referralRewardCountToday = todayCount + 1;
                        }
                        await updateDoc(doc(db, "users", inviterDocId), inviterUpdate);
                    } catch (refErr) { console.log("Referral reward error:", refErr); }

                    localStorage.setItem('nibras_ref_claimed_device', '1');
                    localStorage.removeItem('nibras_pending_ref');
                    showToast(`🎉 تهانينا! تم تفعيل حسابك وحصلت على +${REFERRAL_REWARD_NEW_USER} جواهر هدية ترحيبية 💎`, 'success');
                } else {
                    showToast('تهانينا! تم تدشين حسابك بنجاح.', 'success');
                }
                hideRegister();
            } catch (e) { showToast('حصل انقطاع في الاتصال، حاول مجدداً.', 'error'); } finally { regBtn.disabled = false; regBtn.innerText = 'تفعيل الحساب الآن ✨'; }
        };

        window.login = async function() {
            const user = document.getElementById('username').value.trim(); const pass = document.getElementById('password').value.trim();
            const errorMsg = document.getElementById('errorMsg');
            const loginBtn = document.getElementById('loginBtn');
            
            errorMsg.style.display = 'none';
            if (!user || !pass) { errorMsg.innerText = 'يُمنع الدخول! الرجاء إدخال المعرف والشفرة السرية.'; errorMsg.style.display = 'block'; return; }
            
            loginBtn.disabled = true; loginBtn.innerText = 'جاري مطابقة الهوية... 🔍';
            
            setTimeout(async () => {
                const candidates = appData.users.filter(u => u.id === user);
                let foundUser = null;
                for (const cand of candidates) {
                    if (await verifyUserPassword(pass, cand.pass) || (cand.passHash && await verifyUserPassword(pass, cand.passHash))) {
                        foundUser = cand;
                        break;
                    }
                }
                if (foundUser) {
                    // Save SHA-256 hash in `passHash` without touching `pass` so the old site stays 100% compatible
                    if (!foundUser.passHash) {
                        try {
                            const hVal = await hashPasswordSha256(pass);
                            if (isHashedPassword(hVal)) {
                                foundUser.passHash = hVal;
                                updateDoc(doc(db, "users", foundUser.docId || foundUser.id), { passHash: hVal }).catch(() => {});
                            }
                        } catch (e) {}
                    }
                    loginUserSession(foundUser);
                    if (foundUser.role === 'student') {
                        processDailyStreak(foundUser);
                    }
                } else {
                    errorMsg.innerText = 'وصول مرفوض! تأكد من المعرف وكلمة المرور.';
                    errorMsg.style.display = 'block';
                }
                loginBtn.disabled = false; loginBtn.innerText = 'دخول للبوابة 🚀';
            }, 400);
        };

        function loginUserSession(foundUser) {
            try {
                currentLoggedInUser = foundUser;
                sessionStorage.setItem('nibrasActiveUser', JSON.stringify(foundUser));
                
                document.querySelectorAll('.dashboard, .auth-section, .view-section').forEach(d => {
                    d.classList.remove('active');
                    d.style.display = 'none';
                });
                
                const libFab = document.getElementById('lib-fab-container');
                if (libFab) libFab.style.display = 'none';
                
                let targetDash = null;
                const inquiryBtn = document.getElementById('floatingInquiryBtn');
                const aiBtn = document.getElementById('floatingAiBtn');
                
                const role = (foundUser.role || '').toLowerCase().trim();

                if(role === 'admin') { 
                    targetDash = document.getElementById('admin-dashboard');
                    if(inquiryBtn) inquiryBtn.style.display = 'none';
                    if(aiBtn) aiBtn.style.display = 'none'; 
                    switchAdminScreen('admin-overview-view');
                    startAdminLiveInbox();
                    setupFCMToken(foundUser.docId || foundUser.id, false);
                } 
                else if(role === 'ads' || role === 'ads_manager') { 
                    targetDash = document.getElementById('ads-dashboard');
                    if(inquiryBtn) inquiryBtn.style.display = 'none';
                    if(aiBtn) aiBtn.style.display = 'none'; 
                } 
                else if(role === 'lib' || role === 'lib_manager') { 
                    targetDash = document.getElementById('lib-dashboard');
                    if(inquiryBtn) inquiryBtn.style.display = 'none';
                    if(aiBtn) aiBtn.style.display = 'none';
                    if (libFab) libFab.style.display = 'none';
                    switchLibScreen('lib-overview-view');
                    renderLibReports();
                }
                else if(role === 'teacher') {
                    targetDash = document.getElementById('teacher-dashboard');
                    if(inquiryBtn) inquiryBtn.style.display = 'none';
                    if(aiBtn) aiBtn.style.display = 'none';
                    if (typeof window.initTeacherDashboard === 'function') window.initTeacherDashboard(foundUser);
                } 
                else if(role === 'student') {
                    syncStudentProfileVisuals(foundUser);
                    targetDash = document.getElementById('student-dashboard');
                    if(inquiryBtn) inquiryBtn.style.display = 'flex';
                    if(aiBtn) aiBtn.style.display = 'flex';
                    switchStudentScreen('student-home-view'); 
                    setupFCMToken(foundUser.docId || foundUser.id, false);
                    startStudentUnreadWatcher(foundUser.id);
                    renderHonorBoard();
                    renderExamCountdown();
                    if (typeof window.renderStudentLiveHomeBanner === 'function') window.renderStudentLiveHomeBanner();
                    if (typeof window.initInlineTips === 'function') window.initInlineTips();
                    if (typeof window.maybeShowNewStudentGuide === 'function') window.maybeShowNewStudentGuide(foundUser);
                    if (typeof window.onAssignmentsUpdated === 'function') window.onAssignmentsUpdated();
                    if (typeof window.refreshStudyPlannerSummary === 'function') window.refreshStudyPlannerSummary();
                    if (typeof window.syncMistakesFromCloud === 'function') window.syncMistakesFromCloud();
                    if (typeof window.onCourseBundlesUpdated === 'function') window.onCourseBundlesUpdated();
                    if (typeof window.syncOfflineEarnedGems === 'function') window.syncOfflineEarnedGems();
                } else {
                    targetDash = document.getElementById('login-section');
                    sessionStorage.removeItem('nibrasActiveUser');
                    showToast('خطأ: صلاحية الحساب غير معروفة.', 'error');
                }
                
                if (targetDash) {
                    const isAuthTarget = targetDash.classList.contains('auth-section');
                    document.body.classList.toggle('on-auth-screen', isAuthTarget);
                    document.body.classList.toggle('on-student-dash', targetDash.id === 'student-dashboard');
                    document.body.classList.toggle('on-admin-dash', targetDash.id === 'admin-dashboard');
                    document.body.classList.toggle('on-lib-dash', targetDash.id === 'lib-dashboard');
                    document.body.classList.toggle('on-teacher-dash', targetDash.id === 'teacher-dashboard');
                    targetDash.style.display = isAuthTarget ? 'flex' : 'block';
                    setTimeout(()=>targetDash.classList.add('active'),10);
                } else {
                    const loginSec = document.getElementById('login-section');
                    if (loginSec) {
                        loginSec.style.display = 'block';
                        setTimeout(()=>loginSec.classList.add('active'),10);
                    }
                }
                
                try { updateUI(); } catch (e) { console.error("UpdateUI Error:", e); }
                
                document.querySelectorAll('.animate-fade-in').forEach(el => {
                    el.style.animation = 'none';
                    el.offsetHeight; 
                    el.style.animation = null; 
                });
            } catch (error) {
                console.error("Login Session Error: ", error);
                alert("حدث خطأ في النظام: " + error.message);
                sessionStorage.removeItem('nibrasActiveUser');
                window.location.reload();
            }
        }

        /* 
           الحل الجذري النهائي لمشكلة الشاشة السوداء عند الخروج 
           عن طريق مسح الجلسة وعمل Hard Reload لضمان تصفير جميع الخصائص والحركات 100%
        */
        window.logout = function() {
            sessionStorage.removeItem('nibrasActiveUser');
            window.location.reload(); 
        };

        window.toggleNewUserTeacherFields = function() {
            const role = document.getElementById('newUserRole')?.value || 'teacher';
            const box = document.getElementById('newTeacherExtraFields');
            if (box) box.classList.toggle('visible', role === 'teacher');
        };

        window.openAdminAddTeacherQuick = function() {
            switchAdminScreen('admin-users-view');
            const c = document.getElementById('addUserContainer');
            if (c && !c.classList.contains('active')) toggleAddUserForm();
            const roleSel = document.getElementById('newUserRole');
            if (roleSel) {
                roleSel.value = 'teacher';
                toggleNewUserTeacherFields();
            }
            setTimeout(() => document.getElementById('newUserName')?.focus(), 180);
        };

        window.addUser = async function() {
            const name = (document.getElementById('newUserName')?.value || '').trim();
            const customIdRaw = (document.getElementById('newUserCustomId')?.value || '').trim();
            const pass = (document.getElementById('newUserPass')?.value || '').trim();
            const role = document.getElementById('newUserRole')?.value || 'student';
            if(!name || !pass) return showToast("مرفوض: يرجى إدخال الاسم وكلمة المرور.", "error");

            let cleanId = customIdRaw.replace(/[\s/\\#?]+/g, '_');
            if (!cleanId) {
                cleanId = role === 'teacher'
                    ? ('t_' + Math.floor(1000 + Math.random() * 9000))
                    : name.replace(/[\s/\\#?]+/g, '_');
            }
            const exists = appData.users.find(u => u.id === cleanId || u.docId === cleanId);
            const userId = exists ? (cleanId + '_' + Math.floor(100 + Math.random() * 900)) : cleanId;

            const tSubject = role === 'teacher' ? ((document.getElementById('newTeacherSubject')?.value || '').trim() || 'مادة عامة') : '';
            const tGradeCode = role === 'teacher' ? (document.getElementById('newTeacherGrade')?.value || 's3_sci') : '';
            const gradeDisplay = role === 'teacher'
                ? (gradeNames[tGradeCode] || tGradeCode)
                : (role === 'student' ? 'الثالث الثانوي - علمي' : 'إداري');

            const hashedPass = await hashPasswordSha256(pass);
            const newUserDoc = {
                id: userId,
                pass: pass,
                passHash: hashedPass,
                role: role,
                name: name,
                grade: gradeDisplay,
                points: 0,
                favorites: {},
                completedQuizzes: [],
                unlockedBooks: [],
                createdAt: Date.now()
            };
            if (role === 'teacher') {
                newUserDoc.subject = tSubject;
                newUserDoc.gradeCode = tGradeCode;
                newUserDoc.assignedBy = currentLoggedInUser ? (currentLoggedInUser.id || 'admin') : 'admin';
            }

            try {
                await setDoc(doc(db, "users", userId), newUserDoc);
                document.getElementById('newUserName').value = '';
                if (document.getElementById('newUserCustomId')) document.getElementById('newUserCustomId').value = '';
                document.getElementById('newUserPass').value = '';
                if (document.getElementById('newTeacherSubject')) document.getElementById('newTeacherSubject').value = '';
                toggleAddUserForm();
                showToast('تم إنشاء الحساب بنجاح ✅', 'success');
                if (role === 'teacher') {
                    openTeacherCredsModal({ ...newUserDoc, pass });
                }
            } catch (e) {
                showToast('تعذر حفظ الحساب في قاعدة البيانات.', 'error');
            }
        };
        window.deleteUser = async function(docId) { if(confirm('⚠️ ستقوم بإبادة هذا الحساب. تأكيد؟')) { try { await deleteDoc(doc(db, "users", docId)); showToast('تم مسح الحساب.', 'success'); } catch (e) {} } };
        
        window.openEditUserModal = function(docId) {
            const user = appData.users.find(u => (u.docId || u.id) === docId);
            if(user) {
                document.getElementById('editUserDocIdHidden').value = user.docId || user.id;
                document.getElementById('editUserName').value = user.name;
                document.getElementById('editUserUsername').value = user.id;
                const epEl = document.getElementById('editUserPass');
                if (epEl) {
                    epEl.value = isHashedPassword(user.pass) ? '' : (user.pass || '');
                    epEl.placeholder = isHashedPassword(user.pass) ? '🔒 مشفّرة — اتركها فارغة أو اكتب كلمة مرور جديدة' : 'مفتاح الدخول';
                }
                const tExtra = document.getElementById('editTeacherExtraFields');
                if (tExtra) {
                    const isTeacher = user.role === 'teacher';
                    tExtra.style.display = isTeacher ? 'block' : 'none';
                    if (isTeacher) {
                        document.getElementById('editTeacherSubject').value = user.subject || '';
                        const gc = user.gradeCode || reverseGradeNames[user.grade] || 's3_sci';
                        document.getElementById('editTeacherGrade').value = gc;
                    }
                }
                document.getElementById('editUserModal').style.display = 'flex';
                setTimeout(()=>document.getElementById('editUserModal').classList.add('active'),10);
            }
        };
        window.closeEditUserModal = function() { document.getElementById('editUserModal').classList.remove('active'); setTimeout(()=>document.getElementById('editUserModal').style.display = 'none',300); };
        window.saveUserEdit = async function() {
            const docId = document.getElementById('editUserDocIdHidden').value; const newName = document.getElementById('editUserName').value.trim(); const newUsername = document.getElementById('editUserUsername').value.trim(); const newPass = document.getElementById('editUserPass').value.trim();
            if(newName && newUsername) {
                const payload = { name: newName, id: newUsername };
                if (newPass) { payload.pass = newPass; payload.passHash = await hashPasswordSha256(newPass); }
                const target = appData.users.find(u => (u.docId || u.id) === docId);
                if (target && target.role === 'teacher') {
                    const newSubj = (document.getElementById('editTeacherSubject')?.value || '').trim();
                    const newGCode = document.getElementById('editTeacherGrade')?.value || 's3_sci';
                    payload.subject = newSubj || target.subject || 'مادة عامة';
                    payload.gradeCode = newGCode;
                    payload.grade = gradeNames[newGCode] || newGCode;
                }
                try { await updateDoc(doc(db, "users", docId), payload); closeEditUserModal(); showToast('تم التحديث بنجاح ✅', 'success'); } catch (e) {}
            }
        };

        window.openGrantGemsModal = function(docId) {
            closeAllDrawers();
            const user = appData.users.find(u => (u.docId || u.id) === docId);
            if (!user) return;
            document.getElementById('grantGemsUserDocId').value = user.docId || user.id;
            document.getElementById('grantGemsStudentName').innerText = user.name || 'طالب';
            document.getElementById('grantGemsCurrentBalance').innerText = user.points || 0;
            document.getElementById('grantGemsAmount').value = '';
            const modal = document.getElementById('grantGemsModal');
            modal.style.display = 'flex';
            setTimeout(() => modal.classList.add('active'), 10);
        };

        window.closeGrantGemsModal = function() {
            const modal = document.getElementById('grantGemsModal');
            modal.classList.remove('active');
            setTimeout(() => modal.style.display = 'none', 300);
        };

        window.setQuickGems = function(val) {
            document.getElementById('grantGemsAmount').value = val;
        };

        window.applyGrantGems = async function(mode) {
            const docId = document.getElementById('grantGemsUserDocId').value;
            const amount = parseInt(document.getElementById('grantGemsAmount').value, 10);

            if (isNaN(amount) || amount < 0) {
                return showToast('يرجى إدخال رقم صحيح للجواهر.', 'warning');
            }
            if (mode === 'add' && amount === 0) {
                return showToast('أدخل عدداً أكبر من 0 لإضافته.', 'warning');
            }

            try {
                if (mode === 'add') {
                    await updateDoc(doc(db, "users", docId), { points: increment(amount) });
                    showToast(`تمت إضافة ${amount} جوهرة للطالب بنجاح! 💎`, 'success');
                } else {
                    await updateDoc(doc(db, "users", docId), { points: amount });
                    showToast(`تم تعيين رصيد الطالب إلى ${amount} جوهرة! 💎`, 'success');
                }
                closeGrantGemsModal();
            } catch (e) {
                showToast('حدث خطأ أثناء تحديث الجواهر.', 'error');
            }
        };
        
        window.openEditProfileModal = function() { 
            if(currentLoggedInUser){ 
                document.getElementById('editStudentName').value = currentLoggedInUser.name; 
                document.getElementById('editStudentGrade').value = currentLoggedInUser.grade || 'الثالث الثانوي - علمي'; 
                const spEl = document.getElementById('editStudentPass');
                if (spEl) {
                    spEl.value = isHashedPassword(currentLoggedInUser.pass) ? '' : (currentLoggedInUser.pass || '');
                    spEl.placeholder = isHashedPassword(currentLoggedInUser.pass) ? '🔒 مشفّرة — اتركها فارغة للإبقاء عليها' : 'أدخل كلمة مرور جديدة قوية';
                }
                const ppInp = document.getElementById('editStudentParentPin');
                if (ppInp) ppInp.value = currentLoggedInUser.parentPin || ''; 
                document.getElementById('editProfileModal').style.display = 'flex'; 
                setTimeout(()=>document.getElementById('editProfileModal').classList.add('active'),10);
            } 
        };
        window.closeEditProfileModal = function() { document.getElementById('editProfileModal').classList.remove('active'); setTimeout(()=>document.getElementById('editProfileModal').style.display = 'none',300); };
        window.saveStudentProfile = async function() {
            if(currentLoggedInUser){ const nName = document.getElementById('editStudentName').value.trim(); const nGrade = document.getElementById('editStudentGrade').value; const nPass = document.getElementById('editStudentPass').value.trim();
            const nPin = (document.getElementById('editStudentParentPin')?.value || '').trim();
            if (nPin && !/^\d{4,6}$/.test(nPin)) { return showToast('رمز متابعة ولي الأمر يجب أن يكون من 4 إلى 6 أرقام أو فارغاً.', 'warning'); }
            if(nName){ try { const pUpd = { name: nName, grade: nGrade, parentPin: nPin }; if (nPass) { pUpd.pass = nPass; pUpd.passHash = await hashPasswordSha256(nPass); } await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), pUpd); closeEditProfileModal(); showToast('تم حفظ تعديلات البروفايل بنجاح.', 'success'); } catch (e) {} } }
        };

        window.addSubject = async function() {
            const grade = document.getElementById('newSubjectGrade').value;
            const subName = document.getElementById('newSubjectName').value.trim();
            if(!grade || !subName) return showToast('الرجاء اختيار الصف بدقة وصياغة اسم المادة.', 'warning');
            try {
                await addDoc(collection(db, "subjects"), { name: subName, grade: grade, createdAt: Date.now() });
                document.getElementById('newSubjectName').value = '';
                showToast('تمت إضافة المادة التخصصية بنجاح!', 'success');
                closeAddSubjectModal();
            } catch (e) { showToast('عطل في حفظ المادة.', 'error'); }
        };
        
        window.deleteSubject = async function(docId) { 
            if(confirm('سيتم حذف هيكل هذه المادة (الكتب المسجلة بها ستبقى بأمان)، متابعة؟')) { 
                try { await deleteDoc(doc(db, "subjects", docId)); showToast('تم إزالة المادة.', 'success'); } catch (e) {} 
            } 
        };

        window.addAnnouncement = async function() {
            const t = document.getElementById('adTitle').value.trim();
            const c = document.getElementById('adContent').value.trim();
            if(t && c){
                const b = document.getElementById('addAdBtn');
                b.disabled = true; b.innerText = "جاري البث... 📡";
                try {
                    await addDoc(collection(db, "announcements"), { title: t, content: c, date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now() });
                    triggerPushNotification({ targetRole: 'all_students', title: `📢 ${t}`, body: c.slice(0, 180), url: '/' });
                    document.getElementById('adTitle').value = ''; document.getElementById('adContent').value = ''; showToast('تم بث التوجيهات وإرسال إشعار للطلاب بنجاح!', 'success');
                } catch (e) { showToast('خطأ أثناء البث.', 'error'); } finally { b.disabled = false; b.innerText = "تعميم ونشر فوري 🚀"; }
            }
        };

        window.deleteAd = async function(docId) { if(confirm('هل أنت متأكد من سحب هذا التعميم؟')) { try { await deleteDoc(doc(db, "announcements", docId)); showToast('تم السحب.', 'success'); } catch (e) {} } };
        window.deleteInquiry = async function(docId) { if(confirm('تأكيد: إرسال هذه الشكوى للأرشيف؟')) { try { await deleteDoc(doc(db, "inquiries", docId)); } catch (e) {} } };
        
        window.openEditAdModal = function(docId) { 
            const ad = appData.announcements.find(a => a.docId === docId); 
            if(ad){ 
                document.getElementById('editAdDocIdHidden').value = ad.docId; 
                document.getElementById('editAdTitle').value = ad.title; 
                document.getElementById('editAdContent').value = ad.content; 
                document.getElementById('editAdModal').style.display = 'flex'; 
                setTimeout(()=>document.getElementById('editAdModal').classList.add('active'),10);
            } 
        }
        window.closeEditAdModal = function() { document.getElementById('editAdModal').classList.remove('active'); setTimeout(()=>document.getElementById('editAdModal').style.display = 'none',300); }
        window.saveAdEdit = async function() { const id = document.getElementById('editAdDocIdHidden').value; const t = document.getElementById('editAdTitle').value.trim(); const c = document.getElementById('editAdContent').value.trim(); if(t && c){ try { await updateDoc(doc(db, "announcements", id), { title: t, content: c }); closeEditAdModal(); showToast('تم تحديث التعميم.', 'success'); } catch (e) {} } }

        window.deleteBook = async function(docId) { if(confirm('⚠️ سيتم تدمير الملف من السيرفرات. استمرار؟')) { try { const cq = query(collection(db, "book_chunks"), where("bookId", "==", docId)); const snap = await getDocs(cq); for (const d of snap.docs) { await deleteDoc(doc(db, "book_chunks", d.id)); } await deleteDoc(doc(db, "books", docId)); showToast('تم التدمير بنجاح.', 'success'); } catch (e) {} } };
        window.deleteQuiz = async function(docId) { if(confirm('سيتم تعطيل وتدمير هذا التحدي بالكامل، موافق؟')) { try { await deleteDoc(doc(db, "quizzes", docId)); showToast('تم الحذف.', 'success'); } catch (e) {} } };
        
        function readFileAsDataURL(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); }); }
        
        window.addBook = async function() {
            const t = document.getElementById('bookTitle').value.trim(); const g = document.getElementById('bookGrade').value; const c = document.getElementById('bookCategory').value; 
            const s = document.getElementById('bookSubject').value; 
            const price = parseInt(document.getElementById('bookPrice').value) || 0;
            if(!t || !s || !g) return showToast('تنبيه: يرجى إدراج كامل وسوم الملف ليقبله النظام.', 'warning');
            const btn = document.getElementById('uploadBookBtn'); const progC = document.getElementById('uploadProgressContainer'); const progB = document.getElementById('uploadProgressBar'); const progT = document.getElementById('uploadProgressText');
            
            if (currentUploadMode === 'link') {
                const u = document.getElementById('bookUrlInput').value.trim(); if (!u) return showToast("أدخل مسار الرابط أولاً", 'error'); btn.disabled = true; btn.innerText = "جاري التحقق والنشر...";
                try { await addDoc(collection(db, "books"), { title: t, subject: s, grade: g, category: c, price: price, storageType: 'link', externalUrl: u, fileName: t, downloads: 0, date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now() }); document.getElementById('bookTitle').value = ''; document.getElementById('bookUrlInput').value = ''; document.getElementById('bookPrice').value = '0'; showToast('تم تخزين ودمج الرابط بنجاح!', 'success'); closeAddBookModal(); } catch (e) {} finally { btn.disabled = false; btn.innerText = "تشفير ونشر المحتوى للطلاب 🚀"; }
            } else {
                if (!selectedBookFile) return showToast('الرجاء اختيار ملف محلي.', 'error'); if (selectedBookFile.size > 15 * 1024 * 1024) return showToast('لقد تجاوزت الحد الأقصى للمحرك (15 ميجابايت).', 'error');
                btn.disabled = true; btn.innerText = "محرك التشفير يعمل الآن... 🔐"; progC.style.display = 'block'; progB.style.width = '5%'; progT.innerText = '5%';
                try {
                    const dataUrl = await readFileAsDataURL(selectedBookFile); const chunkSize = 650000; const totalChunks = Math.ceil(dataUrl.length / chunkSize);
                    const bookDocRef = await addDoc(collection(db, "books"), { title: t, subject: s, grade: g, category: c, price: price, storageType: 'cloud_file', fileName: selectedBookFile.name, mimeType: selectedBookFile.type || 'application/pdf', fileSize: selectedBookFile.size, totalChunks: totalChunks, downloads: 0, date: new Date().toLocaleDateString('ar-EG'), createdAt: Date.now() });
                    for (let i = 0; i < totalChunks; i++) { const chunkData = dataUrl.slice(i * chunkSize, (i + 1) * chunkSize); await setDoc(doc(db, "book_chunks", `${bookDocRef.id}_${i}`), { bookId: bookDocRef.id, index: i, data: chunkData }); const p = Math.round(((i + 1) / totalChunks) * 100); progB.style.width = p + '%'; progT.innerText = `${p}%`; }
                    document.getElementById('bookTitle').value = ''; document.getElementById('bookFileInput').value = ''; document.getElementById('selectedFileName').innerText = 'انقر هنا لاستعراض ملفات جهازك ورفعها'; document.getElementById('file-icon').innerText = '📄'; document.getElementById('bookPrice').value = '0'; selectedBookFile = null; showToast('اكتمل الرفع السحابي 100% بنجاح!', 'success'); closeAddBookModal();
                } catch (e) { showToast("انفصال في خط الرفع.", 'error'); } finally { btn.disabled = false; btn.innerText = "تشفير ونشر المحتوى للطلاب 🚀"; setTimeout(() => { progC.style.display = 'none'; progB.style.width = '0%'; }, 1500); }
            }
        };

        window.addQuizQuestionField = function() {
            const wrap = document.getElementById('quizBuilderQuestions');
            if (!wrap) return;
            const idx = wrap.children.length + 1;
            const card = document.createElement('div');
            card.className = 'quiz-builder-card';
            card.style.cssText = 'background:var(--card-bg);padding:16px;border-radius:14px;margin-bottom:14px;border:1px solid var(--border-color);box-shadow:0 2px 10px rgba(0,0,0,0.03);';
            card.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:10px;">
                    <span class="q-num-badge" style="background:var(--primary-light);color:var(--primary);padding:4px 12px;border-radius:8px;font-weight:900;font-size:14px;">السؤال (${idx})</span>
                    <button type="button" class="btn btn-sm btn-danger" style="padding:6px 12px;width:auto;" onclick="removeQuizQuestionField(this)">🗑️ حذف</button>
                </div>
                <input type="text" class="form-control q-text" placeholder="اكتب صياغة السؤال بوضوح تام..." style="margin-bottom:10px;padding:12px;font-size:14px;">
                <div class="quiz-builder-opts" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
                    <input type="text" class="form-control q-opt" placeholder="الخيار (أ) *" style="margin:0;padding:11px;font-size:14px;">
                    <input type="text" class="form-control q-opt" placeholder="الخيار (ب) *" style="margin:0;padding:11px;font-size:14px;">
                    <input type="text" class="form-control q-opt" placeholder="الخيار (ج) - اختياري" style="margin:0;padding:11px;font-size:14px;">
                    <input type="text" class="form-control q-opt" placeholder="الخيار (د) - اختياري" style="margin:0;padding:11px;font-size:14px;">
                </div>
                <select class="form-control q-correct" style="margin:0;background:var(--success-light);border-color:var(--success);color:var(--success);font-weight:900;padding:11px;font-size:14px;">
                    <option value="0">✅ الإجابة الصحيحة: الخيار الأول (أ)</option>
                    <option value="1">✅ الإجابة الصحيحة: الخيار الثاني (ب)</option>
                    <option value="2">✅ الإجابة الصحيحة: الخيار الثالث (ج)</option>
                    <option value="3">✅ الإجابة الصحيحة: الخيار الرابع (د)</option>
                </select>
            `;
            wrap.appendChild(card);
        };

        window.removeQuizQuestionField = function(btn) {
            const wrap = document.getElementById('quizBuilderQuestions');
            if (!wrap || wrap.children.length <= 1) return showToast('يجب أن يحتوي الاختبار على سؤال واحد على الأقل.', 'warning');
            btn.closest('.quiz-builder-card').remove();
            Array.from(wrap.children).forEach((el, i) => {
                const badge = el.querySelector('.q-num-badge');
                if (badge) badge.innerText = `السؤال (${i + 1})`;
            });
        };

        window.addQuiz = async function() {
            const t = document.getElementById('quizTitle').value.trim();
            const g = document.getElementById('quizGrade').value;
            const s = document.getElementById('quizSubject').value;
            const timeLimit = Math.max(0, parseInt(document.getElementById('quizTimeLimit').value, 10) || 0);
            const pointsPerQuestion = Math.max(1, parseInt(document.getElementById('quizPointsPerQ').value, 10) || 10);

            if(!t || !g || !s) return showToast('يرجى إدخال اسم الاختبار واختيار الصف والمادة.', 'warning');

            const cards = Array.from(document.querySelectorAll('#quizBuilderQuestions .quiz-builder-card'));
            if (cards.length === 0) return showToast('أضف سؤالاً واحداً على الأقل.', 'warning');

            const questions = [];
            for (let i = 0; i < cards.length; i++) {
                const card = cards[i];
                const qText = card.querySelector('.q-text').value.trim();
                const rawOpts = Array.from(card.querySelectorAll('.q-opt')).map(inp => inp.value.trim());
                const rawCorrect = parseInt(card.querySelector('.q-correct').value, 10);

                if (!qText) return showToast(`يرجى كتابة نص السؤال رقم (${i + 1}).`, 'warning');
                if (!rawOpts[0] || !rawOpts[1]) return showToast(`يجب تعبئة الخيارين (أ) و (ب) على الأقل في السؤال رقم (${i + 1}).`, 'warning');
                if (!rawOpts[rawCorrect]) return showToast(`الإجابة الصحيحة المختارة في السؤال رقم (${i + 1}) فارغة!`, 'warning');

                const options = [];
                let mappedCorrect = 0;
                rawOpts.forEach((opt, idx) => {
                    if (opt) {
                        if (idx === rawCorrect) mappedCorrect = options.length;
                        options.push(opt);
                    }
                });
                questions.push({ text: qText, options, correctIndex: mappedCorrect });
            }

            const btn = document.getElementById('saveQuizBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري النشر... ⏳'; }
            try {
                await addDoc(collection(db, "quizzes"), {
                    title: t, grade: g, subject: s,
                    timeLimit: timeLimit,
                    pointsPerQuestion: pointsPerQuestion,
                    questions: questions,
                    date: new Date().toLocaleDateString('ar-EG'),
                    createdAt: Date.now()
                });
                document.getElementById('quizTitle').value = '';
                document.getElementById('quizTimeLimit').value = '5';
                document.getElementById('quizPointsPerQ').value = '10';
                const wrap = document.getElementById('quizBuilderQuestions');
                if (wrap) { wrap.innerHTML = ''; addQuizQuestionField(); }
                showToast(`تم نشر التحدي بنجاح (${questions.length} أسئلة)! 🚀`, 'success');
                closeAddQuizModal();
            } catch (e) {
                showToast('خطأ داخلي في حفظ الاختبار.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.innerText = 'رفع ونشر التحدي بالمنصة 🚀'; }
            }
        };

        window.toggleFavorite = async function(bookId) {
            if(!currentLoggedInUser) return;
            const uDocId = currentLoggedInUser.docId || currentLoggedInUser.id;
            let favs = currentLoggedInUser.favorites || {};
            if(favs[bookId] !== undefined) { delete favs[bookId]; showToast('تم إزالة الملف من المفضلات.', 'warning'); } else { favs[bookId] = ""; showToast('تم إضافة الملف لمفضلاتك.', 'success'); }
            try { await updateDoc(doc(db, "users", uDocId), { favorites: favs }); } catch(e){}
        };

        window.saveNote = async function(bookId, text) {
            if(!currentLoggedInUser) return;
            const uDocId = currentLoggedInUser.docId || currentLoggedInUser.id;
            let favs = currentLoggedInUser.favorites || {};
            if(favs[bookId] !== undefined) {
                favs[bookId] = text;
                try { await updateDoc(doc(db, "users", uDocId), { favorites: favs }); showToast('تم تشفير وتثبيت ملخصك بأمان! 🔒', 'success'); } catch(e){}
            }
        };

        window.unlockBook = async function(bookId, price) {
            if(!currentLoggedInUser) return;
            if((currentLoggedInUser.points || 0) < price) { return showToast(`عفواً! رصيدك غير كافٍ.`, 'error'); }
            if(confirm(`سيتم سحب ${price} ماسة ذهبية من رصيدك مقابل منحك صلاحية فتح وتنزيل هذا الملف مدى الحياة، جاهز؟`)) {
                try {
                    let unl = currentLoggedInUser.unlockedBooks || []; unl.push(bookId);
                    await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), { points: increment(-price), unlockedBooks: unl });
                    showToast('تم تحطيم القفل وتفعيل الملف لك! 🎉', 'success');
                } catch(e) { showToast('حصل تشويش في الشبكة.', 'error'); }
            }
        };

        // ===== V23.0: In-App File Viewer Modal + Smart Google Drive Embed =====
        let activePreviewBookId = '';
        let activePreviewExternalUrl = '';
        let activePreviewBlobUrl = '';

        function toEmbeddableUrl(rawUrl) {
            const url = (rawUrl || '').trim();
            // Convert Google Drive view/share links to /preview for seamless in-app reading
            const m1 = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
            if (m1 && m1[1]) return `https://drive.google.com/file/d/${m1[1]}/preview`;
            const m2 = url.match(/drive\.google\.com\/(?:open|uc)\?.*id=([a-zA-Z0-9_-]+)/);
            if (m2 && m2[1]) return `https://drive.google.com/file/d/${m2[1]}/preview`;
            return url;
        }

        function isImageUrlOrMime(url, mime) {
            if (mime && mime.startsWith('image/')) return true;
            return /\.(png|jpe?g|gif|webp|bmp)(\?.*)?$/i.test(url || '');
        }

        window.closeFilePreviewModal = function() {
            const m = document.getElementById('filePreviewModal');
            if (m) {
                m.classList.remove('active');
                setTimeout(() => {
                    m.style.display = 'none';
                    const body = document.getElementById('previewModalBody');
                    if (body) body.innerHTML = '';
                    if (activePreviewBlobUrl) {
                        try { URL.revokeObjectURL(activePreviewBlobUrl); } catch(e){}
                        activePreviewBlobUrl = '';
                    }
                }, 280);
            }
        };

        window.openExternalFromPreview = function() {
            const target = activePreviewBlobUrl || activePreviewExternalUrl;
            if (target) window.open(target, '_blank');
        };

        window.downloadFromPreview = function() {
            if (activePreviewBookId) downloadOrOpenBook(activePreviewBookId, 'download');
        };

        window.openReportFromPreview = function() {
            const bId = activePreviewBookId;
            if (bId) openReportModal(bId);
        };

        window.downloadOrOpenBook = async function(bookDocId, mode = 'download') {
            const book = appData.books.find(b => b.docId === bookDocId); if (!book) return;
            if (book.price > 0 && currentLoggedInUser && currentLoggedInUser.role === 'student') {
                const unlocked = currentLoggedInUser.unlockedBooks || [];
                if (!unlocked.includes(bookDocId)) return showToast('هذا المحتوى محمي بقفل أكاديمي!', 'warning');
            }
            if (mode === 'download') {
                addPointsToStudent(5);
                try { await updateDoc(doc(db, "books", bookDocId), { downloads: increment(1) }); } catch(e) {}
            }

            // In-App Preview Mode
            if (mode === 'preview') {
                if (activePreviewBlobUrl) { try { URL.revokeObjectURL(activePreviewBlobUrl); } catch(e){} activePreviewBlobUrl = ''; }
                activePreviewBookId = bookDocId;
                activePreviewExternalUrl = book.externalUrl || '';

                const modal = document.getElementById('filePreviewModal');
                const titleEl = document.getElementById('previewModalTitle');
                const bodyEl = document.getElementById('previewModalBody');
                const repBtn = document.getElementById('previewReportBtn');
                if (titleEl) titleEl.innerText = book.title || 'معاينة الملف';
                if (repBtn) repBtn.style.display = (currentLoggedInUser && currentLoggedInUser.role === 'student') ? 'inline-flex' : 'none';

                bodyEl.innerHTML = '<div style="text-align:center;color:#fff;padding:30px;"><div style="font-size:48px;margin-bottom:12px;">⏳</div><div style="font-weight:900;font-size:16px;">جارٍ تجهيز الملف داخل العارض المدمج...</div></div>';
                modal.style.display = 'flex';
                setTimeout(() => modal.classList.add('active'), 10);

                if (book.storageType === 'link' && book.externalUrl) {
                    const embedUrl = toEmbeddableUrl(book.externalUrl);
                    if (isImageUrlOrMime(book.externalUrl, '')) {
                        bodyEl.innerHTML = `<img src="${escapeHtml(book.externalUrl)}" alt="${escapeHtml(book.title)}">`;
                    } else {
                        bodyEl.innerHTML = `<iframe src="${escapeHtml(embedUrl)}" allow="autoplay; fullscreen"></iframe>`;
                    }
                    return;
                }

                if (book.storageType === 'cloud_file') {
                    try {
                        const snap = await getDocs(query(collection(db, "book_chunks"), where("bookId", "==", bookDocId)));
                        if (snap.empty) {
                            bodyEl.innerHTML = '<div style="text-align:center;color:#fca5a5;padding:30px;font-weight:800;">⚠️ تعذر العثور على ملف النسخة السحابية. يمكنك الإبلاغ عن العطل من الأعلى.</div>';
                            return;
                        }
                        const chunks = snap.docs.map(d => d.data()).sort((a, b) => a.index - b.index);
                        const fullUrl = chunks.map(c => c.data).join('');
                        const blob = await (await fetch(fullUrl)).blob();
                        activePreviewBlobUrl = URL.createObjectURL(blob);
                        if (isImageUrlOrMime(book.fileName, book.mimeType || blob.type)) {
                            bodyEl.innerHTML = `<img src="${activePreviewBlobUrl}" alt="${escapeHtml(book.title)}">`;
                        } else {
                            bodyEl.innerHTML = `<iframe src="${activePreviewBlobUrl}"></iframe>`;
                        }
                    } catch (e) {
                        bodyEl.innerHTML = '<div style="text-align:center;color:#fca5a5;padding:30px;font-weight:800;">⚠️ فشل تحميل المعاينة، جرب زر التنزيل بالأعلى.</div>';
                    }
                }
                return;
            }

            // Direct Download Mode
            if (book.storageType === 'link' && book.externalUrl) { window.open(book.externalUrl, '_blank'); return; }
            if (book.storageType === 'cloud_file') {
                const btn = document.getElementById(`dl-btn-${bookDocId}`); const origText = btn ? btn.innerText : ''; if (btn) { btn.disabled = true; btn.innerText = 'يتم الاستخراج... 📡'; }
                try {
                    const snap = await getDocs(query(collection(db, "book_chunks"), where("bookId", "==", bookDocId)));
                    if (snap.empty) return showToast('النسخة الأصلية غير موجودة.', 'error');
                    const chunks = snap.docs.map(d => d.data()).sort((a, b) => a.index - b.index); const fullUrl = chunks.map(c => c.data).join('');
                    const blob = await (await fetch(fullUrl)).blob(); const blobUrl = URL.createObjectURL(blob);
                    const a = document.createElement('a'); a.href = blobUrl; a.download = book.fileName || (book.title + '.pdf'); document.body.appendChild(a); a.click(); document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
                } catch (e) { showToast('فشل فك التشفير عن الحزم.', 'error'); } finally { if (btn) { btn.disabled = false; btn.innerText = origText; } }
            }
        };

        // النقل الذكي بين التبويبات مع الـ Animations (Isolation Fix)
        window.openAiCameraDirectly = function() {
            openAiTeacherModal('board');
            setTimeout(() => { triggerAiCameraCapture(); }, 220);
        };

        window.switchStudentScreen = function(viewId) {
            document.querySelectorAll('.student-screen').forEach(el => {
                el.classList.remove('active');
                el.style.display = 'none';
            });
            const target = document.getElementById(viewId);
            if(target) {
                if (viewId === 'favorites-view') renderFavoritesList();
                else if (viewId === 'quizzes-view') renderQuizzesList();
                else if (viewId === 'flashcards-view') renderFlashcardsList();
                else if (viewId === 'focus-room-view') { renderFocusStats(); updateFocusDisplay(); }
                else if (viewId === 'study-planner-view') { if (typeof window.renderStudyPlanner === 'function') window.renderStudyPlanner(); }
                else if (viewId === 'quiz-battle-view') { if (typeof window.renderQuizBattleLobby === 'function') window.renderQuizBattleLobby(); }
                else if (viewId === 'student-assignments-view') { if (typeof window.renderStudentAssignments === 'function') window.renderStudentAssignments(); }
                else if (viewId === 'mistake-notebook-view') { if (typeof window.renderMistakeNotebook === 'function') window.renderMistakeNotebook(); }
                else if (viewId === 'student-courses-view') { if (typeof window.renderStudentCourseBundles === 'function') window.renderStudentCourseBundles(); }
                else if (viewId === 'mock-exam-view') { if (typeof window.renderMockExamLobby === 'function') window.renderMockExamLobby(); }
                target.style.display = 'block';
                setTimeout(() => target.classList.add('active'), 10);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            const navMap = {
                'student-home-view': 'home',
                'grades-view': 'library',
                'subjects-view': 'library',
                'categories-view': 'library',
                'books-view': 'library',
                'quizzes-view': 'library',
                'flashcards-view': 'library',
                'medicine-hub-view': 'library',
                'anatomy-lab-view': 'library',
                'engineering-hub-view': 'library',
                'pharmacy-hub-view': 'library',
                'focus-room-view': 'focus',
                'favorites-view': 'favorites'
            };
            const activeKey = navMap[viewId] || '';
            document.querySelectorAll('.stu-nav-item[data-stu-nav]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.stuNav === activeKey);
            });
            if (typeof window.renderStudentLiveHomeBanner === 'function' && currentLoggedInUser && currentLoggedInUser.role === 'student') {
                window.renderStudentLiveHomeBanner();
            }
        };

        window.showStudentHome = function() { switchStudentScreen('student-home-view'); };
        window.showGradesView = function() { switchStudentScreen('grades-view'); };
        
        function renderSubjectsList() {
            const listEl = document.getElementById('dynamic-subjects-list');
            let allSubsSet = new Set();
            
            appData.subjects.forEach(s => {
                if (s.grade === currentActiveGradeCode || (s.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'))) {
                    if (s.name) allSubsSet.add(s.name.trim());
                }
            });
            
            // Auto-extract from books seamlessly
            appData.books.forEach(b => {
                if (b.grade === currentActiveGradeCode || (b.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'))) {
                    if (b.subject) allSubsSet.add(b.subject.trim());
                    else allSubsSet.add("مواد عامة ومراجع");
                }
            });
            
            appData.quizzes.forEach(q => {
                if (q.grade === currentActiveGradeCode || (q.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'))) {
                    if (q.subject) allSubsSet.add(q.subject.trim());
                    else allSubsSet.add("تحديات واختبارات عامة");
                }
            });

            appData.flashcards.forEach(fc => {
                if (fc.grade === currentActiveGradeCode || (fc.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'))) {
                    if (fc.subject) allSubsSet.add(fc.subject.trim());
                }
            });
            
            const allSubs = Array.from(allSubsSet).filter(Boolean).sort();
            
            const matchGrade = (g) => (g === currentActiveGradeCode) || (g === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'));
            const medDeptCardHtml = currentActiveGradeCode === 'u1' ? `
                <div class="grade-folder delay-1" onclick="openMedicineHub('subjects-view')" style="border-color:rgba(6,182,212,0.48); background: linear-gradient(135deg, rgba(37,99,235,0.09), rgba(6,182,212,0.11));">
                    <div class="modern-icon" style="background: linear-gradient(135deg, #ef4444, #06b6d4);">🩺</div>
                    <div class="grade-info">
                        <div style="color:var(--primary);">قسم الطب البشري</div>
                        <p class="stu-sub-count">المشرحة التفاعلية • مصطلحات • حالات سريرية</p>
                    </div>
                </div>
                <div class="grade-folder delay-2" onclick="openEngineeringHub('subjects-view')" style="border-color:rgba(99,102,241,0.48); background: linear-gradient(135deg, rgba(37,99,235,0.09), rgba(99,102,241,0.12));">
                    <div class="modern-icon" style="background: linear-gradient(135deg, #2563eb, #6366f1);">💻</div>
                    <div class="grade-info">
                        <div style="color:var(--primary);">الهندسة وتقنية المعلومات</div>
                        <p class="stu-sub-count">مختبر الكود • مصفوفات ومعادلات • تحديات</p>
                    </div>
                </div>
                <div class="grade-folder delay-3" onclick="openPharmacyHub('subjects-view')" style="border-color:rgba(16,185,129,0.48); background: linear-gradient(135deg, rgba(16,185,129,0.09), rgba(6,182,212,0.11));">
                    <div class="modern-icon" style="background: linear-gradient(135deg, #059669, #06b6d4);">💊</div>
                    <div class="grade-info">
                        <div style="color:var(--success);">قسم الصيدلة والدواء</div>
                        <p class="stu-sub-count">فاحص التفاعلات • حاسبة الجرعات • تصنيفات</p>
                    </div>
                </div>` : '';
            const dynamicSubsHtml = allSubs.map((subName, i) => {
                const fCount = appData.books.filter(b => matchGrade(b.grade) && ((b.subject || 'مواد عامة ومراجع').trim() === subName)).length;
                const qCount = appData.quizzes.filter(q => matchGrade(q.grade) && ((q.subject || 'تحديات واختبارات عامة').trim() === subName)).length;
                const cCount = appData.flashcards.filter(fc => matchGrade(fc.grade) && ((fc.subject || '').trim() === subName)).length;
                const metaParts = [];
                if (fCount) metaParts.push(`${fCount} ملف`);
                if (qCount) metaParts.push(`${qCount} اختبار`);
                if (cCount) metaParts.push(`${cCount} بطاقة`);
                const metaText = metaParts.length ? metaParts.join(' • ') : 'استعرض الأقسام';
                return `
                <div class="grade-folder delay-${(i%3)+1}" onclick="openSubjectCategories('${escapeHtml(subName)}')">
                    <div class="modern-icon bg-subject">📘</div>
                    <div class="grade-info">
                        <div>${escapeHtml(subName)}</div>
                        <p class="stu-sub-count">${metaText}</p>
                    </div>
                </div>`;
            }).join('');
            listEl.innerHTML = (medDeptCardHtml + dynamicSubsHtml) || '<p style="grid-column: 1/-1; text-align:center; padding:36px 20px; color:var(--text-muted); background:var(--card-bg); border-radius:18px; border:1px solid var(--border-color); font-weight:800; font-size:15px;">المناهج لم تُدرج بعد في هذا الصف، الرجاء مراجعة الإدارة.</p>';
        }

        window.openGradeSubjects = function(gradeCode, gradeTitle) {
            currentActiveGradeCode = gradeCode; currentActiveGradeName = gradeTitle;
            document.getElementById('current-grade-title').innerText = `📂 مساقات المرحلة: ( ${gradeTitle} )`;
            renderSubjectsList();
            switchStudentScreen('subjects-view');
        };

        window.goBackToSubjects = function() { switchStudentScreen('subjects-view'); };

        window.openSubjectCategories = function(subjectName) {
            currentActiveSubjectName = subjectName;
            document.getElementById('current-subject-title').innerText = `📂 ${currentActiveGradeName} > مادة ${subjectName}`;
            switchStudentScreen('categories-view');
        };

        window.goBackToCategories = function() { switchStudentScreen('categories-view'); };
        
        window.openCategoryFiles = function(categoryCode, categoryTitle) {
            currentActiveCategoryCode = categoryCode;
            document.getElementById('current-category-title').innerText = `📂 ${currentActiveSubjectName} > قسم ${categoryTitle}`;
            document.getElementById('bookSearchInput').value = ''; filterBooks();
            switchStudentScreen('books-view');
        };
        
        window.openQuizzesView = function() {
            renderQuizzesList();
            switchStudentScreen('quizzes-view');
        };
        
        window.showFavoritesView = function() {
            renderFavoritesList();
            switchStudentScreen('favorites-view');
        };
        
        window.openMyGradeBooksDirectly = function() {
            if (!currentLoggedInUser || !currentLoggedInUser.grade) { showGradesView(); return; }
            let code = reverseGradeNames[currentLoggedInUser.grade];
            if (currentLoggedInUser.grade === 'الثالث الثانوي') { code = 's3_sci'; }
            if (code) { openGradeSubjects(code, currentLoggedInUser.grade === 'الثالث الثانوي' ? 'الثالث الثانوي - علمي' : currentLoggedInUser.grade); } else { showGradesView(); }
        };

        function renderBooksList(gradeCode, subjectName, categoryCode, searchQuery) {
            const favs = currentLoggedInUser ? (currentLoggedInUser.favorites || {}) : {};
            const unlocked = currentLoggedInUser && currentLoggedInUser.unlockedBooks ? currentLoggedInUser.unlockedBooks : [];
            const isStudent = currentLoggedInUser && currentLoggedInUser.role === 'student';

            const filteredBooks = appData.books.filter(b => {
                const itemCat = b.category || 'books'; 
                const mG = (b.grade === gradeCode) || (b.grade === 's3' && (gradeCode === 's3_sci' || gradeCode === 's3_lit')); 
                const mC = itemCat === categoryCode;
                
                const bSub = (b.subject || "مواد عامة ومراجع").trim();
                const mSub = bSub === subjectName.trim(); 
                
                const mS = !searchQuery || b.title.includes(searchQuery); 
                return mG && mC && mSub && mS;
            });

            document.getElementById('student-books-list').innerHTML = filteredBooks.map((b, i) => {
                const sizeBadge = b.fileSize ? `<span style="font-size:12px; color:var(--text-muted); background:rgba(0,0,0,0.05); padding:6px 10px; border-radius:8px; font-family:monospace; font-weight:800; border:1px solid rgba(0,0,0,0.05);">${(b.fileSize / (1024*1024)).toFixed(2)} MB</span>` : '';
                const priceBadge = b.price > 0 ? `<span class="badge" style="background:linear-gradient(135deg, #f59e0b, #d97706); box-shadow:0 4px 10px rgba(245,158,11,0.4); font-size:13px; padding:6px 14px;">محمي ( ${b.price} 💎 )</span>` : `<span class="badge" style="background:linear-gradient(135deg, var(--success), #047857); font-size:13px; padding:6px 14px; box-shadow:0 4px 10px rgba(16,185,129,0.4);">مجاني ومصرح بالكامل</span>`;
                const isFav = favs[b.docId] !== undefined ? 'active' : '';
                
                const isLocked = isStudent && b.price > 0 && !unlocked.includes(b.docId);
                let actionBtns = '';

                if (isLocked) {
                    actionBtns = `<button class="btn btn-secondary" style="width:100%; background:linear-gradient(135deg, #f59e0b, #b45309); color:white; font-size:15px; padding:18px; box-shadow: 0 10px 20px rgba(245,158,11,0.3);" onclick="unlockBook('${b.docId}', ${b.price})">🔒 كسر القفل الأكاديمي وصرف ${b.price} ماسة لفتحه</button>`;
                } else {
                    actionBtns = `
                        <button id="dl-btn-${b.docId}" class="btn btn-secondary" style="flex:1; padding:15px;" onclick="downloadOrOpenBook('${b.docId}', 'download')">تنزيل الجهاز 📥</button>
                        <button class="btn btn-outline" style="flex:1; padding:15px;" onclick="downloadOrOpenBook('${b.docId}', 'preview')">استعراض حي 📖</button>`;
                }

                return `
                <div class="item-card delay-${(i%3)+1}">
                    <button class="fav-btn ${isFav}" onclick="toggleFavorite('${b.docId}')" title="أضفه لخزانتك المفضلة">★</button>
                    <div style="padding-right: 35px; padding-top: 5px;">
                        <h4 style="font-size: 22px; font-weight:900; color:var(--primary); line-height:1.4; margin-bottom:15px;">${b.title}</h4>
                        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom: 25px; align-items:center;">
                            ${priceBadge} ${sizeBadge}
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px dashed var(--border-color); padding-top:15px; margin-bottom:5px;">
                            <span class="item-date" style="font-size:12px; font-weight:800; color:var(--text-muted); background:var(--bg-color); padding:4px 8px; border-radius:6px;">أدرج بتاريخ: ${b.date || ''}</span>
                            <span class="download-counter" style="box-shadow:none;">حمّله ${b.downloads || 0} من النخبة 📥</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:12px; margin-top: 20px; width:100%;">
                        ${actionBtns}
                    </div>
                    ${isStudent ? `<button class="report-link-btn" onclick="openReportModal('${b.docId}')">🚨 إبلاغ عن رابط تالف أو عطل</button>` : ''}
                </div>`}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">لم يقم الأساتذة بتجهيز ملفات لهذا القسم حالياً.</p>';
        }

        window.filterBooks = function() {
            const queryText = document.getElementById('bookSearchInput').value.trim();
            if(currentActiveGradeCode && currentActiveSubjectName && currentActiveCategoryCode) { 
                renderBooksList(currentActiveGradeCode, currentActiveSubjectName, currentActiveCategoryCode, queryText); 
            }
        };

        function renderFavoritesList() {
            if(!currentLoggedInUser) return;
            const favs = currentLoggedInUser.favorites || {};
            const favKeys = Object.keys(favs);
            const myFavBooks = appData.books.filter(b => favKeys.includes(b.docId));
            
            document.getElementById('favorites-list').innerHTML = myFavBooks.map((b, i) => {
                const note = favs[b.docId] || '';
                return `
                <div class="item-card delay-${(i%3)+1}" style="border-right: 8px solid var(--secondary); background:var(--card-bg);">
                    <button class="fav-btn active" onclick="toggleFavorite('${b.docId}')" title="حذف من الخزانة">★</button>
                    <div style="padding-right: 35px; padding-top: 5px;">
                        <h4 style="font-size: 22px; font-weight:900; color:var(--primary); line-height:1.4;">${b.title}</h4>
                        <p style="font-size: 15px; font-weight:700; margin: 10px 0 15px; color:var(--text-muted);">المساق: <b style="color:var(--text-dark); background:var(--bg-color); padding:4px 8px; border-radius:6px;">${b.subject || 'غير محدد'}</b></p>
                    </div>
                    <div style="background:var(--bg-color); padding:15px; border-radius:16px; margin-top: 10px; border:2px solid rgba(251,191,36,0.2);">
                        <label style="font-size:14px; font-weight:900; color:#b45309; margin-bottom:10px; display:block;">📝 شيفراتي وملاحظاتي الدقيقة قبل الامتحان:</label>
                        <textarea id="note-${b.docId}" class="form-control" rows="3" placeholder="سجل هنا خلاصة ذهنك، لا أحد سيراها غيرك..." style="font-size:15px; margin-bottom:15px; resize:vertical; background:var(--white); border-color:rgba(251,191,36,0.4);">${escapeHtml(note)}</textarea>
                        <button class="btn btn-sm" style="background:linear-gradient(135deg, #fbbf24, #f59e0b); color:#1e1b4b; width:100%; padding:15px; font-weight:900; font-size:15px; border-radius:12px;" onclick="saveNote('${b.docId}', document.getElementById('note-${b.docId}').value)">تشفير الملاحظة وحفظها محلياً 💾</button>
                    </div>
                    <div style="display:flex; gap:12px; margin-top: 20px;">
                        <button class="btn btn-outline" style="flex:1; border-color:var(--secondary); color:#b45309; padding:15px; font-size:16px; border-radius:14px;" onclick="downloadOrOpenBook('${b.docId}', 'preview')">استعراض النص الأصلي للملف 📖</button>
                    </div>
                </div>`}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">خزانتك الذهبية فارغة. ابحث عن الكتب المهمة وزيّنها بالنجمة لتجدها هنا جاهزة لمراجعتك.</p>';
        }

        function renderHonorBoard() {
            if(!currentLoggedInUser || currentLoggedInUser.role !== 'student') return;
            const myGrade = currentLoggedInUser.grade;
            let classmates = appData.users.filter(u => u.role === 'student' && u.grade === myGrade);
            classmates.sort((a,b) => (b.points || 0) - (a.points || 0));
            const top3 = classmates.slice(0, 3);
            const rest = classmates.slice(3, 10);

            const myIdx = classmates.findIndex(u => u.id === currentLoggedInUser.id);
            const myRank = myIdx >= 0 ? myIdx + 1 : 0;
            const kRank = document.getElementById('stu-kpi-rank');
            if (kRank) kRank.innerText = myRank ? `#${myRank}` : '#—';

            // Update slim preview card on Home screen
            const honorPreview = document.getElementById('stu-honor-preview');
            if (honorPreview) {
                if (top3.length > 0) {
                    const champ = (top3[0].name || 'طالب').split(' ')[0];
                    honorPreview.innerText = `👑 المتصدر: ${champ} (${formatCompactPoints(top3[0].points || 0)} 💎) • ترتيبك #${myRank || '—'}`;
                } else {
                    honorPreview.innerText = 'لا يوجد متنافسون في صفك حتى الآن';
                }
            }

            // Build Visual 3-Step Olympic Podium (order: #2 right, #1 center, #3 left)
            const podiumEl = document.getElementById('honor-podium-stage');
            if (podiumEl) {
                if (top3.length === 0) {
                    podiumEl.style.display = 'none';
                    podiumEl.innerHTML = '';
                } else {
                    podiumEl.style.display = 'grid';
                    const order = [
                        { rank: 2, u: top3[1], medal: '🥈' },
                        { rank: 1, u: top3[0], medal: '👑' },
                        { rank: 3, u: top3[2], medal: '🥉' }
                    ];
                    podiumEl.innerHTML = order.map(slot => {
                        if (!slot.u) return `<div class="stu-podium-slot rank-${slot.rank}" style="opacity:0.3;"><div class="stu-podium-av">—</div><div class="stu-podium-name">شاغر</div><div class="stu-podium-pts">0 💎</div><div class="stu-podium-stand">${slot.rank}</div></div>`;
                        const u = slot.u;
                        const frameCls = getValidFrameClass(u.activeFrame);
                        const first = (u.name || 'طالب').trim().split(' ')[0];
                        const isMe = u.id === currentLoggedInUser.id;
                        return `
                        <div class="stu-podium-slot rank-${slot.rank}">
                            <div class="stu-podium-av ${frameCls}">
                                ${slot.rank === 1 ? '<span class="stu-podium-crown">👑</span>' : ''}
                                ${escapeHtml(first.charAt(0) || 'ط')}
                            </div>
                            <div class="stu-podium-name">${escapeHtml(first)}${isMe ? ' (أنت)' : ''}</div>
                            <div class="stu-podium-pts" title="${u.points || 0} 💎">${formatCompactPoints(u.points || 0)} 💎</div>
                            <div class="stu-podium-stand">${slot.rank === 1 ? '1' : slot.rank}</div>
                        </div>`;
                    }).join('');
                }
            }

            // Build Rest of Top 10 List cleanly
            const listEl = document.getElementById('honor-board-list');
            if (listEl) {
                if (classmates.length === 0) {
                    listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-weight:700; padding:24px;">ساحة الشرف تنتظر بزوغ الأبطال ✨</p>';
                } else {
                    listEl.innerHTML = rest.map((u, idx) => {
                        const rankNum = idx + 4;
                        const isMe = u.id === currentLoggedInUser.id;
                        const shortName = `${(u.name || 'طالب').split(' ')[0]} ${(u.name || '').split(' ')[1] || ''}`.trim();
                        const titleHtml = u.activeTitle ? `<span class="title-pill-sm" style="margin-right:6px;">${escapeHtml(u.activeTitle)}</span>` : '';
                        return `
                        <div class="stu-rank-row ${isMe ? 'is-me' : ''}">
                            <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                                <span style="width:26px; height:26px; border-radius:8px; background:var(--bg-color); display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:900; color:var(--text-muted); flex-shrink:0;">#${rankNum}</span>
                                <div style="min-width:0;">
                                    <div style="font-size:14px; font-weight:800; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(shortName)}${isMe ? ' (أنت)' : ''}${titleHtml}</div>
                                </div>
                            </div>
                            <span style="font-size:12.5px; font-weight:900; color:var(--secondary-dark); flex-shrink:0;" title="${u.points || 0}">${formatCompactPoints(u.points || 0)} 💎</span>
                        </div>`;
                    }).join('');
                }
            }

            const myRankBar = document.getElementById('stu-my-rank-bar');
            if (myRankBar) {
                if (myRank > 3) {
                    const thirdPts = Number(top3[2]?.points) || 0;
                    const myPts = Number(currentLoggedInUser.points) || 0;
                    const diff = Math.max(1, thirdPts - myPts + 1);
                    myRankBar.style.display = 'flex';
                    myRankBar.innerHTML = `<span>🎯 ترتيبك: <b>#${myRank}</b> من ${classmates.length}</span><span>تحتاج <b>${formatCompactPoints(diff)} 💎</b> للمنصة</span>`;
                } else if (myRank >= 1) {
                    myRankBar.style.display = 'flex';
                    myRankBar.innerHTML = `<span>🌟 أنت ضمن <b>أفضل 3 في صفك</b> (#${myRank})</span><span>واصل الصدارة 🚀</span>`;
                } else {
                    myRankBar.style.display = 'none';
                }
            }
        }

        // ===== V21.0: Confetti + Audio Chime =====
        window.launchConfetti = function() {
            const canvas = document.createElement('canvas');
            canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999999;';
            document.body.appendChild(canvas);
            const ctx = canvas.getContext('2d');
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            const colors = ['#2563eb', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4'];
            const pieces = Array.from({ length: 130 }, () => ({
                x: Math.random() * canvas.width,
                y: Math.random() * -canvas.height,
                w: 8 + Math.random() * 8,
                h: 6 + Math.random() * 6,
                vx: (Math.random() - 0.5) * 4,
                vy: 3 + Math.random() * 5,
                rot: Math.random() * 360,
                vrot: (Math.random() - 0.5) * 10,
                color: colors[Math.floor(Math.random() * colors.length)]
            }));
            const start = Date.now();
            function draw() {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                pieces.forEach(p => {
                    p.x += p.vx; p.y += p.vy; p.rot += p.vrot;
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot * Math.PI / 180);
                    ctx.fillStyle = p.color;
                    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                    ctx.restore();
                });
                if (Date.now() - start < 3600) requestAnimationFrame(draw);
                else canvas.remove();
            }
            requestAnimationFrame(draw);
        };

        function playGentleChime() {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const now = ctx.currentTime;
                [523.25, 659.25, 783.99].forEach((freq, idx) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.value = freq;
                    gain.gain.setValueAtTime(0.001, now + idx * 0.14);
                    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.03);
                    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
                    osc.connect(gain); gain.connect(ctx.destination);
                    osc.start(now + idx * 0.14);
                    osc.stop(now + idx * 0.14 + 0.48);
                });
                setTimeout(() => { try { ctx.close(); } catch(e){} }, 1200);
            } catch (e) {}
        }

        // ===== V21.0: Upgraded Quiz Engine (Legacy + Unlimited Questions + 4 Options + Timer + Instant Review) =====
        let quizTimerInterval = null;
        let quizEndTime = 0;
        let quizIsReviewed = false;
        const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د'];

        function clearQuizTimer() {
            if (quizTimerInterval) {
                clearInterval(quizTimerInterval);
                quizTimerInterval = null;
            }
        }

        function normalizeQuizQuestions(qz) {
            if (Array.isArray(qz.questions) && qz.questions.length > 0) {
                return qz.questions.map(q => ({
                    text: q.text || '',
                    options: Array.isArray(q.options) ? q.options : [],
                    correctIndex: Number(q.correctIndex) || 0
                }));
            }
            const list = [];
            if (qz.q1) list.push({ text: qz.q1.text || '', options: [qz.q1.opt1 || '', qz.q1.opt2 || ''], correctIndex: String(qz.q1.correct) === '2' ? 1 : 0 });
            if (qz.q2) list.push({ text: qz.q2.text || '', options: [qz.q2.opt1 || '', qz.q2.opt2 || ''], correctIndex: String(qz.q2.correct) === '2' ? 1 : 0 });
            return list;
        }

        window.renderQuizzesList = function() {
            const filteredQuizzes = appData.quizzes.filter(q => {
                const mG = (q.grade === currentActiveGradeCode) || (q.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'));
                const qSub = (q.subject || "تحديات واختبارات عامة").trim();
                const mSub = qSub === currentActiveSubjectName.trim();
                return mG && mSub;
            });
            
            document.getElementById('quizzes-list').innerHTML = filteredQuizzes.map((q, i) => {
                const qs = normalizeQuizQuestions(q);
                const ppq = Number(q.pointsPerQuestion) || 10;
                const maxPoints = qs.length * ppq;
                const timeBadge = (Number(q.timeLimit) > 0) ? `⏱️ ${q.timeLimit} دقيقة` : '⏱️ وقت مفتوح';
                const isCompleted = currentLoggedInUser && currentLoggedInUser.completedQuizzes && currentLoggedInUser.completedQuizzes.includes(q.docId);
                const btnHtml = isCompleted 
                    ? `<button class="btn btn-secondary" style="width:100%; opacity:0.65; cursor:not-allowed; background:var(--border-color); color:var(--text-muted); box-shadow:none; padding:16px; font-size:15px; border-radius:14px;" disabled>لقد تجاوزت هذا التحدي مسبقاً 🔒</button>` 
                    : `<button class="btn" style="background:linear-gradient(135deg, var(--pink), #be185d); color:white; width:100%; padding:16px; font-size:16px; font-weight:900; border-radius:14px; box-shadow: 0 8px 20px rgba(236,72,153,0.4);" onclick="startQuiz('${q.docId}')">اقتحم ساحة المنافسة الآن ⚔️</button>`;

                return `
                <div class="item-card delay-${(i%3)+1}" style="border-right: 8px solid var(--pink); background: linear-gradient(180deg, var(--card-bg) 0%, var(--pink-light) 220%);">
                    <div style="padding-right:6px;">
                        <div style="font-size:34px; margin-bottom:12px; filter:drop-shadow(0 4px 6px rgba(236,72,153,0.3));">🎯</div>
                        <h4 style="font-size: 21px; font-weight:900; color:var(--pink); margin-bottom:14px; line-height:1.4;">${escapeHtml(q.title)}</h4>
                        <div class="quiz-meta-badges">
                            <span class="quiz-meta-pill">📝 ${qs.length} أسئلة</span>
                            <span class="quiz-meta-pill">${timeBadge}</span>
                            <span class="quiz-meta-pill">💎 حتى ${maxPoints} ماسة</span>
                        </div>
                        <span class="item-date" style="display:inline-block; margin-bottom:20px; font-size:12px; font-weight:800; color:var(--text-muted);">تاريخ النشر: ${escapeHtml(q.date || '')}</span>
                    </div>
                    ${btnHtml}
                </div>
            `;}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">المعلمون ينسجون التحديات القادمة حالياً.. انتظرها قريباً.</p>';
        }

        window.startQuiz = function(quizId) {
            const qz = appData.quizzes.find(q => q.docId === quizId); if(!qz) return;
            
            if(currentLoggedInUser && currentLoggedInUser.completedQuizzes && currentLoggedInUser.completedQuizzes.includes(quizId)) {
                return showToast('نظام العدالة بالمنصة يمنع تكرار خوض التحديات لمنع التلاعب في النقاط.', 'warning');
            }

            const questions = normalizeQuizQuestions(qz);
            if (questions.length === 0) return showToast('هذا الاختبار لا يحتوي على أسئلة صالحة.', 'error');

            clearQuizTimer();
            quizIsReviewed = false;

            document.getElementById('currentQuizId').value = quizId;
            document.getElementById('quizModalTitle').innerText = `⚡ ${qz.title} ⚡`;

            const resultBanner = document.getElementById('quizResultBanner');
            if (resultBanner) { resultBanner.style.display = 'none'; resultBanner.innerHTML = ''; }
            document.getElementById('quizActiveActions').style.display = 'flex';
            document.getElementById('quizReviewActions').style.display = 'none';
            const submitBtn = document.getElementById('submitQuizBtn');
            if (submitBtn) { submitBtn.disabled = false; submitBtn.innerText = 'اعتماد وتسليم الورقة النهائية 🏆'; }

            const html = questions.map((q, qIdx) => {
                const optsHtml = q.options.map((optText, oIdx) => `
                    <label class="quiz-opt-label" id="qopt-${qIdx}-${oIdx}">
                        <input type="radio" name="qz_q_${qIdx}" value="${oIdx}">
                        <span class="quiz-opt-letter">${ARABIC_LETTERS[oIdx] || (oIdx + 1)}</span>
                        <span style="flex:1; line-height:1.5;">${escapeHtml(optText)}</span>
                        <span class="opt-status-tag" style="font-size:13px; font-weight:900;"></span>
                    </label>
                `).join('');

                return `
                <div style="margin-bottom:18px; background:var(--card-bg); padding:20px; border-radius:18px; border:2px solid var(--border-color); box-shadow:0 6px 18px rgba(0,0,0,0.04);">
                    <h4 style="color:var(--text-dark); font-size:17px; font-weight:900; margin-bottom:16px; line-height:1.6;">
                        <span style="color:var(--pink); background:var(--pink-light); padding:3px 10px; border-radius:8px; margin-left:8px;">سـ ${qIdx + 1}</span>
                        ${escapeHtml(q.text)}
                    </h4>
                    ${optsHtml}
                </div>`;
            }).join('');

            document.getElementById('quizQuestionsContainer').innerHTML = html;

            const timerBar = document.getElementById('quizTimerBar');
            const timerDisp = document.getElementById('quizTimerDisplay');
            const timeLimitMin = Number(qz.timeLimit) || 0;
            timerBar.classList.remove('visible', 'warning', 'danger');

            if (timeLimitMin > 0) {
                quizEndTime = Date.now() + timeLimitMin * 60 * 1000;
                timerBar.classList.add('visible');
                const tick = () => {
                    const remSec = Math.max(0, Math.ceil((quizEndTime - Date.now()) / 1000));
                    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
                    const ss = String(remSec % 60).padStart(2, '0');
                    timerDisp.innerText = `${mm}:${ss}`;
                    timerBar.classList.remove('warning', 'danger');
                    if (remSec <= 20) timerBar.classList.add('danger');
                    else if (remSec <= 60) timerBar.classList.add('warning');
                    if (remSec <= 0) {
                        clearQuizTimer();
                        showToast('⏰ انتهى وقت الاختبار! تم تسليم إجاباتك تلقائياً.', 'warning');
                        submitQuiz(true);
                    }
                };
                tick();
                quizTimerInterval = setInterval(tick, 500);
            }

            document.getElementById('takeQuizModal').style.display = 'flex';
            setTimeout(()=>document.getElementById('takeQuizModal').classList.add('active'),10);
        };

        window.closeTakeQuizModal = function() {
            clearQuizTimer();
            document.getElementById('takeQuizModal').classList.remove('active');
            setTimeout(()=>document.getElementById('takeQuizModal').style.display = 'none',300);
        };
        
        window.submitQuiz = async function(isAutoSubmit = false) {
            if (quizIsReviewed) return;
            const quizId = document.getElementById('currentQuizId').value;
            const qz = appData.quizzes.find(q => q.docId === quizId); if(!qz) return;
            
            if(currentLoggedInUser && currentLoggedInUser.completedQuizzes && currentLoggedInUser.completedQuizzes.includes(quizId)) {
                showToast('لقد اختبرت هذا الاختبار مسبقاً ولا يمكن تكراره.', 'warning');
                closeTakeQuizModal();
                return;
            }

            const questions = normalizeQuizQuestions(qz);
            const selectedAnswers = questions.map((_, idx) => {
                const checked = document.querySelector(`input[name="qz_q_${idx}"]:checked`);
                return checked ? parseInt(checked.value, 10) : -1;
            });

            const unansweredCount = selectedAnswers.filter(v => v === -1).length;
            if (!isAutoSubmit && unansweredCount > 0) {
                return showToast(`تبقى لديك (${unansweredCount}) أسئلة بدون إجابة! أكملها أولاً.`, 'warning');
            }

            clearQuizTimer();
            quizIsReviewed = true;

            const ppq = Number(qz.pointsPerQuestion) || 10;
            let correctCount = 0;

            questions.forEach((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                const correct = q.correctIndex;
                if (chosen === correct) correctCount++;

                document.querySelectorAll(`input[name="qz_q_${qIdx}"]`).forEach(inp => inp.disabled = true);

                const correctLabel = document.getElementById(`qopt-${qIdx}-${correct}`);
                if (correctLabel) {
                    correctLabel.classList.add('quiz-review-correct');
                    const tag = correctLabel.querySelector('.opt-status-tag');
                    if (tag) tag.innerText = chosen === correct ? '✅ إجابتك صحيحة' : '✅ الإجابة الصحيحة';
                }

                if (chosen !== correct) {
                    if (typeof window.recordStudentMistake === 'function') {
                        window.recordStudentMistake({
                            q: q.q,
                            subject: qz.subject || currentActiveSubjectName || 'اختبار تفاعلي',
                            options: q.options || [],
                            correctIndex: correct,
                            userAnswer: (chosen >= 0 && q.options && q.options[chosen]) ? q.options[chosen] : 'لم تتم الإجابة',
                            correctAnswer: (q.options && q.options[correct]) ? q.options[correct] : '',
                            source: 'quiz',
                            sourceTitle: qz.title || ''
                        });
                    }
                }

                if (chosen !== -1 && chosen !== correct) {
                    const wrongLabel = document.getElementById(`qopt-${qIdx}-${chosen}`);
                    if (wrongLabel) {
                        wrongLabel.classList.add('quiz-review-wrong');
                        const tag = wrongLabel.querySelector('.opt-status-tag');
                        if (tag) tag.innerText = '❌ إجابتك';
                    }
                }
            });

            const score = correctCount * ppq;
            const percent = Math.round((correctCount / questions.length) * 100);
            const isFullScore = correctCount === questions.length;

            const banner = document.getElementById('quizResultBanner');
            if (banner) {
                let headline = isFullScore ? '🏆 علامة كاملة! أداء أسطوري!' : (percent >= 50 ? '💪 أداء ممتاز! واصل التقدم' : '🛡️ محاولة جيدة! راجع أخطاءك بالأسفل');
                let borderCol = isFullScore ? 'var(--success)' : (percent >= 50 ? 'var(--secondary)' : 'var(--danger)');
                banner.style.borderColor = borderCol;
                if (typeof window.recordLatestQuizCertificateData === 'function') window.recordLatestQuizCertificateData({
                    quizId: quizId,
                    title: qz.title || 'اختبار تفاعلي',
                    subject: qz.subject || currentActiveSubjectName || 'مقرر دراسي',
                    correct: correctCount,
                    total: questions.length,
                    percent: percent,
                    earnedGems: score,
                    date: new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })
                });
                const wrongCount = questions.length - correctCount;
                const certBtnHtml = percent >= 50
                    ? `<button type="button" class="cert-quiz-cta-btn" onclick="openCertificateModal('quiz', '${quizId}')">🏅 إصدار شهادة تفوق لهذا الاختبار ومشاركتها</button>`
                    : '';
                const mistakeBtnHtml = wrongCount > 0
                    ? `<button type="button" class="mn-quiz-link-btn" onclick="closeTakeQuizModal(); openMistakeNotebook();">📓 تم حفظ (${wrongCount}) أخطاء في دفتر أخطائك — راجعها الآن</button>`
                    : '';
                banner.innerHTML = `
                    <div style="font-size:20px; font-weight:900; color:${borderCol}; margin-bottom:8px;">${headline}</div>
                    <div style="font-size:16px; font-weight:800; color:var(--text-dark); margin-bottom:10px;">النتيجة: <b>${correctCount} / ${questions.length}</b> (${percent}%)</div>
                    <span class="points-badge" style="font-size:15px;">رصيدك المكتسب: +${score} ماسة 💎</span>
                    ${certBtnHtml}
                    ${mistakeBtnHtml}
                `;
                banner.style.display = 'block';
                banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }

            document.getElementById('quizActiveActions').style.display = 'none';
            document.getElementById('quizReviewActions').style.display = 'block';

            if (isFullScore) {
                launchConfetti();
                playGentleChime();
                showToast(`نجاح مبهر! علامة كاملة وكسبت ${score} ماسة 💎🔥`, 'success');
            } else if (percent >= 50) {
                showToast(`أحسنت! أجبت ${correctCount} من ${questions.length} وكسبت ${score} ماسة 💎`, 'success');
            } else {
                showToast(`أجبت ${correctCount} من ${questions.length} — راجع التصحيح بالأسفل لتثبيت المعلومة!`, 'warning');
            }

            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                try {
                    const updatedQuizzes = Array.from(new Set([...(currentLoggedInUser.completedQuizzes || []), quizId]));
                    const prevRecent = Array.isArray(currentLoggedInUser.recentQuizScores) ? currentLoggedInUser.recentQuizScores : [];
                    const newEntry = {
                        quizId: quizId,
                        title: qz.title || 'اختبار تفاعلي',
                        subject: qz.subject || currentActiveSubjectName || 'مقرر دراسي',
                        correct: correctCount,
                        total: questions.length,
                        percent: percent,
                        score: score,
                        date: new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }),
                        at: Date.now()
                    };
                    const updatedRecent = [newEntry, ...prevRecent.filter(r => r && r.quizId !== quizId)].slice(0, 12);
                    await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                        points: increment(score),
                        completedQuizzes: updatedQuizzes,
                        recentQuizScores: updatedRecent
                    });
                } catch(e){}
            }
        };

        // ===== V21.0: Smart Focus Room (Pomodoro + Offline Rain Sound) =====
        const FOCUS_CIRCUMFERENCE = 2 * Math.PI * 105;
        let focusDurationMin = 25;
        let focusReward = 10;
        let focusRemainingSec = 25 * 60;
        let focusInterval = null;
        let focusEndTime = null;
        let focusIsRunning = false;
        let rainCtx = null, rainGain = null, rainNode = null, rainPlaying = false;

        function getFocusStorageKey() {
            const uid = currentLoggedInUser ? (currentLoggedInUser.id || 'guest') : 'guest';
            return 'nibras_focus_' + uid + '_' + new Date().toLocaleDateString('en-CA');
        }

        function renderFocusStats() {
            const stats = JSON.parse(localStorage.getItem(getFocusStorageKey()) || '{"sessions":0,"minutes":0}');
            const sEl = document.getElementById('focusSessionsToday');
            const mEl = document.getElementById('focusMinutesToday');
            if (sEl) sEl.innerText = stats.sessions || 0;
            if (mEl) mEl.innerText = `${stats.minutes || 0} دقيقة`;
        }

        function updateFocusDisplay() {
            const m = String(Math.floor(focusRemainingSec / 60)).padStart(2, '0');
            const s = String(focusRemainingSec % 60).padStart(2, '0');
            const disp = document.getElementById('focusTimerDisplay');
            if (disp) disp.innerText = `${m}:${s}`;
            const ring = document.getElementById('focusRingProgress');
            if (ring) {
                const total = focusDurationMin * 60;
                const ratio = total > 0 ? (1 - (focusRemainingSec / total)) : 0;
                ring.style.strokeDashoffset = (FOCUS_CIRCUMFERENCE * ratio).toFixed(2);
            }
        }

        window.openFocusRoom = function() {
            renderFocusStats();
            updateFocusDisplay();
            switchStudentScreen('focus-room-view');
        };

        window.setFocusMode = function(mins, reward, btnEl) {
            if (focusIsRunning && !confirm('الجلسة قيد التشغيل حالياً، هل تريد إيقافها وتغيير المدة؟')) return;
            clearInterval(focusInterval);
            focusIsRunning = false;
            focusDurationMin = mins;
            focusReward = reward;
            focusRemainingSec = mins * 60;
            document.querySelectorAll('.focus-mode-btn').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');
            document.getElementById('focusStartPauseBtn').innerText = '▶️ بدء الجلسة';
            document.getElementById('focusStatusText').innerText = reward > 0 ? `أكمل الجلسة لكسب ${reward} 💎` : 'وقت للراحة وتجديد النشاط ☕';
            updateFocusDisplay();
        };

        window.toggleFocusTimer = function() {
            const btn = document.getElementById('focusStartPauseBtn');
            const status = document.getElementById('focusStatusText');
            if (focusIsRunning) {
                clearInterval(focusInterval);
                focusIsRunning = false;
                btn.innerText = '▶️ استئناف الجلسة';
                status.innerText = 'متوقف مؤقتاً ⏸️';
            } else {
                if (focusRemainingSec <= 0) focusRemainingSec = focusDurationMin * 60;
                focusIsRunning = true;
                focusEndTime = Date.now() + focusRemainingSec * 1000;
                btn.innerText = '⏸️ إيقاف مؤقت';
                status.innerText = focusReward > 0 ? 'وضع التركيز العميق مفعل 🔥' : 'استراحة هادئة ☕';
                focusInterval = setInterval(() => {
                    focusRemainingSec = Math.max(0, Math.ceil((focusEndTime - Date.now()) / 1000));
                    updateFocusDisplay();
                    if (focusRemainingSec <= 0) completeFocusSession();
                }, 500);
            }
        };

        window.resetFocusTimer = function() {
            clearInterval(focusInterval);
            focusIsRunning = false;
            focusRemainingSec = focusDurationMin * 60;
            document.getElementById('focusStartPauseBtn').innerText = '▶️ بدء الجلسة';
            document.getElementById('focusStatusText').innerText = focusReward > 0 ? `أكمل الجلسة لكسب ${focusReward} 💎` : 'وقت للراحة وتجديد النشاط ☕';
            updateFocusDisplay();
        };

        async function completeFocusSession() {
            clearInterval(focusInterval);
            focusIsRunning = false;
            document.getElementById('focusStartPauseBtn').innerText = '▶️ جلسة جديدة';
            document.getElementById('focusStatusText').innerText = 'أحسنت! اكتملت الجلسة بنجاح 🎉';
            playGentleChime();
            if (focusReward > 0) {
                launchConfetti();
                await addPointsToStudent(focusReward);
                const key = getFocusStorageKey();
                const stats = JSON.parse(localStorage.getItem(key) || '{"sessions":0,"minutes":0}');
                stats.sessions = (stats.sessions || 0) + 1;
                stats.minutes = (stats.minutes || 0) + focusDurationMin;
                localStorage.setItem(key, JSON.stringify(stats));
                renderFocusStats();
                if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                    updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                        focusTotalMinutes: increment(focusDurationMin),
                        focusSessionsCount: increment(1)
                    }).catch(() => {});
                }
                showToast(`🎉 بطل! أكملت ${focusDurationMin} دقيقة تركيز وكسبت ${focusReward} ماسة 💎`, 'success');
            } else {
                showToast('☕ انتهت الاستراحة! مستعد لجولة تركيز جديدة؟', 'success');
            }
        }

        // ===== V22.0: Ultra-Smooth Ambient Audio Engine (No Hiss, No Loop Clicks) =====
        let currentAmbientType = 'soft_rain';
        let rainLfo = null;
        let rainLfoGain = null;

        function stopAmbientNodes(fadeOut = true) {
            if (!rainPlaying && !rainNode) return;
            const nodeToStop = rainNode;
            const lfoToStop = rainLfo;
            const gainToFade = rainGain;
            rainNode = null;
            rainLfo = null;
            rainLfoGain = null;
            rainPlaying = false;

            if (fadeOut && rainCtx && gainToFade) {
                try {
                    const now = rainCtx.currentTime;
                    gainToFade.gain.cancelScheduledValues(now);
                    gainToFade.gain.setValueAtTime(gainToFade.gain.value, now);
                    gainToFade.gain.linearRampToValueAtTime(0.0001, now + 0.35);
                    setTimeout(() => {
                        try { if (nodeToStop) nodeToStop.stop(); } catch(e){}
                        try { if (lfoToStop) lfoToStop.stop(); } catch(e){}
                    }, 380);
                    return;
                } catch(e){}
            }
            try { if (nodeToStop) nodeToStop.stop(); } catch(e){}
            try { if (lfoToStop) lfoToStop.stop(); } catch(e){}
        }

        function createSeamlessPinkBuffer(ctx, seconds = 8) {
            const length = ctx.sampleRate * seconds;
            const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
            const fadeSamples = Math.floor(ctx.sampleRate * 0.8);

            for (let ch = 0; ch < 2; ch++) {
                const raw = new Float32Array(length + fadeSamples);
                let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
                for (let i = 0; i < raw.length; i++) {
                    const white = Math.random() * 2 - 1;
                    b0 = 0.99886 * b0 + white * 0.0555179;
                    b1 = 0.99332 * b1 + white * 0.0750759;
                    b2 = 0.96900 * b2 + white * 0.1538520;
                    b3 = 0.86650 * b3 + white * 0.3104856;
                    b4 = 0.55000 * b4 + white * 0.5329522;
                    b5 = -0.7616 * b5 - white * 0.0168980;
                    raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
                    b6 = white * 0.115926;
                }
                // Crossfade tail into head for 100% click-free seamless looping
                const data = buffer.getChannelData(ch);
                for (let i = 0; i < length; i++) {
                    if (i < fadeSamples) {
                        const t = i / fadeSamples;
                        data[i] = raw[i] * t + raw[length + i] * (1 - t);
                    } else {
                        data[i] = raw[i];
                    }
                }
            }
            return buffer;
        }

        function startAmbientSound() {
            const btn = document.getElementById('rainToggleBtn');
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return showToast('متصفحك لا يدعم تشغيل الصوت.', 'warning');
            try {
                if (!rainCtx) rainCtx = new AudioCtx();
                if (rainCtx.state === 'suspended') rainCtx.resume();

                stopAmbientNodes(false);

                const buffer = createSeamlessPinkBuffer(rainCtx, 8);
                rainNode = rainCtx.createBufferSource();
                rainNode.buffer = buffer;
                rainNode.loop = true;

                const hpFilter = rainCtx.createBiquadFilter();
                hpFilter.type = 'highpass';

                const lpFilter = rainCtx.createBiquadFilter();
                lpFilter.type = 'lowpass';

                const warmShelf = rainCtx.createBiquadFilter();
                warmShelf.type = 'lowshelf';
                warmShelf.frequency.value = 320;
                warmShelf.gain.value = 3;

                rainGain = rainCtx.createGain();
                const sliderVal = Number(document.getElementById('rainVolumeSlider')?.value || 40) / 100;
                const targetVol = Math.max(0.001, sliderVal * 0.55);

                rainLfo = rainCtx.createOscillator();
                rainLfo.type = 'sine';
                rainLfoGain = rainCtx.createGain();

                if (currentAmbientType === 'soft_rain') {
                    // Warm, distant soft rain on window — zero harsh hiss
                    hpFilter.frequency.value = 140;
                    lpFilter.frequency.value = 620;
                    lpFilter.Q.value = 0.5;
                    rainLfo.frequency.value = 0.08;
                    rainLfoGain.gain.value = 95;
                    rainLfo.connect(rainLfoGain);
                    rainLfoGain.connect(lpFilter.frequency);
                } else if (currentAmbientType === 'calm_waves') {
                    // Gentle ocean tide rolling every ~9 seconds
                    hpFilter.frequency.value = 90;
                    lpFilter.frequency.value = 340;
                    lpFilter.Q.value = 0.7;
                    rainLfo.frequency.value = 0.11;
                    rainLfoGain.gain.value = 180;
                    rainLfo.connect(rainLfoGain);
                    rainLfoGain.connect(lpFilter.frequency);
                } else {
                    // Deep cozy low-frequency study hum
                    hpFilter.frequency.value = 55;
                    lpFilter.frequency.value = 220;
                    lpFilter.Q.value = 0.4;
                    rainLfo.frequency.value = 0.05;
                    rainLfoGain.gain.value = 25;
                    rainLfo.connect(rainLfoGain);
                    rainLfoGain.connect(lpFilter.frequency);
                }

                const now = rainCtx.currentTime;
                rainGain.gain.setValueAtTime(0.0001, now);
                rainGain.gain.linearRampToValueAtTime(targetVol, now + 0.85);

                rainNode.connect(hpFilter);
                hpFilter.connect(lpFilter);
                lpFilter.connect(warmShelf);
                warmShelf.connect(rainGain);
                rainGain.connect(rainCtx.destination);

                rainNode.start(now);
                rainLfo.start(now);
                rainPlaying = true;
                if (btn) btn.innerText = '🔊 إيقاف الصوت';
            } catch (e) {
                showToast('تعذر تشغيل الصوت، حاول الضغط مرة أخرى.', 'warning');
            }
        }

        window.setAmbientType = function(type, btnEl) {
            currentAmbientType = type;
            document.querySelectorAll('.ambient-mode-btn').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');
            if (rainPlaying) {
                startAmbientSound();
            }
        };

        window.toggleRainSound = function() {
            const btn = document.getElementById('rainToggleBtn');
            if (rainPlaying) {
                stopAmbientNodes(true);
                if (btn) btn.innerText = '🔇 تشغيل الصوت';
                return;
            }
            startAmbientSound();
        };

        window.updateRainVolume = function(val) {
            if (rainGain && rainCtx) {
                const target = Math.max(0.0001, (Number(val) / 100) * 0.55);
                rainGain.gain.setTargetAtTime(target, rainCtx.currentTime, 0.08);
            }
        };

        // ===== V22.0: Daily Streak System 🔥 =====
        let streakProcessedKey = '';

        function getLocalISODate(offsetDays = 0) {
            const d = new Date();
            d.setDate(d.getDate() + offsetDays);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }

        async function processDailyStreak(userObj) {
            if (!userObj || userObj.role !== 'student') return;
            const todayISO = getLocalISODate(0);
            const docId = userObj.docId || userObj.id;
            const guardKey = `${docId}_${todayISO}`;
            if (streakProcessedKey === guardKey) return;

            const todayAr = new Date().toLocaleDateString('ar-EG');
            const alreadyLoggedToday = (userObj.lastLoginISO === todayISO) || (!userObj.lastLoginISO && userObj.lastLoginDate === todayAr);

            if (alreadyLoggedToday) {
                streakProcessedKey = guardKey;
                // Quietly migrate old accounts without lastLoginISO/streak
                if (!userObj.lastLoginISO || !userObj.streak) {
                    try {
                        await updateDoc(doc(db, "users", docId), {
                            lastLoginISO: todayISO,
                            streak: Math.max(1, Number(userObj.streak) || 1)
                        });
                    } catch(e){}
                }
                return;
            }

            streakProcessedKey = guardKey;
            const yesterdayISO = getLocalISODate(-1);
            const prevStreak = Number(userObj.streak) || 0;
            const newStreak = (userObj.lastLoginISO === yesterdayISO) ? (prevStreak + 1) : 1;
            const isWeeklyMilestone = (newStreak > 0 && newStreak % 7 === 0);
            const totalReward = isWeeklyMilestone ? 40 : 5;

            try {
                await updateDoc(doc(db, "users", docId), {
                    lastLoginDate: todayAr,
                    lastLoginISO: todayISO,
                    streak: newStreak,
                    points: increment(totalReward)
                });
                setTimeout(() => {
                    if (isWeeklyMilestone) {
                        launchConfetti();
                        playGentleChime();
                        showToast(`🔥 إنجاز أسطوري! واظبت ${newStreak} أيام متتالية وفتحت صندوق الالتزام (+${totalReward} 💎)!`, 'success');
                    } else {
                        showToast(`🔥 شعلة الالتزام: اليوم ${newStreak}! تم إيداع +5 ماسات في رصيدك 💎`, 'success');
                    }
                }, 1100);
            } catch (e) {
                streakProcessedKey = '';
            }
        }

        // ===== V22.0: Titles & Glowing Frames Store 👑 =====
        const STORE_TITLES = [
            { id: '⭐ نجم الدفعة', price: 20, desc: 'بداية التألق والتميز بين زملائك' },
            { id: '⚡ عبقري المادة', price: 35, desc: 'لأصحاب الذكاء السريع والحلول الدقيقة' },
            { id: '🔥 مثابر لا يوقف', price: 50, desc: 'رمز الإصرار والاستمرارية اليومية' },
            { id: '🎯 قناص الامتحانات', price: 75, desc: 'لقب محترفي الدرجات الكاملة' },
            { id: '🧠 فيلسوف نبراس', price: 100, desc: 'لقب النخبة العلمية في المنصة' },
            { id: '👑 أسطورة التفوق', price: 150, desc: 'أرفع لقب فخري في نبراس المعرفة' }
        ];

        const STORE_FRAMES = [
            { id: 'frame-gold', name: 'الإطار الذهبي الملكي', icon: '🏆', price: 40, desc: 'بريق ذهبي فاخر يحيط ببروفايلك ولوحة الشرف' },
            { id: 'frame-neon', name: 'إطار النيون السماوي', icon: '⚡', price: 60, desc: 'وهج نيون أزرق وسماوي عصري ومضيء' },
            { id: 'frame-fire', name: 'إطار الشعلة الأسطورية', icon: '🔥', price: 90, desc: 'توهج ناري متحرك يعكس حماسك' },
            { id: 'frame-royal', name: 'الإطار الماسي الأرجواني', icon: '💎', price: 140, desc: 'توهج ملكي فاخر بلون الماس والأرجوان' }
        ];

        const VALID_FRAME_IDS = STORE_FRAMES.map(f => f.id);
        let activeStoreTab = 'titles';

        function getValidFrameClass(frameId) {
            return VALID_FRAME_IDS.includes(frameId) ? frameId : '';
        }

        function syncStudentProfileVisuals(userObj) {
            if (!userObj) return;
            const name = userObj.name || 'طالب';
            const firstName = name.split(' ')[0];
            const streak = Math.max(1, Number(userObj.streak) || 1);
            const frameCls = getValidFrameClass(userObj.activeFrame);
            const activeTitle = userObj.activeTitle || '';

            const dsn = document.getElementById('drawer-student-name');
            if (dsn) dsn.innerText = name;
            const wn = document.getElementById('welcome-name');
            if (wn) wn.innerText = `أهلاً بك يا ${firstName}! 👋`;
            const dsg = document.getElementById('drawer-student-grade');
            if (dsg) dsg.innerText = userObj.grade || 'غير محدد';
            const dsi = document.getElementById('drawer-student-id');
            if (dsi) dsi.innerText = userObj.id || '';
            const dsp = document.getElementById('drawer-student-points');
            if (dsp) dsp.innerText = userObj.points || 0;

            const hGrade = document.getElementById('stu-header-grade');
            if (hGrade) hGrade.innerText = userObj.grade || 'بيئة التعلم الذكية';

            const kPts = document.getElementById('stu-kpi-points');
            if (kPts) {
                kPts.innerText = formatCompactPoints(userObj.points || 0);
                kPts.title = String(userObj.points || 0);
            }
            const kQ = document.getElementById('stu-kpi-quizzes');
            if (kQ) kQ.innerText = Array.isArray(userObj.completedQuizzes) ? userObj.completedQuizzes.length : 0;
            const honorModalGrade = document.getElementById('stu-honor-modal-grade');
            if (honorModalGrade && userObj.grade) honorModalGrade.innerText = `(${userObj.grade})`;

            const hAvBtn = document.getElementById('stu-header-avatar-btn');
            if (hAvBtn) {
                hAvBtn.innerText = firstName.charAt(0) || 'ط';
                VALID_FRAME_IDS.forEach(c => hAvBtn.classList.remove(c));
                if (frameCls) hAvBtn.classList.add(frameCls);
            }

            const honorGradePill = document.getElementById('stu-honor-grade-pill');
            if (honorGradePill && userObj.grade) honorGradePill.innerText = userObj.grade;

            const avatarEl = document.getElementById('drawer-student-avatar');
            if (avatarEl) {
                VALID_FRAME_IDS.forEach(c => avatarEl.classList.remove(c));
                if (frameCls) avatarEl.classList.add(frameCls);
            }

            const titleEl = document.getElementById('drawer-student-title');
            if (titleEl) {
                if (activeTitle) {
                    titleEl.style.display = 'block';
                    titleEl.innerHTML = `<span class="title-pill" style="font-size:12px; padding:4px 12px;">${escapeHtml(activeTitle)}</span>`;
                } else {
                    titleEl.style.display = 'none';
                    titleEl.innerHTML = '';
                }
            }

            const streakEl = document.getElementById('drawer-student-streak');
            if (streakEl) {
                streakEl.innerText = `🔥 ${streak} ${streak === 1 ? 'يوم' : (streak <= 10 ? 'أيام' : 'يوماً')}`;
            }

            const heroBadges = document.getElementById('hero-student-badges');
            if (heroBadges) {
                const titleBadge = activeTitle ? `<span class="title-pill">${escapeHtml(activeTitle)}</span>` : '';
                const hotCls = streak >= 7 ? 'hot' : '';
                const gradeChip = userObj.grade ? `<span class="streak-pill">🎓 ${escapeHtml(userObj.grade)}</span>` : '';
                heroBadges.innerHTML = `
                    ${titleBadge}
                    ${gradeChip}
                    <span class="streak-pill ${hotCls}">🔥 التزام ${streak} ${streak === 1 ? 'يوم' : (streak <= 10 ? 'أيام' : 'يوماً')}</span>
                `;
            }

            const trackEl = document.getElementById('hero-streak-track');
            if (trackEl) {
                const cycleDay = ((streak - 1) % 7) + 1;
                const dots = Array.from({ length: 7 }, (_, i) => {
                    const dayNum = i + 1;
                    const done = dayNum <= cycleDay;
                    const icon = dayNum === 7 ? '🎁' : (done ? '🔥' : dayNum);
                    return `<span class="streak-dot-day ${done ? 'done' : ''}" title="اليوم ${dayNum}">${icon}</span>`;
                }).join('');
                trackEl.innerHTML = `
                    <span style="font-size:12px; font-weight:800; opacity:0.9;">صندوق الـ 7 أيام (+35 💎):</span>
                    ${dots}
                `;
            }
        }

        window.openStoreModal = function() {
            if (!currentLoggedInUser) return;
            activeStoreTab = 'titles';
            renderStoreUI();
            const m = document.getElementById('storeModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closeStoreModal = function() {
            const m = document.getElementById('storeModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        window.switchStoreTab = function(tab) {
            activeStoreTab = tab;
            renderStoreUI();
        };

        function renderStoreUI() {
            if (!currentLoggedInUser) return;
            const bal = Number(currentLoggedInUser.points) || 0;
            const ownedTitles = Array.isArray(currentLoggedInUser.ownedTitles) ? currentLoggedInUser.ownedTitles : [];
            const ownedFrames = Array.isArray(currentLoggedInUser.ownedFrames) ? currentLoggedInUser.ownedFrames : [];
            const activeTitle = currentLoggedInUser.activeTitle || '';
            const activeFrame = getValidFrameClass(currentLoggedInUser.activeFrame);
            const streak = Math.max(1, Number(currentLoggedInUser.streak) || 1);

            const balEl = document.getElementById('store-balance');
            if (balEl) balEl.innerText = bal;

            const prevAvatar = document.getElementById('store-preview-avatar');
            if (prevAvatar) {
                VALID_FRAME_IDS.forEach(c => prevAvatar.classList.remove(c));
                if (activeFrame) prevAvatar.classList.add(activeFrame);
            }
            const prevName = document.getElementById('store-preview-name');
            if (prevName) prevName.innerText = currentLoggedInUser.name || 'طالب';
            const prevTitle = document.getElementById('store-preview-title');
            if (prevTitle) {
                prevTitle.innerHTML = activeTitle
                    ? `<span class="title-pill" style="font-size:12px; padding:4px 12px;">${escapeHtml(activeTitle)}</span>`
                    : `<span style="font-size:12px; opacity:0.8;">بدون لقب مُفعّل حالياً</span>`;
            }
            const prevStreak = document.getElementById('store-preview-streak');
            if (prevStreak) prevStreak.innerText = `🔥 شعلة الالتزام: ${streak} يوم`;

            document.getElementById('store-tab-titles')?.classList.toggle('active', activeStoreTab === 'titles');
            document.getElementById('store-tab-frames')?.classList.toggle('active', activeStoreTab === 'frames');

            const grid = document.getElementById('store-items-grid');
            if (!grid) return;

            if (activeStoreTab === 'titles') {
                grid.innerHTML = STORE_TITLES.map(item => {
                    const isOwned = ownedTitles.includes(item.id);
                    const isEquipped = activeTitle === item.id;
                    let btnHtml = '';
                    if (isEquipped) {
                        btnHtml = `<button class="btn btn-sm btn-outline" style="width:100%;" onclick="equipStoreItem('title', '')">✅ مُفعّل (إلغاء)</button>`;
                    } else if (isOwned) {
                        btnHtml = `<button class="btn btn-sm btn-success" style="width:100%;" onclick="equipStoreItem('title', '${escapeHtml(item.id)}')">✨ تفعيل اللقب</button>`;
                    } else {
                        btnHtml = `<button class="btn btn-sm btn-secondary" style="width:100%;" onclick="buyStoreItem('title', '${escapeHtml(item.id)}', ${item.price})">شراء (${item.price} 💎)</button>`;
                    }
                    return `
                    <div class="store-item-card ${isEquipped ? 'equipped' : ''}">
                        <div>
                            <div style="margin-bottom:8px;"><span class="title-pill">${escapeHtml(item.id)}</span></div>
                            <p style="font-size:12px; color:var(--text-muted); font-weight:700; margin:0;">${escapeHtml(item.desc)}</p>
                        </div>
                        ${btnHtml}
                    </div>`;
                }).join('');
            } else {
                grid.innerHTML = STORE_FRAMES.map(item => {
                    const isOwned = ownedFrames.includes(item.id);
                    const isEquipped = activeFrame === item.id;
                    let btnHtml = '';
                    if (isEquipped) {
                        btnHtml = `<button class="btn btn-sm btn-outline" style="width:100%;" onclick="equipStoreItem('frame', '')">✅ مُفعّل (إلغاء)</button>`;
                    } else if (isOwned) {
                        btnHtml = `<button class="btn btn-sm btn-success" style="width:100%;" onclick="equipStoreItem('frame', '${item.id}')">✨ تفعيل الإطار</button>`;
                    } else {
                        btnHtml = `<button class="btn btn-sm btn-secondary" style="width:100%;" onclick="buyStoreItem('frame', '${item.id}', ${item.price})">شراء (${item.price} 💎)</button>`;
                    }
                    return `
                    <div class="store-item-card ${isEquipped ? 'equipped' : ''}">
                        <div>
                            <div class="store-frame-demo ${item.id}">${item.icon}</div>
                            <div style="font-weight:900; font-size:15px; color:var(--text-dark); margin-bottom:4px;">${escapeHtml(item.name)}</div>
                            <p style="font-size:12px; color:var(--text-muted); font-weight:700; margin:0;">${escapeHtml(item.desc)}</p>
                        </div>
                        ${btnHtml}
                    </div>`;
                }).join('');
            }
        }

        window.buyStoreItem = async function(kind, itemId, price) {
            if (!currentLoggedInUser) return;
            const bal = Number(currentLoggedInUser.points) || 0;
            if (bal < price) {
                return showToast(`رصيدك غير كافٍ! تحتاج ${price - bal} ماسة إضافية 💎`, 'error');
            }
            const label = kind === 'title' ? itemId : (STORE_FRAMES.find(f => f.id === itemId)?.name || itemId);
            if (!confirm(`تأكيد شراء "${label}" مقابل ${price} ماسة 💎؟`)) return;

            const docId = currentLoggedInUser.docId || currentLoggedInUser.id;
            try {
                if (kind === 'title') {
                    const owned = Array.from(new Set([...(currentLoggedInUser.ownedTitles || []), itemId]));
                    await updateDoc(doc(db, "users", docId), {
                        points: increment(-price),
                        ownedTitles: owned,
                        activeTitle: itemId
                    });
                } else {
                    const owned = Array.from(new Set([...(currentLoggedInUser.ownedFrames || []), itemId]));
                    await updateDoc(doc(db, "users", docId), {
                        points: increment(-price),
                        ownedFrames: owned,
                        activeFrame: itemId
                    });
                }
                launchConfetti();
                playGentleChime();
                showToast(`🎉 مبروك! تم شراء وتفعيل "${label}" بنجاح!`, 'success');
            } catch (e) {
                showToast('حدث خطأ أثناء إتمام الشراء، حاول مجدداً.', 'error');
            }
        };

        window.equipStoreItem = async function(kind, itemId) {
            if (!currentLoggedInUser) return;
            const docId = currentLoggedInUser.docId || currentLoggedInUser.id;
            try {
                if (kind === 'title') {
                    await updateDoc(doc(db, "users", docId), { activeTitle: itemId });
                    showToast(itemId ? `تم تفعيل اللقب: ${itemId} ✨` : 'تم إزالة اللقب النشط.', 'success');
                } else {
                    await updateDoc(doc(db, "users", docId), { activeFrame: itemId });
                    showToast(itemId ? 'تم تفعيل الإطار المضيء بنجاح! ✨' : 'تم إزالة الإطار النشط.', 'success');
                }
            } catch (e) {
                showToast('تعذر حفظ الاختيار.', 'error');
            }
        };

        // ===== V22.0: Exam Countdown Banner ⏳ =====
        let examCountdownInterval = null;

        function updateCountdownAdminLabels() {
            const cfg = appData.examCountdown;
            let statusText = 'غير مُفعّل حالياً';
            if (cfg && cfg.enabled && cfg.targetDate) {
                const dt = new Date(cfg.targetDate);
                const formatted = isNaN(dt.getTime()) ? cfg.targetDate : dt.toLocaleString('ar-EG');
                statusText = `✅ مُفعّل: ${cfg.title || 'الامتحانات'} — الموعد: ${formatted}`;
            }
            const a1 = document.getElementById('admin-countdown-status');
            if (a1) a1.innerText = statusText;
            const a2 = document.getElementById('ads-countdown-status');
            if (a2) a2.innerText = statusText;
        }

        window.openCountdownModal = function() {
            const cfg = appData.examCountdown || {};
            const tInp = document.getElementById('countdownTitleInput');
            const dInp = document.getElementById('countdownDateInput');
            const eInp = document.getElementById('countdownEnabledInput');
            if (tInp) tInp.value = cfg.title || 'امتحانات الفترة القادمة';
            if (dInp) dInp.value = cfg.targetDate || '';
            if (eInp) eInp.checked = cfg.enabled !== false;
            const m = document.getElementById('countdownModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closeCountdownModal = function() {
            const m = document.getElementById('countdownModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        window.saveExamCountdown = async function() {
            const title = (document.getElementById('countdownTitleInput')?.value || '').trim();
            const targetDate = document.getElementById('countdownDateInput')?.value || '';
            const enabled = !!document.getElementById('countdownEnabledInput')?.checked;
            if (enabled && (!title || !targetDate)) {
                return showToast('يرجى إدخال عنوان الامتحان وتحديد التاريخ والوقت.', 'warning');
            }
            try {
                await setDoc(doc(db, "settings", "examCountdown"), {
                    title: title || 'الامتحانات الرسمية',
                    targetDate: targetDate,
                    enabled: enabled,
                    updatedAt: Date.now()
                });
                closeCountdownModal();
                showToast(enabled ? '⏳ تم تفعيل وبث العد التنازلي للطلاب!' : 'تم إخفاء شريط العد التنازلي.', 'success');
            } catch (e) {
                showToast('حدث خطأ أثناء حفظ إعدادات العد التنازلي.', 'error');
            }
        };

        function renderExamCountdown() {
            if (examCountdownInterval) {
                clearInterval(examCountdownInterval);
                examCountdownInterval = null;
            }
            const banner = document.getElementById('exam-countdown-banner');
            if (!banner) return;
            const cfg = appData.examCountdown;
            if (!cfg || !cfg.enabled || !cfg.targetDate) {
                banner.style.display = 'none';
                banner.innerHTML = '';
                return;
            }
            const targetMs = new Date(cfg.targetDate).getTime();
            if (isNaN(targetMs)) {
                banner.style.display = 'none';
                return;
            }

            banner.style.display = 'flex';
            const updateTick = () => {
                const diff = targetMs - Date.now();
                if (diff <= 0) {
                    banner.innerHTML = `
                        <div style="width:100%; text-align:center;">
                            <div style="font-size:20px; font-weight:900; color:var(--success);">🎓 حان موعد ${escapeHtml(cfg.title || 'الامتحان')}!</div>
                            <div style="font-size:14px; font-weight:700; color:var(--text-muted); margin-top:4px;">نتمنى لك كل التوفيق والنجاح والتفوق يا بطل ✨</div>
                        </div>`;
                    if (examCountdownInterval) { clearInterval(examCountdownInterval); examCountdownInterval = null; }
                    return;
                }
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
                const mins = Math.floor((diff / (1000 * 60)) % 60);
                const secs = Math.floor((diff / 1000) % 60);
                banner.innerHTML = `
                    <div class="countdown-info">
                        <div style="font-size:13px; font-weight:900; color:var(--secondary-dark);">⏳ العد التنازلي الرسمي</div>
                        <div style="font-size:20px; font-weight:900; color:var(--text-dark); margin-top:2px;">${escapeHtml(cfg.title || 'الامتحانات')}</div>
                    </div>
                    <div class="countdown-grid">
                        <div class="countdown-box"><div class="countdown-num">${days}</div><div class="countdown-lbl">يوم</div></div>
                        <div class="countdown-box"><div class="countdown-num">${String(hours).padStart(2, '0')}</div><div class="countdown-lbl">ساعة</div></div>
                        <div class="countdown-box"><div class="countdown-num">${String(mins).padStart(2, '0')}</div><div class="countdown-lbl">دقيقة</div></div>
                        <div class="countdown-box"><div class="countdown-num">${String(secs).padStart(2, '0')}</div><div class="countdown-lbl">ثانية</div></div>
                    </div>`;
            };
            updateTick();
            examCountdownInterval = setInterval(updateTick, 1000);
        }


        // ===== V23.0: Flashcards System (Builder + Student 3D Flip Study) 🗂️ =====
        window.openAddFlashcardModal = function() {
            closeLibFab();
            const wrap = document.getElementById('fcBuilderCards');
            if (wrap && wrap.children.length === 0) { addFlashcardField(); addFlashcardField(); }
            const m = document.getElementById('addFlashcardModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closeAddFlashcardModal = function() {
            const m = document.getElementById('addFlashcardModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        window.updateFlashcardSubjectsDropdown = function() {
            const grade = document.getElementById('fcGrade').value;
            let subsSet = new Set();
            appData.subjects.forEach(s => { if (s.grade === grade && s.name) subsSet.add(s.name.trim()); });
            appData.books.forEach(b => {
                if (b.grade === grade || (b.grade === 's3' && (grade === 's3_sci' || grade === 's3_lit'))) {
                    if (b.subject) subsSet.add(b.subject.trim());
                }
            });
            appData.flashcards.forEach(fc => {
                if (fc.grade === grade || (fc.grade === 's3' && (grade === 's3_sci' || grade === 's3_lit'))) {
                    if (fc.subject) subsSet.add(fc.subject.trim());
                }
            });
            const allSubs = Array.from(subsSet).sort();
            const sel = document.getElementById('fcSubject');
            sel.innerHTML = allSubs.length ? allSubs.map(s => `<option value="${s}">${s}</option>`).join('') : '<option value="" disabled selected>لا توجد مواد لهذا الصف. أضف مادة أولاً.</option>';
        };

        window.addFlashcardField = function() {
            const wrap = document.getElementById('fcBuilderCards');
            if (!wrap) return;
            const idx = wrap.children.length + 1;
            const box = document.createElement('div');
            box.className = 'fc-builder-item';
            box.style.cssText = 'background:var(--card-bg);padding:15px;border-radius:14px;margin-bottom:12px;border:1px solid var(--border-color);';
            box.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <span class="fc-num-badge" style="background:rgba(6,182,212,0.15);color:#0284c7;padding:4px 12px;border-radius:8px;font-weight:900;font-size:13px;">البطاقة (${idx})</span>
                    <button type="button" class="btn btn-sm btn-danger" style="padding:5px 10px;width:auto;" onclick="removeFlashcardField(this)">🗑️ حذف</button>
                </div>
                <input type="text" class="form-control fc-front-inp" placeholder="الوجه الأمامي (السؤال / القانون / المصطلح)..." style="margin-bottom:8px;padding:12px;font-size:14px;">
                <textarea class="form-control fc-back-inp" rows="2" placeholder="الوجه الخلفي (الإجابة / التعريف / الشرح)..." style="margin:0;padding:12px;font-size:14px;resize:vertical;"></textarea>
            `;
            wrap.appendChild(box);
        };

        window.removeFlashcardField = function(btn) {
            const wrap = document.getElementById('fcBuilderCards');
            if (!wrap || wrap.children.length <= 1) return showToast('يجب أن تحتوي الحزمة على بطاقة واحدة على الأقل.', 'warning');
            btn.closest('.fc-builder-item').remove();
            Array.from(wrap.children).forEach((el, i) => {
                const badge = el.querySelector('.fc-num-badge');
                if (badge) badge.innerText = `البطاقة (${i + 1})`;
            });
        };

        window.addFlashcardDeck = async function() {
            const title = (document.getElementById('fcDeckTitle')?.value || '').trim();
            const grade = document.getElementById('fcGrade')?.value || '';
            const subject = document.getElementById('fcSubject')?.value || '';
            if (!title || !grade || !subject) return showToast('يرجى إدخال عنوان الحزمة واختيار الصف والمادة.', 'warning');

            const items = Array.from(document.querySelectorAll('#fcBuilderCards .fc-builder-item'));
            const cards = [];
            for (let i = 0; i < items.length; i++) {
                const front = items[i].querySelector('.fc-front-inp').value.trim();
                const back = items[i].querySelector('.fc-back-inp').value.trim();
                if (!front || !back) return showToast(`يرجى تعبئة الوجه الأمامي والخلفي للبطاقة رقم (${i + 1}).`, 'warning');
                cards.push({ front, back });
            }

            const btn = document.getElementById('saveFcDeckBtn');
            if (btn) { btn.disabled = true; btn.innerText = 'جاري الحفظ... ⏳'; }
            try {
                await addDoc(collection(db, "flashcards"), {
                    title, grade, subject, cards,
                    date: new Date().toLocaleDateString('ar-EG'),
                    createdAt: Date.now()
                });
                document.getElementById('fcDeckTitle').value = '';
                const wrap = document.getElementById('fcBuilderCards');
                if (wrap) { wrap.innerHTML = ''; addFlashcardField(); addFlashcardField(); }
                showToast(`تم نشر حزمة البطاقات بنجاح (${cards.length} بطاقات)! 🗂️`, 'success');
                closeAddFlashcardModal();
            } catch (e) {
                showToast('حدث خطأ أثناء حفظ البطاقات.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.innerText = 'حفظ ونشر البطاقات للطلاب 🚀'; }
            }
        };

        window.deleteFlashcardDeck = async function(docId) {
            if (confirm('هل أنت متأكد من حذف حزمة بطاقات المراجعة هذه؟')) {
                try { await deleteDoc(doc(db, "flashcards", docId)); showToast('تم حذف حزمة البطاقات.', 'success'); } catch (e) {}
            }
        };

        window.renderLibFlashcards = function() {
            const qText = (document.getElementById('libSearchFlashcards')?.value || '').trim().toLowerCase();
            const gradeFilter = document.getElementById('libFilterFlashcardsGrade')?.value || '';
            const listEl = document.getElementById('lib-flashcards-list');
            if (!listEl) return;
            const filtered = appData.flashcards.filter(fc => {
                const matchQ = !qText || (fc.title || '').toLowerCase().includes(qText) || (fc.subject || '').toLowerCase().includes(qText);
                const matchG = !gradeFilter || fc.grade === gradeFilter || (fc.grade === 's3' && (gradeFilter === 's3_sci' || gradeFilter === 's3_lit'));
                return matchQ && matchG;
            });
            listEl.innerHTML = filtered.map((fc, i) => {
                const displayGrade = gradeNames[fc.grade] || fc.grade;
                const count = Array.isArray(fc.cards) ? fc.cards.length : 0;
                return `<div class="item-card delay-${(i%3)+1}" style="border-right-color:var(--cyan);">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <h4 style="font-size:18px; font-weight:900; line-height:1.4; margin-bottom:12px; color:#0284c7; padding-left:10px;">🗂️ ${escapeHtml(fc.title)}</h4>
                        ${getActionMenuHtml(fc.docId, 'flashcard', 'lib')}
                    </div>
                    <div style="background:rgba(6,182,212,0.08); padding:14px; border-radius:12px; margin-bottom:12px;">
                        <p style="font-size:14px; font-weight:800; color:var(--text-dark); margin-bottom:6px;">الصف: <span style="color:var(--primary);">${escapeHtml(displayGrade)}</span></p>
                        <p style="font-size:14px; font-weight:800; color:var(--text-dark); margin-bottom:6px;">المادة: <b>${escapeHtml(fc.subject || '')}</b></p>
                        <p style="font-size:13px; font-weight:900; color:#0284c7; margin:0;">🃏 عدد البطاقات: ${count}</p>
                    </div>
                    <span class="item-date" style="font-size:12px; font-weight:700; color:var(--text-muted);">${escapeHtml(fc.date || '')}</span>
                </div>`;
            }).join('') || '<p style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-muted);background:var(--card-bg);border-radius:20px;font-weight:bold;">لم يتم إنشاء أي حزم بطاقات مراجعة بعد.</p>';
        };

        // Student Flashcards Study Engine
        let activeFcDeck = null;
        let activeFcOrder = [];
        let activeFcPos = 0;

        function getFcMasteryKey(deckId) {
            const uid = currentLoggedInUser ? (currentLoggedInUser.id || 'guest') : 'guest';
            return `nibras_fc_mastery_${uid}_${deckId}`;
        }

        function getFcMasteredSet(deckId) {
            try { return new Set(JSON.parse(localStorage.getItem(getFcMasteryKey(deckId)) || '[]')); }
            catch (e) { return new Set(); }
        }

        function saveFcMasteredSet(deckId, setObj) {
            try { localStorage.setItem(getFcMasteryKey(deckId), JSON.stringify(Array.from(setObj))); } catch (e) {}
        }

        window.renderFlashcardsList = function() {
            const deckListEl = document.getElementById('flashcards-deck-list');
            const studyStage = document.getElementById('flashcard-study-stage');
            if (!deckListEl) return;
            if (studyStage) studyStage.style.display = 'none';
            deckListEl.style.display = 'grid';

            const filtered = appData.flashcards.filter(fc => {
                const mG = (fc.grade === currentActiveGradeCode) || (fc.grade === 's3' && (currentActiveGradeCode === 's3_sci' || currentActiveGradeCode === 's3_lit'));
                const mSub = (fc.subject || '').trim() === currentActiveSubjectName.trim();
                return mG && mSub && Array.isArray(fc.cards) && fc.cards.length > 0;
            });

            deckListEl.innerHTML = filtered.map((fc, i) => {
                const total = fc.cards.length;
                const mastered = getFcMasteredSet(fc.docId).size;
                const pct = Math.min(100, Math.round((mastered / total) * 100));
                return `
                <div class="item-card delay-${(i%3)+1}" style="border-right: 8px solid var(--cyan);">
                    <div>
                        <div style="font-size:34px; margin-bottom:10px;">🗂️</div>
                        <h4 style="font-size:20px; font-weight:900; color:#0284c7; margin-bottom:10px; line-height:1.4;">${escapeHtml(fc.title)}</h4>
                        <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:800; color:var(--text-muted); margin-bottom:6px;">
                            <span>🃏 ${total} بطاقة</span>
                            <span style="color:var(--success);">✅ متقنة: ${mastered} (${pct}%)</span>
                        </div>
                        <div class="fc-progress-track" style="margin-bottom:20px;"><div class="fc-progress-fill" style="width:${pct}%;"></div></div>
                    </div>
                    <button class="btn" style="background:linear-gradient(135deg, var(--cyan), #0284c7); color:white; width:100%; padding:15px; border-radius:14px;" onclick="openFlashcardDeck('${fc.docId}')">ابدأ المراجعة السريعة ⚡</button>
                </div>`;
            }).join('') || '<p style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-muted);background:var(--card-bg);border-radius:20px;font-weight:bold;font-size:17px;">لم يضف المعلمون بطاقات مراجعة لهذه المادة بعد.. ترقبها قريباً 🗂️</p>';
        };

        window.openFlashcardDeck = function(deckId) {
            const deck = appData.flashcards.find(d => d.docId === deckId);
            if (!deck || !Array.isArray(deck.cards) || deck.cards.length === 0) return;
            activeFcDeck = deck;
            activeFcOrder = deck.cards.map((_, idx) => idx);
            activeFcPos = 0;
            document.getElementById('flashcards-deck-list').style.display = 'none';
            document.getElementById('flashcard-study-stage').style.display = 'block';
            document.getElementById('fc-active-deck-title').innerText = `🗂️ ${deck.title}`;
            renderActiveFlashcard();
        };

        window.closeFlashcardDeck = function() {
            activeFcDeck = null;
            renderFlashcardsList();
        };

        function renderActiveFlashcard() {
            if (!activeFcDeck) return;
            const origIdx = activeFcOrder[activeFcPos];
            const card = activeFcDeck.cards[origIdx];
            const card3d = document.getElementById('activeFlashcard3d');
            if (card3d) card3d.classList.remove('flipped');
            document.getElementById('fc-front-text').innerText = card.front || '';
            document.getElementById('fc-back-text').innerText = card.back || '';
            const masteredCount = getFcMasteredSet(activeFcDeck.docId).size;
            document.getElementById('fc-counter-pill').innerText = `بطاقة ${activeFcPos + 1} من ${activeFcOrder.length}`;
            document.getElementById('fc-mastered-pill').innerText = `✅ متقنة: ${masteredCount} / ${activeFcDeck.cards.length}`;
        }

        window.flipActiveCard = function() {
            document.getElementById('activeFlashcard3d')?.classList.toggle('flipped');
        };

        window.nextFlashcard = function() {
            if (!activeFcDeck) return;
            activeFcPos = (activeFcPos + 1) % activeFcOrder.length;
            renderActiveFlashcard();
        };

        window.prevFlashcard = function() {
            if (!activeFcDeck) return;
            activeFcPos = (activeFcPos - 1 + activeFcOrder.length) % activeFcOrder.length;
            renderActiveFlashcard();
        };

        window.shuffleFlashcards = function() {
            if (!activeFcDeck) return;
            for (let i = activeFcOrder.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [activeFcOrder[i], activeFcOrder[j]] = [activeFcOrder[j], activeFcOrder[i]];
            }
            activeFcPos = 0;
            renderActiveFlashcard();
            showToast('🔀 تم خلط البطاقات عشوائياً!', 'success');
        };

        window.markCardMastered = async function(isKnown) {
            if (!activeFcDeck) return;
            const origIdx = activeFcOrder[activeFcPos];
            const mastered = getFcMasteredSet(activeFcDeck.docId);
            if (isKnown) mastered.add(origIdx);
            else mastered.delete(origIdx);
            saveFcMasteredSet(activeFcDeck.docId, mastered);

            if (isKnown && mastered.size === activeFcDeck.cards.length) {
                const completedFc = currentLoggedInUser?.completedFlashcards || [];
                if (currentLoggedInUser && currentLoggedInUser.role === 'student' && !completedFc.includes(activeFcDeck.docId)) {
                    try {
                        const updated = Array.from(new Set([...completedFc, activeFcDeck.docId]));
                        await updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                            points: increment(5),
                            completedFlashcards: updated
                        });
                        launchConfetti();
                        playGentleChime();
                        showToast('🏆 أتقنت كامل حزمة البطاقات! تمت إضافة +5 ماسات لرصيدك 💎', 'success');
                    } catch(e){}
                } else {
                    launchConfetti();
                    showToast('👏 ممتاز! أتقنت جميع بطاقات هذه الحزمة 100%!', 'success');
                }
            }
            nextFlashcard();
        };

        // ===== V23.0: Broken File / Link Reporting System 🚨 =====
        window.openReportModal = function(bookId) {
            const book = appData.books.find(b => b.docId === bookId);
            if (!book) return;
            document.getElementById('reportBookIdHidden').value = bookId;
            document.getElementById('reportBookTitleLabel').innerText = `📄 الملف: ${book.title}`;
            document.getElementById('reportNote').value = '';
            const m = document.getElementById('reportModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closeReportModal = function() {
            const m = document.getElementById('reportModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        window.submitBookReport = async function() {
            const bookId = document.getElementById('reportBookIdHidden').value;
            const reason = document.getElementById('reportReason').value;
            const note = (document.getElementById('reportNote').value || '').trim();
            const book = appData.books.find(b => b.docId === bookId);
            if (!book) return;
            try {
                await addDoc(collection(db, "reports"), {
                    bookId: bookId,
                    bookTitle: book.title || 'ملف غير معروف',
                    grade: gradeNames[book.grade] || book.grade || '',
                    subject: book.subject || '',
                    reason: reason,
                    note: note,
                    studentName: currentLoggedInUser?.name || 'طالب',
                    studentId: currentLoggedInUser?.id || '',
                    date: new Date().toLocaleDateString('ar-EG'),
                    createdAt: Date.now()
                });
                closeReportModal();
                showToast('✅ تم إرسال البلاغ فوراً إلى لوحة أمين المكتبة للمعالجة!', 'success');
            } catch (e) {
                showToast('حدث خطأ في الاتصال أثناء إرسال البلاغ.', 'error');
            }
        };

        window.deleteReport = async function(reportDocId) {
            try {
                await deleteDoc(doc(db, "reports", reportDocId));
                showToast('✅ تم إغلاق البلاغ بنجاح.', 'success');
            } catch (e) {}
        };

        window.renderLibReports = function() {
            const card = document.getElementById('lib-reports-card');
            const emptyBox = document.getElementById('lib-reports-empty');
            const tbody = document.getElementById('lib-reports-table');
            const badge = document.getElementById('lib-reports-count');
            const hBadge = document.getElementById('libHeaderReportsBadge');
            const digestCard = document.getElementById('lib-reports-digest-card');
            const digestIco = document.getElementById('lib-reports-digest-ico');
            const digestPrev = document.getElementById('lib-reports-preview');
            if (!card || !tbody) return;

            const count = Array.isArray(appData.reports) ? appData.reports.length : 0;

            if (hBadge) {
                if (count > 0) { hBadge.innerText = count > 9 ? '9+' : count; hBadge.style.display = 'inline-flex'; }
                else { hBadge.style.display = 'none'; }
            }
            if (digestCard) digestCard.classList.toggle('has-alerts', count > 0);
            if (digestIco) {
                digestIco.innerText = count > 0 ? '🚨' : '✅';
                digestIco.style.background = count > 0 ? 'var(--danger-light)' : 'var(--success-light)';
            }
            if (badge) {
                badge.innerText = count > 0 ? `${count} بلاغ جديد` : '0';
                badge.style.background = count > 0 ? 'var(--danger-light)' : 'var(--success-light)';
                badge.style.color = count > 0 ? 'var(--danger)' : 'var(--success)';
            }
            if (digestPrev) {
                digestPrev.innerText = count > 0
                    ? `آخر بلاغ: ${appData.reports[0].bookTitle || 'ملف'} • ${appData.reports[0].reason || ''}`
                    : 'جميع الملفات والروابط تعمل بسلاسة بدون بلاغات ✨';
            }

            if (count === 0) {
                card.style.display = 'none';
                if (emptyBox) emptyBox.style.display = 'block';
                tbody.innerHTML = '';
                return;
            }
            card.style.display = 'block';
            if (emptyBox) emptyBox.style.display = 'none';
            tbody.innerHTML = appData.reports.map(r => `
                <tr>
                    <td>
                        <b style="color:var(--primary); font-size:14px;">${escapeHtml(r.bookTitle)}</b>
                        <div style="font-size:11px; color:var(--text-muted); font-weight:700;">${escapeHtml(r.grade)} • ${escapeHtml(r.subject)}</div>
                    </td>
                    <td>
                        <span class="badge" style="background:var(--danger); margin-bottom:4px;">${escapeHtml(r.reason)}</span>
                        ${r.note ? `<div style="font-size:12px; font-weight:700; color:var(--text-dark); margin-top:4px;">${escapeHtml(r.note)}</div>` : ''}
                    </td>
                    <td><b style="font-size:13px;">${escapeHtml(r.studentName)}</b></td>
                    <td><span style="font-size:12px; font-weight:800; color:var(--text-muted);">${escapeHtml(r.date || '')}</span></td>
                    <td style="text-align:center;">
                        <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
                            <button class="btn btn-sm btn-outline" style="padding:6px 10px; width:auto;" onclick="downloadOrOpenBook('${r.bookId}', 'preview')" title="فحص الملف">👁️ فحص</button>
                            <button class="btn btn-sm btn-success" style="padding:6px 10px; width:auto;" onclick="deleteReport('${r.docId}')" title="تم الإصلاح">✅ تم</button>
                        </div>
                    </td>
                </tr>
            `).join('');
        };

        // ===== V23.0: PWA Install & Service Worker Manager 📱 =====
        let deferredPwaPrompt = null;

        function isRunningStandalone() {
            return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        }

        function updatePwaInstallButtons() {
            const hide = isRunningStandalone();
            ['login-pwa-btn', 'drawer-pwa-btn'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.style.display = hide ? 'none' : 'inline-flex';
            });
        }

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPwaPrompt = e;
            updatePwaInstallButtons();
        });

        window.addEventListener('appinstalled', () => {
            deferredPwaPrompt = null;
            updatePwaInstallButtons();
            showToast('🎉 تم تثبيت تطبيق نبراس المعرفة على جهازك بنجاح!', 'success');
        });

        window.triggerPwaInstall = async function() {
            if (deferredPwaPrompt) {
                deferredPwaPrompt.prompt();
                const choice = await deferredPwaPrompt.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    showToast('📲 جارٍ تثبيت التطبيق على شاشتك الرئيسية...', 'success');
                }
                deferredPwaPrompt = null;
                return;
            }
            const guideEl = document.getElementById('pwaGuideText');
            const ua = navigator.userAgent || '';
            const isIOS = /iPhone|iPad|iPod/i.test(ua);
            const isLocal = location.protocol !== 'https:' && location.hostname !== 'localhost';

            if (isLocal) {
                guideEl.innerHTML = '⚠️ ميزة تثبيت التطبيق تعمل تلقائياً بمجرد رفع ملفات المنصة (<b>index.html + manifest.json + sw.js + الأيقونات</b>) على رابط <b>Netlify</b> الآمن (HTTPS).';
            } else if (isIOS) {
                guideEl.innerHTML = '<b>لتثبيت التطبيق على آيفون (Safari):</b><br>1. اضغط على زر المشاركة <b>⬆️</b> أسفل الشاشة.<br>2. مرر للأسفل واضغط على <b>"إضافة إلى الشاشة الرئيسية" (Add to Home Screen)</b>.<br>3. اضغط <b>إضافة (Add)</b> وسيعمل معك كتطبيق كامل!';
            } else {
                guideEl.innerHTML = '<b>لتثبيت التطبيق على أندرويد (Chrome):</b><br>1. اضغط على القائمة <b>⋮</b> أعلى المتصفح.<br>2. اختر <b>"تثبيت التطبيق" (Install app)</b> أو <b>"الإضافة إلى الشاشة الرئيسية"</b>.<br>3. سيظهر رمز نبراس المعرفة على شاشة هاتفك فوراً!';
            }
            const m = document.getElementById('pwaGuideModal');
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
        };

        window.closePwaGuideModal = function() {
            const m = document.getElementById('pwaGuideModal');
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 300);
        };

        function registerPwaServiceWorker() {
            if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
                navigator.serviceWorker.register('./sw.js').catch(() => {});
            }
            updatePwaInstallButtons();
        }

        function getActionMenuHtml(id, type, context = '') {
            let editAction = ''; let deleteAction = ''; let downloadAction = '';
            const menuId = `menu-${context}-${id}`;

            if(type === 'user') {
                const targetU = appData.users.find(x => (x.docId || x.id) === id);
                const chatAction = (targetU && targetU.role === 'student')
                    ? `<button onclick="openAdminStudentChat('${escapeHtml(targetU.id)}', '${escapeHtml(targetU.name || targetU.id)}', '${escapeHtml(targetU.grade || '')}'); document.getElementById('admin-live-chat-section')?.scrollIntoView({behavior:'smooth'}); event.stopPropagation();">💬 مراسلة الطالب فوراً</button>`
                    : '';
                const credsAction = (targetU && targetU.role === 'teacher')
                    ? `<button onclick="openTeacherCredsById('${id}'); event.stopPropagation();">🔑 بطاقة دخول المعلم</button>`
                    : '';
                const gemsAction = (targetU && targetU.role === 'student')
                    ? `<button onclick="openGrantGemsModal('${id}'); event.stopPropagation();">💎 منح / تعديل الجواهر</button>`
                    : '';
                editAction = `${credsAction}${chatAction}${gemsAction}<button onclick="openEditUserModal('${id}'); event.stopPropagation();">✏️ تعديل الحساب (جذري)</button>`;
                deleteAction = `<button onclick="deleteUser('${id}'); event.stopPropagation();" class="text-danger">🗑️ حذف وإبادة الحساب</button>`;
            } else if(type === 'ad') {
                editAction = `<button onclick="openEditAdModal('${id}'); event.stopPropagation();">✏️ تحرير محتوى الإعلان</button>`;
                deleteAction = `<button onclick="deleteAd('${id}'); event.stopPropagation();" class="text-danger">🗑️ إيقاف وحذف الإعلان</button>`;
            } else if(type === 'book') {
                downloadAction = `<button onclick="downloadOrOpenBook('${id}', 'download'); event.stopPropagation();">📥 فحص وتنزيل النسخة الأصلية</button>`;
                deleteAction = `<button onclick="deleteBook('${id}'); event.stopPropagation();" class="text-danger">🗑️ تدمير الملف من السيرفرات</button>`;
            } else if(type === 'inquiry') {
                deleteAction = `<button onclick="deleteInquiry('${id}'); event.stopPropagation();" class="text-danger">🗑️ أرشفة وحذف الشكوى (تم المعالجة)</button>`;
            } else if(type === 'quiz') {
                deleteAction = `<button onclick="deleteQuiz('${id}'); event.stopPropagation();" class="text-danger">🗑️ حذف التحدي التفاعلي</button>`;
            } else if(type === 'flashcard') {
                deleteAction = `<button onclick="deleteFlashcardDeck('${id}'); event.stopPropagation();" class="text-danger">🗑️ حذف حزمة البطاقات</button>`;
            }

            return `<div class="action-menu-container"><button class="action-btn" onclick="toggleActionMenu('${menuId}'); event.stopPropagation();" title="إجراءات متقدمة">⋮</button><div id="${menuId}" class="action-dropdown" onclick="event.stopPropagation();">${downloadAction}${editAction}${deleteAction}</div></div>`;
        }

        window.renderLibBooks = function() {
            const queryText = (document.getElementById('libSearchBooks')?.value || '').trim().toLowerCase();
            const gradeFilter = document.getElementById('libFilterBooksGrade')?.value || '';
            const libBooksEl = document.getElementById('lib-books-list');
            if(libBooksEl) {
                const filtered = appData.books.filter(b => {
                    const matchQ = !queryText || (b.title || '').toLowerCase().includes(queryText) || (b.subject || 'مواد عامة ومراجع').toLowerCase().includes(queryText);
                    const matchG = !gradeFilter || b.grade === gradeFilter || (b.grade === 's3' && (gradeFilter === 's3_sci' || gradeFilter === 's3_lit'));
                    return matchQ && matchG;
                });
                libBooksEl.innerHTML = filtered.map((b, i) => {
                        let displayGrade = gradeNames[b.grade] || b.grade;
                        return `<div class="item-card delay-${(i%3)+1}">
                        <div>
                            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                                <h4 style="font-size:18px; font-weight:900; line-height:1.4; margin-bottom:15px; color:var(--primary); padding-left:10px;">${b.title}</h4>
                                ${getActionMenuHtml(b.docId, 'book', 'lib')}
                            </div>
                            <div style="background:var(--bg-color); padding:15px; border-radius:12px; border:1px solid rgba(0,0,0,0.05); margin-bottom:15px;">
                                <p style="font-size:14px; font-weight:800; color:var(--text-muted); margin-bottom:8px;">ينتمي لمادة: <b style="color:var(--text-dark);">${b.subject || 'مواد عامة ومراجع'}</b></p>
                                <p style="font-size:14px; font-weight:800; color:var(--text-muted); margin-bottom:8px;">يستهدف الصف: <span style="color:var(--primary);">${displayGrade}</span></p>
                                <p style="font-size:14px; font-weight:800; color:var(--text-muted); margin:0;">مصنف في قسم: <span style="color:var(--danger);">${categoryNames[b.category || 'books']}</span></p>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center;"><span class="item-date" style="font-size:12px; font-weight:700;">التاريخ: ${b.date || ''}</span><span class="download-counter">📥 ${b.downloads || 0} مرات تنزيل</span></div>
                        </div>
                    </div>`}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">لم يجد محرك البحث أي ملفات مطابقة.</p>';
            }
        };

        window.renderLibQuizzes = function() {
            const queryText = (document.getElementById('libSearchQuizzes')?.value || '').trim().toLowerCase();
            const gradeFilter = document.getElementById('libFilterQuizzesGrade')?.value || '';
            const libQuizzesEl = document.getElementById('lib-quizzes-list');
            if(libQuizzesEl) {
                const filtered = appData.quizzes.filter(q => {
                    const matchQ = !queryText || (q.title || '').toLowerCase().includes(queryText) || (q.subject || 'تحديات واختبارات عامة').toLowerCase().includes(queryText);
                    const matchG = !gradeFilter || q.grade === gradeFilter || (q.grade === 's3' && (gradeFilter === 's3_sci' || gradeFilter === 's3_lit'));
                    return matchQ && matchG;
                });
                libQuizzesEl.innerHTML = filtered.map((q, i) => {
                        let displayGrade = gradeNames[q.grade] || q.grade;
                        return `<div class="item-card delay-${(i%3)+1}" style="border-right-color:var(--pink);">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <h4 style="font-size:18px; font-weight:900; line-height:1.4; margin-bottom:15px; color:var(--pink); padding-left:10px;">${q.title}</h4>
                            ${getActionMenuHtml(q.docId, 'quiz', 'lib')}
                        </div>
                        <div style="background:var(--pink-light); padding:15px; border-radius:12px; border:1px solid rgba(236,72,153,0.1); margin-bottom:15px;">
                            <p style="font-size:14px; font-weight:800; color:var(--text-dark); margin-bottom:6px;">الصف: <span style="color:var(--primary);">${displayGrade}</span></p>
                            <p style="font-size:14px; font-weight:800; color:var(--text-dark); margin-bottom:6px;">المادة: <b>${escapeHtml(q.subject || 'تحديات واختبارات عامة')}</b></p>
                            <p style="font-size:13px; font-weight:800; color:var(--pink); margin:0;">📝 ${normalizeQuizQuestions(q).length} أسئلة • ${Number(q.timeLimit) > 0 ? ('⏱️ ' + q.timeLimit + ' د') : '⏱️ مفتوح'}</p>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center;"><span class="item-date" style="font-size:12px; font-weight:700;">${q.date || ''}</span></div>
                    </div>`}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">لم يجد محرك البحث أي اختبار مطابق.</p>';
            }
        };
        
        window.renderLibSubjects = function() {
            const qText = (document.getElementById('libSearchSubjects')?.value || '').trim().toLowerCase();
            const gradeFilter = document.getElementById('libFilterSubjectsGrade')?.value || '';
            const libSubjectsEl = document.getElementById('lib-subjects-list');
            if(libSubjectsEl) {
                const filtered = appData.subjects.filter(s => {
                    const matchQ = !qText || (s.name || '').toLowerCase().includes(qText);
                    const matchG = !gradeFilter || s.grade === gradeFilter;
                    return matchQ && matchG;
                });
                libSubjectsEl.innerHTML = filtered.map((s, i) => {
                        let displayGrade = gradeNames[s.grade] || s.grade;
                        return `<div class="item-card delay-${(i%3)+1}" style="border-right-color:var(--purple);">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                            <h4 style="font-size:20px; font-weight:900; color:var(--purple);">${s.name}</h4>
                            <button onclick="deleteSubject('${s.docId}')" class="action-btn text-danger" title="حذف المادة من الهيكلة">🗑️</button>
                        </div>
                        <p style="font-size:14px; font-weight:800; color:var(--text-muted); background:rgba(139,92,246,0.05); padding:10px 15px; border-radius:10px; display:inline-block;">مخصصة لطلاب: <b style="color:var(--primary);">${displayGrade}</b></p>
                    </div>`}).join('') || '<p style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--card-bg); border-radius:20px; box-shadow:var(--card-shadow); font-weight:bold; font-size:18px;">لم تقم بتأسيس أي مواد يدوياً. المواد التي استنتجها النظام آلياً لا تظهر هنا لحمايتها.</p>';
            }
        };

        function updateUI() {
            const sStudents = document.getElementById('stat-students');
            if (sStudents) { sStudents.innerText = appData.users.filter(u => u.role === 'student').length; }
            const sAds = document.getElementById('stat-ads'); if(sAds) sAds.innerText = appData.announcements.length;
            const sBooks = document.getElementById('stat-books'); if(sBooks) sBooks.innerText = appData.books.length;
            
            const libStatBooks = document.getElementById('lib-stat-books'); if(libStatBooks) libStatBooks.innerText = appData.books.length;
            const libStatQuizzes = document.getElementById('lib-stat-quizzes'); if(libStatQuizzes) libStatQuizzes.innerText = appData.quizzes.length;
            const libStatFlashcards = document.getElementById('lib-stat-flashcards'); if(libStatFlashcards) libStatFlashcards.innerText = appData.flashcards.length;
            const libStatSubjects = document.getElementById('lib-stat-subjects');
            if(libStatSubjects) {
                let totalSet = new Set();
                appData.subjects.forEach(s => { if(s.name) totalSet.add(s.name.trim()); });
                appData.books.forEach(b => { if(b.subject) totalSet.add(b.subject.trim()); });
                libStatSubjects.innerText = totalSet.size;
            }

            document.getElementById('users-table-body').innerHTML = appData.users.map(u => {
                const uDocId = u.docId || u.id;
                let roleBadge = '';
                if(u.role === 'admin') roleBadge = `<span class="badge" style="background:linear-gradient(135deg, #1e1b4b, #312e81); font-size:13px; padding:8px 14px; box-shadow:0 4px 10px rgba(0,0,0,0.2);">المدير العام 👑</span>`;
                else if(u.role === 'ads' || u.role === 'ads_manager') roleBadge = `<span class="badge" style="background:var(--danger); font-size:13px; padding:8px 14px;">مسؤول إعلانات 📢</span>`;
                else if(u.role === 'lib' || u.role === 'lib_manager') roleBadge = `<span class="badge" style="background:var(--success); font-size:13px; padding:8px 14px;">أمين مكتبة 📚</span>`;
                else if(u.role === 'teacher') roleBadge = `<span class="badge" style="background:linear-gradient(135deg, #0f766e, #0284c7); font-size:13px; padding:8px 14px;">معلم 👨‍🏫 (${escapeHtml(u.subject || 'مادة')}${u.grade ? ' • ' + escapeHtml(u.grade) : ''})</span>`;
                else roleBadge = `<span class="badge" style="background:var(--card-bg); color:var(--primary); font-size:13px; padding:8px 14px; border:2px solid var(--primary); box-shadow:none;">طالب (${u.grade || ''}) 🎓</span>`;
                
                const rowRoleKey = u.role === 'student' ? 'student' : (u.role === 'teacher' ? 'teacher' : 'staff');
                return `<tr data-role="${rowRoleKey}" style="background:var(--card-bg);">
                    <td><b style="font-size:15.5px; font-weight:800;">${u.name}</b></td>
                    <td><code style="background:var(--bg-color); padding:8px 12px; border-radius:8px; color:var(--primary-dark); font-weight:900; border:1px solid var(--border-color); font-size:15px;">${u.id}</code></td>
                    <td><span style="background:var(--danger-light); color:var(--danger); font-weight:900; padding:8px 12px; border-radius:8px; font-family:monospace; border:1px dashed ${isHashedPassword(u.pass) ? 'var(--success)' : 'var(--danger)'}; font-size:${isHashedPassword(u.pass) ? '12px' : '15px'}; color:${isHashedPassword(u.pass) ? 'var(--success)' : 'inherit'};">${isHashedPassword(u.pass) ? '🔒 مشفّرة (SHA-256)' : escapeHtml(u.pass || '')}</span></td>
                    <td>${roleBadge}</td>
                    <td><b style="color:var(--secondary); font-size:18px; text-shadow:0 1px 3px rgba(245,158,11,0.3);">${u.points || 0} 💎</b></td>
                    <td style="text-align:center;">${u.role !== 'admin' ? getActionMenuHtml(uDocId, 'user', 'admin') : '<span style="color:var(--text-muted); font-size:13px; font-weight:900;">محمي 🔒</span>'}</td>
                </tr>`}).join('');
            filterAdminUsersTable();

            updateStudentAdsBadges();
            const studentAdsEl = document.getElementById('student-ads-list');
            if (studentAdsEl && !document.getElementById('studentAdsModal')?.classList.contains('active')) {
                studentAdsEl.innerHTML = appData.announcements.map((a, i) => `
                    <div class="stu-ad-item delay-${(i%3)+1}">
                        <div class="stu-ad-top">
                            <h4 class="stu-ad-title">📣 ${escapeHtml(a.title || 'تعميم هام')}</h4>
                            <span class="stu-ad-date">${escapeHtml(a.date || '')}</span>
                        </div>
                        <p class="stu-ad-body">${escapeHtml(a.content || '')}</p>
                    </div>
                `).join('') || '<p style="text-align:center; padding:28px; color:var(--text-muted); font-weight:700; font-size:14px;">لا توجد إعلانات جديدة حالياً ✨</p>';
            }

            const adminAdsTable = document.getElementById('admin-ads-table');
            if (adminAdsTable) { adminAdsTable.innerHTML = appData.announcements.map(a => `<tr><td style="font-weight:900; color:var(--secondary-dark); font-size:16px;">${a.title}</td><td><span style="background:var(--bg-color); padding:6px 12px; border-radius:8px; font-size:13px; font-weight:800; border:1px solid var(--border-color);">${a.date || ''}</span></td><td style="text-align:center;">${getActionMenuHtml(a.docId, 'ad', 'admin')}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center; color:var(--text-muted); padding:30px; font-weight:bold; font-size:16px;">الساحة الإعلانية فارغة حالياً</td></tr>'; }
            
            const adminInquiriesTable = document.getElementById('admin-inquiries-table');
            if(adminInquiriesTable) { adminInquiriesTable.innerHTML = appData.inquiries.map(i => `<tr><td><b style="color:var(--danger); font-size:16px;">${i.studentName}</b></td><td><code style="background:var(--bg-color); padding:6px 10px; border-radius:6px; font-weight:800;">${i.studentId}</code></td><td><p style="margin:0; font-size:14px; max-width:250px; word-wrap:break-word; font-weight:700; line-height:1.6; background:var(--danger-light); padding:15px; border-radius:12px; border-right:4px solid var(--danger); box-shadow:0 2px 5px rgba(239,68,68,0.1);">${i.text}</p></td><td><span style="font-size:12px; font-weight:800; color:var(--text-muted);">${i.date || ''}</span></td><td style="text-align:center;">${getActionMenuHtml(i.docId, 'inquiry', 'admin')}</td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:40px; font-weight:bold; font-size:16px;">صندوق الشكاوى نظيف وفارغ تماماً ✨</td></tr>'; }

            const managerAdsEl = document.getElementById('manager-ads-table');
            if (managerAdsEl) { managerAdsEl.innerHTML = appData.announcements.map(a => `<tr><td><b style="font-size:18px; color:var(--primary); font-weight:900;">${a.title || 'بدون عنوان'}</b></td><td><span style="font-size:14px; color:var(--text-muted); font-weight:700; background:var(--bg-color); padding:10px 15px; border-radius:12px; display:inline-block; border:1px solid var(--border-color);">${(a.content || '').substring(0, 45)}...</span></td><td><span style="font-weight:800; font-size:13px; color:var(--text-dark);">${a.date || ''}</span></td><td style="text-align:center;">${getActionMenuHtml(a.docId, 'ad', 'manager')}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center; color:var(--text-muted); font-weight:bold; padding:40px; font-size:16px;">لم تقم ببث أي إعلان على مستوى المنصة حتى الآن.</td></tr>'; }

            const adminBooksTable = document.getElementById('admin-books-table');
            if(adminBooksTable) {
                 adminBooksTable.innerHTML = appData.books.map(b => {
                    let displayGrade = gradeNames[b.grade] || b.grade;
                    return `<tr>
                    <td><b style="font-size:16px; color:var(--primary); line-height:1.5; display:block; margin-bottom:8px; font-weight:900;">${b.title}</b><span class="download-counter" style="margin:0; font-size:11px;">تنزيلات فعلية: ${b.downloads || 0}</span></td>
                    <td style="font-weight:900; font-size:15px;">${b.subject || '<span style="color:var(--danger); background:var(--danger-light); padding:4px 8px; border-radius:6px;">بدون مادة</span>'}</td>
                    <td style="font-weight:800; color:var(--text-muted); font-size:15px;">${displayGrade}</td>
                    <td><span class="badge" style="background:var(--purple); box-shadow:0 4px 10px rgba(139,92,246,0.3); font-size:13px; padding:8px 14px;">${categoryNames[b.category || 'books']}</span></td>
                    <td style="text-align:center;">${getActionMenuHtml(b.docId, 'book', 'admin')}</td>
                </tr>`}).join('') || '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:40px; font-weight:bold; font-size:16px;">مستودع المكتبة الرئيسي خالي من المقررات!</td></tr>';
                filterAdminBooksTable();
            }

            if(document.getElementById('lib-dashboard')?.style.display === 'block') {
                renderLibBooks();
                renderLibQuizzes();
                renderLibFlashcards();
                renderLibSubjects();
                renderLibReports();
            }
            if (currentLoggedInUser && currentLoggedInUser.role === 'teacher') {
                if (typeof window.refreshTeacherDataViews === 'function') window.refreshTeacherDataViews();
            }
        }


// ===== Modular Exports for Feature Modules =====
export {
    db,
    appData,
    currentLoggedInUser,
    gradeNames,
    reverseGradeNames,
    escapeHtml,
    formatCompactPoints,
    normalizeQuizQuestions,
    playGentleChime,
    triggerPushNotification,
    ensureDefaultData,
    loginUserSession,
    registerPwaServiceWorker,
    startRealtimeListeners,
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
    where,
    orderBy,
    increment,
    serverTimestamp,
    arrayUnion,
    arrayRemove
};
