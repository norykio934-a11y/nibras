// Nibras Al-Maarefah — HD Shareable Achievement Certificates Module
import {
    appData,
    currentLoggedInUser,
    escapeHtml,
    formatCompactPoints
} from './core.js';

        // =========================================================================
        // V31: HD Achievement Certificates Engine (شهادات التفوق التلقائية - WhatsApp Ready)
        // =========================================================================
        let certActiveMode = 'rank';       // 'rank' | 'quiz' | 'streak'
        let certActiveTheme = 'royal-dark'; // 'royal-dark' | 'nibras-blue' | 'classic-ivory'
        let certActiveRatio = 'status';     // 'status' (1080x1350) | 'diploma' (1400x980)
        let certSelectedQuizId = '';
        let certLastDataUrl = '';
        let certCachedLogoImg = null;

        function getCertHistoryStorageKey() {
            const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
            return 'nibras_cert_quiz_history_' + uid;
        }

        function loadQuizCertHistory() {
            try {
                const raw = localStorage.getItem(getCertHistoryStorageKey());
                const parsed = raw ? JSON.parse(raw) : {};
                return (parsed && typeof parsed === 'object') ? parsed : {};
            } catch (e) {
                return {};
            }
        }

        function recordLatestQuizCertificateData(entry) {
            if (!entry || !entry.quizId) return;
            try {
                const hist = loadQuizCertHistory();
                hist[entry.quizId] = entry;
                hist.__latestId = entry.quizId;
                localStorage.setItem(getCertHistoryStorageKey(), JSON.stringify(hist));
            } catch (e) {}
        }

        function getStudentGradeRankInfo() {
            if (!currentLoggedInUser) return { rank: 1, total: 1 };
            const myGrade = currentLoggedInUser.grade || '';
            const classmates = (appData.users || [])
                .filter(u => u.role === 'student' && u.grade === myGrade)
                .sort((a, b) => (b.points || 0) - (a.points || 0));
            const idx = classmates.findIndex(u => u.id === currentLoggedInUser.id);
            return {
                rank: idx >= 0 ? (idx + 1) : 1,
                total: Math.max(1, classmates.length)
            };
        }

        function loadEmbeddedNibrasLogo() {
            return new Promise((resolve) => {
                if (certCachedLogoImg && certCachedLogoImg.complete) {
                    resolve(certCachedLogoImg);
                    return;
                }
                const src = window.__NIBRAS_LOGO_URI__ || './icon-192.png';
                const img = new Image();
                img.onload = () => { certCachedLogoImg = img; resolve(img); };
                img.onerror = () => resolve(null);
                img.src = src;
            });
        }

        function drawRoundedRectPath(ctx, x, y, w, h, r) {
            const rad = Math.min(r, w / 2, h / 2);
            ctx.beginPath();
            ctx.moveTo(x + rad, y);
            ctx.lineTo(x + w - rad, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
            ctx.lineTo(x + w, y + h - rad);
            ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
            ctx.lineTo(x + rad, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
            ctx.lineTo(x, y + rad);
            ctx.quadraticCurveTo(x, y, x + rad, y);
            ctx.closePath();
        }

        function wrapCanvasArabicText(ctx, text, maxWidth, maxLines) {
            const words = String(text || '').trim().split(/\s+/);
            const lines = [];
            let line = '';
            for (let i = 0; i < words.length; i++) {
                const test = line ? (line + ' ' + words[i]) : words[i];
                if (ctx.measureText(test).width > maxWidth && line) {
                    lines.push(line);
                    line = words[i];
                    if (lines.length >= maxLines - 1) break;
                } else {
                    line = test;
                }
            }
            if (line) lines.push(line);
            return lines.slice(0, maxLines);
        }

        function populateCertificateQuizPicker(preferredQuizId) {
            const wrap = document.getElementById('certQuizPickerWrap');
            const sel = document.getElementById('certQuizSelect');
            if (!wrap || !sel) return;

            const hist = loadQuizCertHistory();
            const completedIds = (currentLoggedInUser && Array.isArray(currentLoggedInUser.completedQuizzes))
                ? currentLoggedInUser.completedQuizzes
                : [];
            const seen = new Set();
            const items = [];

            // Add quizzes with detailed scores first
            Object.keys(hist).forEach(k => {
                if (k === '__latestId') return;
                const entry = hist[k];
                if (entry && entry.quizId && !seen.has(entry.quizId)) {
                    seen.add(entry.quizId);
                    items.push(entry);
                }
            });

            // Add any other completed quizzes from Firestore user profile
            completedIds.forEach(qid => {
                if (seen.has(qid)) return;
                const qObj = (appData.quizzes || []).find(q => q.docId === qid);
                if (qObj) {
                    seen.add(qid);
                    items.push({
                        quizId: qid,
                        title: qObj.title || 'اختبار تفاعلي',
                        subject: qObj.subject || 'مقرر دراسي',
                        correct: null,
                        total: null,
                        percent: null,
                        earnedGems: null,
                        date: ''
                    });
                }
            });

            if (certActiveMode === 'quiz' && items.length > 0) {
                wrap.classList.add('visible');
                sel.innerHTML = items.map(it => {
                    const scoreSuffix = (it.percent !== null && it.percent !== undefined) ? (' (' + it.percent + '%)') : '';
                    return '<option value="' + escapeHtml(it.quizId) + '">' + escapeHtml(it.title + ' — ' + it.subject + scoreSuffix) + '</option>';
                }).join('');
                const pick = preferredQuizId && seen.has(preferredQuizId)
                    ? preferredQuizId
                    : (hist.__latestId && seen.has(hist.__latestId) ? hist.__latestId : items[0].quizId);
                certSelectedQuizId = pick;
                sel.value = pick;
            } else {
                wrap.classList.remove('visible');
                certSelectedQuizId = preferredQuizId || hist.__latestId || '';
            }
        }

        function getSelectedQuizCertDetails() {
            const hist = loadQuizCertHistory();
            if (certSelectedQuizId && hist[certSelectedQuizId]) return hist[certSelectedQuizId];
            if (certSelectedQuizId) {
                const qObj = (appData.quizzes || []).find(q => q.docId === certSelectedQuizId);
                if (qObj) {
                    return {
                        quizId: certSelectedQuizId,
                        title: qObj.title || 'اختبار تفاعلي',
                        subject: qObj.subject || 'مقرر دراسي',
                        correct: null,
                        total: null,
                        percent: null,
                        earnedGems: null
                    };
                }
            }
            if (hist.__latestId && hist[hist.__latestId]) return hist[hist.__latestId];
            return null;
        }

        async function renderAchievementCertificateCanvas() {
            const canvas = document.getElementById('certRenderCanvas');
            const previewImg = document.getElementById('certPreviewImg');
            if (!canvas || !previewImg || !currentLoggedInUser) return;

            if (document.fonts && document.fonts.ready) {
                try { await document.fonts.ready; } catch (e) {}
            }
            const logoImg = await loadEmbeddedNibrasLogo();

            const isStatus = (certActiveRatio === 'status');
            const W = isStatus ? 1080 : 1400;
            const H = isStatus ? 1350 : 980;
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext('2d');
            ctx.direction = 'rtl';

            // Palette by Theme
            const themes = {
                'royal-dark': {
                    bg1: '#050a18', bg2: '#0f1b36', bg3: '#181332',
                    glow: 'rgba(251, 191, 36, 0.16)',
                    gold1: '#fef08a', gold2: '#f59e0b', gold3: '#b45309',
                    textMain: '#f8fafc', textSub: '#cbd5e1', textMuted: '#94a3b8',
                    cardBg: 'rgba(255, 255, 255, 0.06)', cardBorder: 'rgba(251, 191, 36, 0.34)',
                    pillBg: 'rgba(251, 191, 36, 0.16)', pillText: '#fde047',
                    accent: '#fbbf24'
                },
                'nibras-blue': {
                    bg1: '#04122b', bg2: '#0b2a5b', bg3: '#071f42',
                    glow: 'rgba(56, 189, 248, 0.2)',
                    gold1: '#7dd3fc', gold2: '#38bdf8', gold3: '#2563eb',
                    textMain: '#ffffff', textSub: '#dbeafe', textMuted: '#93c5fd',
                    cardBg: 'rgba(15, 23, 42, 0.42)', cardBorder: 'rgba(56, 189, 248, 0.4)',
                    pillBg: 'rgba(56, 189, 248, 0.18)', pillText: '#7dd3fc',
                    accent: '#38bdf8'
                },
                'classic-ivory': {
                    bg1: '#fffdf7', bg2: '#f7efe0', bg3: '#efe3ca',
                    glow: 'rgba(217, 119, 6, 0.12)',
                    gold1: '#d97706', gold2: '#b45309', gold3: '#92400e',
                    textMain: '#0f172a', textSub: '#334155', textMuted: '#64748b',
                    cardBg: 'rgba(255, 255, 255, 0.8)', cardBorder: 'rgba(180, 83, 9, 0.32)',
                    pillBg: 'rgba(217, 119, 6, 0.13)', pillText: '#92400e',
                    accent: '#b45309'
                }
            };
            const T = themes[certActiveTheme] || themes['royal-dark'];

            // 1. Rich Background Gradient
            const bgGrad = ctx.createLinearGradient(0, 0, W, H);
            bgGrad.addColorStop(0, T.bg1);
            bgGrad.addColorStop(0.55, T.bg2);
            bgGrad.addColorStop(1, T.bg3);
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            // Subtle geometric dot pattern
            ctx.save();
            ctx.fillStyle = certActiveTheme === 'classic-ivory' ? 'rgba(180,83,9,0.06)' : 'rgba(255,255,255,0.04)';
            for (let gx = 40; gx < W; gx += 48) {
                for (let gy = 40; gy < H; gy += 48) {
                    ctx.beginPath();
                    ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();

            // Center-top radial spotlight
            const radGrad = ctx.createRadialGradient(W / 2, isStatus ? 260 : 210, 20, W / 2, isStatus ? 260 : 210, W * 0.58);
            radGrad.addColorStop(0, T.glow);
            radGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = radGrad;
            ctx.fillRect(0, 0, W, H);

            // 2. Luxury Double Border & Corner Ornaments
            const goldGrad = ctx.createLinearGradient(0, 0, W, H);
            goldGrad.addColorStop(0, T.gold1);
            goldGrad.addColorStop(0.5, T.gold2);
            goldGrad.addColorStop(1, T.gold3);

            ctx.save();
            drawRoundedRectPath(ctx, 34, 34, W - 68, H - 68, 28);
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = 5;
            ctx.stroke();

            drawRoundedRectPath(ctx, 50, 50, W - 100, H - 100, 20);
            ctx.strokeStyle = T.cardBorder;
            ctx.lineWidth = 2;
            ctx.stroke();

            // Corner L-ornaments
            const corners = [
                [66, 66, 1, 1],
                [W - 66, 66, -1, 1],
                [66, H - 66, 1, -1],
                [W - 66, H - 66, -1, -1]
            ];
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = 4;
            corners.forEach(([cx, cy, dx, dy]) => {
                ctx.beginPath();
                ctx.moveTo(cx, cy + dy * 38);
                ctx.lineTo(cx, cy);
                ctx.lineTo(cx + dx * 38, cy);
                ctx.stroke();
            });
            ctx.restore();

            // 3. Header Crest & Platform Logo
            const logoY = isStatus ? 132 : 114;
            const logoR = isStatus ? 52 : 44;

            ctx.save();
            ctx.beginPath();
            ctx.arc(W / 2, logoY, logoR + 7, 0, Math.PI * 2);
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            if (logoImg) {
                ctx.beginPath();
                ctx.arc(W / 2, logoY, logoR, 0, Math.PI * 2);
                ctx.closePath();
                ctx.clip();
                ctx.drawImage(logoImg, W / 2 - logoR, logoY - logoR, logoR * 2, logoR * 2);
            } else {
                ctx.fillStyle = T.accent;
                ctx.beginPath();
                ctx.arc(W / 2, logoY, logoR, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            ctx.font = '800 ' + (isStatus ? 26 : 24) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.accent;
            ctx.fillText('منصة نبراس المعرفة التعليمية', W / 2, logoY + logoR + 34);

            // Prepare dynamic copy according to mode
            const u = currentLoggedInUser;
            const stuName = u.name || 'طالب متميز';
            const stuGrade = u.grade || 'طالب في نبراس المعرفة';
            const stuTitle = u.activeTitle || '⭐ نجم نبراس المعرفة';
            const stuPoints = Number(u.points || 0);
            const stuStreak = Math.max(1, Number(u.streak) || 1);
            const completedCount = Array.isArray(u.completedQuizzes) ? u.completedQuizzes.length : 0;
            const rankInfo = getStudentGradeRankInfo();

            let mainHeading = 'شهادة تفوّق وتميّز أكاديمي';
            let subtitleLine = 'تُمنح هذه الشهادة تقديراً للجهد المتميز والتقدم المستمر للطالب / الطالبة:';
            let achievementLine = 'لأدائه المتألق وتحقيقه المركز #' + rankInfo.rank + ' في ' + stuGrade;
            let statCards = [
                { icon: '🏆', label: 'الترتيب بالصف', val: '#' + rankInfo.rank + ' من ' + rankInfo.total },
                { icon: '💎', label: 'رصيد الجواهر', val: formatCompactPoints(stuPoints) },
                { icon: '🔥', label: 'الالتزام اليومي', val: stuStreak + ' يوم' }
            ];

            if (certActiveMode === 'quiz') {
                const qd = getSelectedQuizCertDetails();
                if (qd) {
                    const isPerfect = qd.percent === 100;
                    mainHeading = isPerfect ? 'شهادة امتياز وعلامة كاملة' : 'شهادة تفوّق في اختبار تفاعلي';
                    subtitleLine = 'تشهد منصة نبراس المعرفة بنجاح وتميّز الطالب / الطالبة:';
                    achievementLine = 'في اختبار: «' + qd.title + '» — مادة ' + qd.subject;
                    statCards = [
                        { icon: '🎯', label: 'الدرجة المحققة', val: (qd.correct !== null && qd.total) ? (qd.correct + ' / ' + qd.total) : 'مكتمل ✅' },
                        { icon: '📊', label: 'نسبة النجاح', val: (qd.percent !== null && qd.percent !== undefined) ? (qd.percent + '%') : 'ممتاز' },
                        { icon: '💎', label: 'المكافأة المكتسبة', val: (qd.earnedGems !== null && qd.earnedGems !== undefined) ? ('+' + qd.earnedGems + ' 💎') : formatCompactPoints(stuPoints) }
                    ];
                } else {
                    mainHeading = 'شهادة إنجاز في ساحة التحديات';
                    subtitleLine = 'تُمنح هذه الشهادة تقديراً لإنجاز الاختبارات التفاعلية للطالب / الطالبة:';
                    achievementLine = 'بإتمام ' + completedCount + ' اختباراً تفاعلياً في ' + stuGrade;
                    statCards = [
                        { icon: '✅', label: 'الاختبارات المنجزة', val: String(completedCount) },
                        { icon: '💎', label: 'رصيد الجواهر', val: formatCompactPoints(stuPoints) },
                        { icon: '🏆', label: 'الترتيب بالصف', val: '#' + rankInfo.rank }
                    ];
                }
            } else if (certActiveMode === 'streak') {
                mainHeading = 'وسام المثابرة والالتزام اليومي';
                subtitleLine = 'تقديراً للانضباط الدراسي والاستمرارية الرائعة للطالب / الطالبة:';
                achievementLine = 'لمحافظته على سلسلة التزام متواصلة لمدة ' + stuStreak + ' يوم دراسي في ' + stuGrade;
                statCards = [
                    { icon: '🔥', label: 'أيام الالتزام', val: stuStreak + ' يوم متتالي' },
                    { icon: '✅', label: 'اختبارات مكتملة', val: String(completedCount) },
                    { icon: '💎', label: 'مجموع الجواهر', val: formatCompactPoints(stuPoints) }
                ];
            }

            // 4. Main Certificate Heading
            const headY = isStatus ? 290 : 244;
            ctx.font = '900 ' + (isStatus ? 56 : 54) + 'px Tajawal, sans-serif';
            ctx.fillStyle = goldGrad;
            ctx.fillText(mainHeading, W / 2, headY);

            // Ornamental divider line
            const divY = headY + (isStatus ? 46 : 40);
            ctx.save();
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(W / 2 - 220, divY);
            ctx.lineTo(W / 2 - 26, divY);
            ctx.moveTo(W / 2 + 26, divY);
            ctx.lineTo(W / 2 + 220, divY);
            ctx.stroke();
            ctx.fillStyle = T.accent;
            ctx.beginPath();
            ctx.arc(W / 2, divY, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // 5. Subtitle + Student Name + Equipped Title Pill
            const subY = divY + (isStatus ? 52 : 42);
            ctx.font = '700 ' + (isStatus ? 26 : 24) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.textSub;
            ctx.fillText(subtitleLine, W / 2, subY);

            const nameY = subY + (isStatus ? 82 : 68);
            const nameFontSize = stuName.length > 24 ? (isStatus ? 46 : 44) : (isStatus ? 58 : 54);
            ctx.font = '900 ' + nameFontSize + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.textMain;
            ctx.fillText(stuName, W / 2, nameY);

            // Equipped title + grade pill
            const pillY = nameY + (isStatus ? 64 : 52);
            const pillText = stuTitle + '  •  ' + stuGrade;
            ctx.font = '800 ' + (isStatus ? 24 : 22) + 'px Tajawal, sans-serif';
            const pillW = Math.min(W - 180, ctx.measureText(pillText).width + 64);
            const pillH = 50;
            ctx.save();
            drawRoundedRectPath(ctx, W / 2 - pillW / 2, pillY - pillH / 2, pillW, pillH, 25);
            ctx.fillStyle = T.pillBg;
            ctx.fill();
            ctx.strokeStyle = T.cardBorder;
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.fillStyle = T.pillText;
            ctx.fillText(pillText, W / 2, pillY + 2);
            ctx.restore();

            // 6. Achievement Description (wrapped cleanly)
            const descStartY = pillY + (isStatus ? 76 : 56);
            ctx.font = '700 ' + (isStatus ? 28 : 26) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.textSub;
            const descLines = wrapCanvasArabicText(ctx, achievementLine, W - 200, 2);
            descLines.forEach((ln, idx) => {
                ctx.fillText(ln, W / 2, descStartY + idx * 42);
            });

            // 7. Three Glassmorphic Stat Cards
            const cardsY = descStartY + (descLines.length > 1 ? 105 : 75);
            const cardGap = 20;
            const cardsAreaW = W - (isStatus ? 160 : 240);
            const cardW = (cardsAreaW - cardGap * 2) / 3;
            const cardH = isStatus ? 165 : 138;
            const startX = (W - cardsAreaW) / 2;

            statCards.forEach((sc, idx) => {
                const cx = startX + idx * (cardW + cardGap);
                ctx.save();
                drawRoundedRectPath(ctx, cx, cardsY, cardW, cardH, 20);
                ctx.fillStyle = T.cardBg;
                ctx.fill();
                ctx.strokeStyle = T.cardBorder;
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.font = (isStatus ? 36 : 30) + 'px sans-serif';
                ctx.fillText(sc.icon, cx + cardW / 2, cardsY + (isStatus ? 42 : 34));

                ctx.font = '900 ' + (isStatus ? 32 : 28) + 'px Tajawal, sans-serif';
                ctx.fillStyle = T.textMain;
                ctx.fillText(sc.val, cx + cardW / 2, cardsY + (isStatus ? 98 : 80));

                ctx.font = '700 ' + (isStatus ? 20 : 18) + 'px Tajawal, sans-serif';
                ctx.fillStyle = T.textMuted;
                ctx.fillText(sc.label, cx + cardW / 2, cardsY + (isStatus ? 136 : 114));
                ctx.restore();
            });

            // 8. Official Seal + Verification Code + Date Footer
            const footerBaseY = H - (isStatus ? 165 : 132);
            const todayAr = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
            const verifyCode = 'NB-' + String(u.id || '2026').slice(0, 6).toUpperCase() + '-' + String(Date.now()).slice(-4);

            // Golden Circular Official Seal (left side)
            const sealX = isStatus ? 195 : 230;
            const sealY = footerBaseY;
            const sealR = isStatus ? 64 : 56;
            ctx.save();
            ctx.beginPath();
            ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2);
            ctx.fillStyle = T.pillBg;
            ctx.fill();
            ctx.strokeStyle = goldGrad;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(sealX, sealY, sealR - 9, 0, Math.PI * 2);
            ctx.setLineDash([5, 4]);
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = T.accent;
            ctx.font = '900 ' + (isStatus ? 19 : 17) + 'px Tajawal, sans-serif';
            ctx.fillText('معتمد رسمياً', sealX, sealY - 12);
            ctx.font = '800 ' + (isStatus ? 17 : 15) + 'px Tajawal, sans-serif';
            ctx.fillText('نبراس المعرفة', sealX, sealY + 13);
            ctx.restore();

            // Right side signature & date
            ctx.save();
            ctx.textAlign = 'right';
            const sigX = W - (isStatus ? 115 : 140);
            ctx.font = '800 ' + (isStatus ? 23 : 21) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.textMain;
            ctx.fillText('إدارة منصة نبراس المعرفة', sigX, footerBaseY - 22);
            ctx.font = '700 ' + (isStatus ? 20 : 18) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.textMuted;
            ctx.fillText('تاريخ الإصدار: ' + todayAr, sigX, footerBaseY + 12);
            ctx.font = '700 ' + (isStatus ? 17 : 16) + 'px monospace';
            ctx.fillText('ID: ' + verifyCode, sigX, footerBaseY + 42);
            ctx.restore();

            // Bottom viral website bar
            ctx.save();
            ctx.textAlign = 'center';
            ctx.font = '800 ' + (isStatus ? 21 : 19) + 'px Tajawal, sans-serif';
            ctx.fillStyle = T.accent;
            const certHost = (window.location.protocol === 'http:' || window.location.protocol === 'https:') ? window.location.host : 'nibras-almaarefa.netlify.app';
            ctx.fillText(certHost + '  •  تعلّم، نافس، وتفوّق', W / 2, H - 72);
            ctx.restore();

            certLastDataUrl = canvas.toDataURL('image/png', 1.0);
            previewImg.src = certLastDataUrl;
        }

        window.openCertificateModal = function(mode, quizId) {
            if (!currentLoggedInUser) return;
            certActiveMode = mode || 'rank';
            populateCertificateQuizPicker(quizId || '');
            syncCertificateModalButtons();
            const m = document.getElementById('certificateModal');
            if (!m) return;
            m.style.display = 'flex';
            setTimeout(() => m.classList.add('active'), 10);
            renderAchievementCertificateCanvas();
        };

        window.closeCertificateModal = function() {
            const m = document.getElementById('certificateModal');
            if (!m) return;
            m.classList.remove('active');
            setTimeout(() => m.style.display = 'none', 260);
        };

        function syncCertificateModalButtons() {
            document.getElementById('certModeRankBtn')?.classList.toggle('active', certActiveMode === 'rank');
            document.getElementById('certModeQuizBtn')?.classList.toggle('active', certActiveMode === 'quiz');
            document.getElementById('certModeStreakBtn')?.classList.toggle('active', certActiveMode === 'streak');

            document.getElementById('certThemeDark')?.classList.toggle('active', certActiveTheme === 'royal-dark');
            document.getElementById('certThemeBlue')?.classList.toggle('active', certActiveTheme === 'nibras-blue');
            document.getElementById('certThemeLight')?.classList.toggle('active', certActiveTheme === 'classic-ivory');

            document.getElementById('certRatioStatus')?.classList.toggle('active', certActiveRatio === 'status');
            document.getElementById('certRatioDiploma')?.classList.toggle('active', certActiveRatio === 'diploma');
        }

        window.setCertificateMode = function(mode) {
            certActiveMode = mode;
            populateCertificateQuizPicker(certSelectedQuizId);
            syncCertificateModalButtons();
            renderAchievementCertificateCanvas();
        };

        window.onCertificateQuizChange = function(qid) {
            certSelectedQuizId = qid;
            renderAchievementCertificateCanvas();
        };

        window.setCertificateTheme = function(theme) {
            certActiveTheme = theme;
            syncCertificateModalButtons();
            renderAchievementCertificateCanvas();
        };

        window.setCertificateRatio = function(ratio) {
            certActiveRatio = ratio;
            syncCertificateModalButtons();
            renderAchievementCertificateCanvas();
        };

        window.downloadCertificateImage = function() {
            if (!certLastDataUrl) return showToast('جاري تجهيز الشهادة، انتظر لحظة...', 'warning');
            const a = document.createElement('a');
            const safeName = String((currentLoggedInUser && currentLoggedInUser.id) || 'student').replace(/[^A-Za-z0-9_-]/g, '');
            a.href = certLastDataUrl;
            a.download = 'nibras-certificate-' + certActiveMode + '-' + safeName + '.png';
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast('📥 تم حفظ الشهادة بدقة عالية على جهازك!', 'success');
        };

        window.shareCertificateImage = async function() {
            if (!certLastDataUrl) return showToast('جاري تجهيز الشهادة، انتظر لحظة...', 'warning');
            const stuName = (currentLoggedInUser && currentLoggedInUser.name) ? currentLoggedInUser.name : 'طالب متفوق';
            const siteOrigin = (window.location.protocol === 'http:' || window.location.protocol === 'https:') ? window.location.origin : 'https://nibras-almaarefa.netlify.app';
            const shareText = '🏅 حصلت على شهادة تفوق من منصة نبراس المعرفة التعليمية!\nانضم معنا للتعلم والمنافسة:\n' + siteOrigin;

            try {
                const res = await fetch(certLastDataUrl);
                const blob = await res.blob();
                const file = new File([blob], 'nibras-certificate.png', { type: 'image/png' });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        title: 'شهادة تفوق - ' + stuName,
                        text: shareText,
                        files: [file]
                    });
                    showToast('🎉 تمت مشاركة الشهادة بنجاح!', 'success');
                    return;
                }
            } catch (err) {
                if (err && err.name === 'AbortError') return;
            }

            // Fallback: download PNG + open WhatsApp message so user attaches image directly
            downloadCertificateImage();
            const waUrl = 'https://wa.me/?text=' + encodeURIComponent(shareText);
            window.open(waUrl, '_blank', 'noopener');
            showToast('📥 تم حفظ الشهادة وفتح واتساب — أرفق الصورة مباشرة في حالتك أو محادثتك!', 'success');
        };


window.recordLatestQuizCertificateData = recordLatestQuizCertificateData;
export { recordLatestQuizCertificateData };
