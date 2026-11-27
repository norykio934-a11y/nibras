// Nibras Al-Maarefah — AI Photo/Note to Quiz & 3D Flashcards Generator (V35)
import {
    db,
    currentLoggedInUser,
    reverseGradeNames,
    escapeHtml,
    playGentleChime,
    collection,
    doc,
    addDoc,
    updateDoc,
    increment
} from './core.js';

const SG_REWARD_GEMS = 15;
const SG_MAX_REWARDED_DAY = 3;
const SG_MAX_SAVED_PACKS = 20;

let sgPhotoDataUrl = '';
let sgPhotoMime = 'image/jpeg';
let sgPhotoKb = 0;
let sgIsLoading = false;
let sgActivePack = null;
let sgActiveTab = 'quiz'; // 'quiz' | 'cards'

// Interactive Quiz state
let sgQuizAnswers = {};
let sgQuizSubmitted = false;

// Interactive 3D Flashcard state
let sgCardIdx = 0;
let sgCardFlipped = false;

function getSgTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getSgPacksStorageKey() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return 'nibras_ai_study_packs_v1_' + uid;
}

function getSgRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    return Number(localStorage.getItem('nibras_sg_rewards_' + uid + '_' + getSgTodayKey()) || 0);
}

function bumpSgRewardCountToday() {
    const uid = currentLoggedInUser ? String(currentLoggedInUser.id || 'guest') : 'guest';
    localStorage.setItem('nibras_sg_rewards_' + uid + '_' + getSgTodayKey(), String(getSgRewardCountToday() + 1));
}

function loadSavedStudyPacks() {
    try {
        const raw = localStorage.getItem(getSgPacksStorageKey());
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) {
        return [];
    }
}

function saveStudyPackOffline(pack) {
    if (!pack || !pack.id) return;
    const list = loadSavedStudyPacks().filter(p => p && p.id !== pack.id);
    list.unshift(pack);
    try {
        localStorage.setItem(getSgPacksStorageKey(), JSON.stringify(list.slice(0, SG_MAX_SAVED_PACKS)));
    } catch (e) {}
    renderSavedStudyPacksList();
}

function compressStudyPhoto(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read_err'));
        reader.onload = (ev) => {
            const img = new Image();
            img.onerror = () => reject(new Error('img_err'));
            img.onload = () => {
                const maxDim = 1280;
                let w = img.width || 1000;
                let h = img.height || 1000;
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
                let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
                if (dataUrl.length > 650000) {
                    dataUrl = canvas.toDataURL('image/jpeg', 0.58);
                }
                const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
                resolve({ dataUrl, mime: 'image/jpeg', kb });
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function parseStudyGenJson(rawText) {
    let cleaned = String(rawText || '').trim();
    cleaned = cleaned.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
    const parsed = JSON.parse(cleaned);
    const quiz = Array.isArray(parsed.quiz)
        ? parsed.quiz
            .filter(item => item && item.q && Array.isArray(item.options) && item.options.length >= 2)
            .map(item => ({
                q: String(item.q).trim(),
                options: item.options.slice(0, 4).map(o => String(o || '').trim()),
                correctIndex: Math.max(0, Math.min(item.options.length - 1, Number(item.correctIndex) || 0)),
                explanation: String(item.explanation || '').trim()
            }))
        : [];
    const flashcards = Array.isArray(parsed.flashcards)
        ? parsed.flashcards
            .filter(c => c && c.front && c.back)
            .map(c => ({
                front: String(c.front).trim(),
                back: String(c.back).trim()
            }))
        : [];
    if (!quiz.length && !flashcards.length) {
        throw new Error('empty_generation');
    }
    return {
        id: 'sg_' + Date.now(),
        title: String(parsed.title || 'حزمة مراجعة ذكية').trim(),
        subject: String(parsed.subject || 'مادة دراسية').trim(),
        summary: String(parsed.summary || '').trim(),
        quiz: quiz,
        flashcards: flashcards,
        createdAt: Date.now()
    };
}

window.openAiStudyGenModal = function() {
    if (!currentLoggedInUser) return;
    const subjInp = document.getElementById('sgSubjectInput');
    if (subjInp && !subjInp.value && currentLoggedInUser.role === 'teacher' && currentLoggedInUser.subject) {
        subjInp.value = currentLoggedInUser.subject;
    }
    renderSavedStudyPacksList();
    const m = document.getElementById('aiStudyGenModal');
    if (!m) return;
    m.style.display = 'flex';
    setTimeout(() => m.classList.add('active'), 10);
};

window.closeAiStudyGenModal = function() {
    const m = document.getElementById('aiStudyGenModal');
    if (!m) return;
    m.classList.remove('active');
    setTimeout(() => m.style.display = 'none', 260);
};

window.handleSgPhotoPicked = async function(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
        return window.showToast('يرجى اختيار صورة واضحة لصفحة الدفتر أو المذكرة.', 'error');
    }
    try {
        const res = await compressStudyPhoto(file);
        sgPhotoDataUrl = res.dataUrl;
        sgPhotoMime = res.mime;
        sgPhotoKb = res.kb;
        const wrap = document.getElementById('sgPhotoPreviewWrap');
        const img = document.getElementById('sgPhotoPreviewImg');
        const info = document.getElementById('sgPhotoPreviewInfo');
        if (img) img.src = res.dataUrl;
        if (info) info.innerText = '✅ صفحة الدفتر جاهزة للتحليل (' + res.kb + ' كيلوبايت)';
        if (wrap) wrap.style.display = 'flex';
    } catch (e) {
        window.showToast('تعذر تجهيز الصورة، جرّب صورة أخرى.', 'error');
    }
};

window.clearSgPhoto = function() {
    sgPhotoDataUrl = '';
    sgPhotoKb = 0;
    const wrap = document.getElementById('sgPhotoPreviewWrap');
    if (wrap) wrap.style.display = 'none';
    const c1 = document.getElementById('sgCamInput');
    const c2 = document.getElementById('sgGalleryInput');
    if (c1) c1.value = '';
    if (c2) c2.value = '';
};

window.generateStudyPackFromInput = async function() {
    if (sgIsLoading) return;
    const topicOrText = (document.getElementById('sgNotesInput')?.value || '').trim();
    const subjectHint = (document.getElementById('sgSubjectInput')?.value || '').trim();
    const count = Number(document.getElementById('sgCountSelect')?.value || 5);

    if (!sgPhotoDataUrl && !topicOrText) {
        return window.showToast('صوّر صفحة من دفترك أو اكتب عنوان الدرس / الصق نص الملخص أولاً!', 'warning');
    }

    sgIsLoading = true;
    const btn = document.getElementById('sgGenerateBtn');
    const statusBox = document.getElementById('sgLoadingBox');
    if (btn) { btn.disabled = true; btn.innerText = '⏳ جاري القراءة وتوليد الاختبار والبطاقات...'; }
    if (statusBox) statusBox.style.display = 'block';

    const promptText =
        'أنشئ حزمة مراجعة ذكية باللغة العربية بصيغة JSON فقط تحتوي على:\n' +
        '- ' + count + ' أسئلة اختيار من متعدد (quiz) بأربعة خيارات لكل سؤال مع correctIndex و explanation.\n' +
        '- ' + count + ' بطاقات مراجعة سريعة (flashcards) بوجهين front و back.\n' +
        (subjectHint ? ('المادة: ' + subjectHint + '\n') : '') +
        (topicOrText ? ('النص أو موضوع الدرس:\n' + topicOrText + '\n') : 'استخرج الأسئلة والبطاقات مباشرة من محتوى الصورة المرفقة بدقة.');

    try {
        const payload = {
            mode: 'study_gen',
            message: promptText,
            studentName: currentLoggedInUser ? (currentLoggedInUser.name || '') : '',
            studentGrade: currentLoggedInUser ? (currentLoggedInUser.grade || '') : ''
        };
        if (sgPhotoDataUrl) {
            payload.imageBase64 = sgPhotoDataUrl;
            payload.imageMimeType = sgPhotoMime;
        }

        const res = await fetch('/.netlify/functions/gemini', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data || !data.reply) {
            throw new Error((data && data.error) || 'فشل الاتصال بالمعلم الذكي');
        }

        const pack = parseStudyGenJson(data.reply);
        if (subjectHint && (!pack.subject || pack.subject === 'مادة دراسية')) {
            pack.subject = subjectHint;
        }
        saveStudyPackOffline(pack);
        openGeneratedStudyPack(pack);
        window.showToast('✨ تم توليد ' + pack.quiz.length + ' أسئلة و ' + pack.flashcards.length + ' بطاقات 3D وحفظها للمراجعة بدون إنترنت!', 'success');
    } catch (err) {
        console.warn('study_gen error:', err);
        window.showToast('⚠️ تعذر توليد الحزمة الآن: ' + (err.message || 'تأكد من اتصال الإنترنت وحاول مجدداً.'), 'error');
    } finally {
        sgIsLoading = false;
        if (btn) { btn.disabled = false; btn.innerText = '✨ حوّلها لاختبار وبطاقات 3D الآن'; }
        if (statusBox) statusBox.style.display = 'none';
    }
};

function openGeneratedStudyPack(pack) {
    sgActivePack = pack;
    sgActiveTab = (pack.quiz && pack.quiz.length) ? 'quiz' : 'cards';
    sgQuizAnswers = {};
    sgQuizSubmitted = false;
    sgCardIdx = 0;
    sgCardFlipped = false;

    const resultArea = document.getElementById('sgResultArea');
    if (resultArea) {
        resultArea.style.display = 'block';
        resultArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    renderActiveStudyPackUI();
}

window.loadSavedStudyPackById = function(packId) {
    const found = loadSavedStudyPacks().find(p => p.id === packId);
    if (!found) return;
    openGeneratedStudyPack(found);
};

window.deleteSavedStudyPack = function(packId) {
    const next = loadSavedStudyPacks().filter(p => p.id !== packId);
    try {
        localStorage.setItem(getSgPacksStorageKey(), JSON.stringify(next));
    } catch (e) {}
    if (sgActivePack && sgActivePack.id === packId) {
        sgActivePack = null;
        const resultArea = document.getElementById('sgResultArea');
        if (resultArea) resultArea.style.display = 'none';
    }
    renderSavedStudyPacksList();
};

function renderSavedStudyPacksList() {
    const wrap = document.getElementById('sgSavedPacksList');
    if (!wrap) return;
    const list = loadSavedStudyPacks();
    if (!list.length) {
        wrap.innerHTML = '<div style="text-align:center; padding:12px; font-size:12px; font-weight:700; color:var(--text-muted);">أي حزمة تولّدها تُحفظ هنا تلقائياً لتعمل معك لاحقاً حتى بدون إنترنت 📴✨</div>';
        return;
    }
    wrap.innerHTML = list.map(p =>
        '<div class="sg-saved-row">' +
            '<div style="min-width:0; flex:1; cursor:pointer;" onclick="loadSavedStudyPackById(\'' + escapeHtml(p.id) + '\')">' +
                '<div style="font-size:13px; font-weight:900; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">✨ ' + escapeHtml(p.title) + '</div>' +
                '<div style="font-size:11px; font-weight:700; color:var(--text-muted);">📘 ' + escapeHtml(p.subject || '') + ' • 🧠 ' + (p.quiz ? p.quiz.length : 0) + ' أسئلة • 🗂️ ' + (p.flashcards ? p.flashcards.length : 0) + ' بطاقات</div>' +
            '</div>' +
            '<div style="display:flex; gap:5px;">' +
                '<button type="button" class="tch-mini-btn primary" onclick="loadSavedStudyPackById(\'' + escapeHtml(p.id) + '\')">فتح</button>' +
                '<button type="button" class="tch-mini-btn danger" onclick="deleteSavedStudyPack(\'' + escapeHtml(p.id) + '\')">🗑️</button>' +
            '</div>' +
        '</div>'
    ).join('');
}

window.switchSgResultTab = function(tab) {
    sgActiveTab = tab;
    renderActiveStudyPackUI();
};

function renderActiveStudyPackUI() {
    if (!sgActivePack) return;
    const headEl = document.getElementById('sgPackHeader');
    const bodyEl = document.getElementById('sgPackBody');
    const isStaffPublisher = currentLoggedInUser && (currentLoggedInUser.role === 'teacher' || currentLoggedInUser.role === 'lib' || currentLoggedInUser.role === 'admin');

    if (headEl) {
        headEl.innerHTML =
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">' +
                '<div>' +
                    '<span class="bk-badge-open">📘 ' + escapeHtml(sgActivePack.subject) + '</span> ' +
                    '<span class="bk-badge-approved">📴 محفوظ أوفلاين</span>' +
                    '<h4 style="font-size:16px; font-weight:900; color:var(--text-dark); margin:6px 0 3px;">' + escapeHtml(sgActivePack.title) + '</h4>' +
                    (sgActivePack.summary ? ('<p style="font-size:12.5px; color:var(--text-muted); margin:0; line-height:1.55;">' + escapeHtml(sgActivePack.summary) + '</p>') : '') +
                '</div>' +
            '</div>' +
            (isStaffPublisher
                ? '<div style="display:flex; gap:7px; flex-wrap:wrap; margin-top:10px;">' +
                    '<button type="button" class="tch-mini-btn primary" style="flex:1; justify-content:center;" onclick="publishSgPackAsQuiz()">🚀 نشر كاختبار رسمي للطلاب</button>' +
                    '<button type="button" class="tch-mini-btn success" style="flex:1; justify-content:center;" onclick="publishSgPackAsFlashcards()">🗂️ نشر كبطاقات مراجعة في المكتبة</button>' +
                  '</div>'
                : '') +
            '<div class="cert-mode-tabs" style="grid-template-columns:1fr 1fr; margin-top:10px;">' +
                '<button type="button" class="cert-mode-btn' + (sgActiveTab === 'quiz' ? ' active' : '') + '" onclick="switchSgResultTab(\'quiz\')">🧠 الاختبار التفاعلي (' + (sgActivePack.quiz ? sgActivePack.quiz.length : 0) + ')</button>' +
                '<button type="button" class="cert-mode-btn' + (sgActiveTab === 'cards' ? ' active' : '') + '" onclick="switchSgResultTab(\'cards\')">🗂️ بطاقات 3D (' + (sgActivePack.flashcards ? sgActivePack.flashcards.length : 0) + ')</button>' +
            '</div>';
    }

    if (!bodyEl) return;
    if (sgActiveTab === 'quiz') {
        renderSgQuizPane(bodyEl);
    } else {
        renderSgFlashcardsPane(bodyEl);
    }
}

function renderSgQuizPane(container) {
    const qs = (sgActivePack && sgActivePack.quiz) || [];
    if (!qs.length) {
        container.innerHTML = '<div style="text-align:center; padding:20px; color:var(--text-muted); font-weight:700;">لا توجد أسئلة في هذه الحزمة.</div>';
        return;
    }
    const letters = ['أ', 'ب', 'ج', 'د'];
    let bannerHtml = '';
    if (sgQuizSubmitted) {
        let right = 0;
        qs.forEach((q, idx) => { if (sgQuizAnswers[idx] === q.correctIndex) right++; });
        const pct = Math.round((right / qs.length) * 100);
        bannerHtml =
            '<div class="quiz-result-banner" style="margin-bottom:12px; padding:14px;">' +
                '<div style="font-size:18px; font-weight:900; color:' + (pct >= 70 ? 'var(--success)' : 'var(--secondary-dark)') + ';">النتيجة: ' + right + ' / ' + qs.length + ' (' + pct + '%)</div>' +
                '<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-top:4px;">أي سؤال أخطأت فيه حُفظ تلقائياً في دفتر الأخطاء الذكي 📓</div>' +
            '</div>';
    }

    container.innerHTML = bannerHtml + qs.map((q, qIdx) => {
        const chosen = sgQuizAnswers[qIdx];
        return '<div class="sg-q-card">' +
            '<div style="font-size:14px; font-weight:900; color:var(--text-dark); margin-bottom:8px;">' + (qIdx + 1) + '. ' + escapeHtml(q.q) + '</div>' +
            '<div class="qb-opts-list" style="gap:6px;">' +
                q.options.map((opt, oIdx) => {
                    let cls = 'qb-opt-btn';
                    if (sgQuizSubmitted) {
                        if (oIdx === q.correctIndex) cls += ' is-correct';
                        else if (chosen === oIdx) cls += ' is-wrong';
                    } else if (chosen === oIdx) {
                        cls += ' is-selected-sg';
                    }
                    return '<button type="button" class="' + cls + '" style="padding:9px 11px; font-size:13px;"' + (sgQuizSubmitted ? ' disabled' : '') + ' onclick="pickSgQuizOption(' + qIdx + ',' + oIdx + ')">' +
                        '<span class="qb-opt-ltr">' + (letters[oIdx] || (oIdx + 1)) + '</span>' +
                        '<span>' + escapeHtml(opt) + '</span>' +
                    '</button>';
                }).join('') +
            '</div>' +
            (sgQuizSubmitted && q.explanation ? ('<div class="mn-exp-note" style="margin-top:8px;">💡 ' + escapeHtml(q.explanation) + '</div>') : '') +
        '</div>';
    }).join('') +
    (sgQuizSubmitted
        ? '<button type="button" class="btn btn-outline" style="width:100%; margin-top:10px; padding:11px;" onclick="retrySgQuiz()">🔁 إعادة حل الاختبار</button>'
        : '<button type="button" class="btn btn-primary" style="width:100%; margin-top:10px; padding:12px;" onclick="submitSgQuiz()">✅ تصحيح الإجابات وكسب الجواهر</button>');
}

window.pickSgQuizOption = function(qIdx, oIdx) {
    if (sgQuizSubmitted) return;
    sgQuizAnswers[qIdx] = oIdx;
    renderActiveStudyPackUI();
};

window.retrySgQuiz = function() {
    sgQuizAnswers = {};
    sgQuizSubmitted = false;
    renderActiveStudyPackUI();
};

window.submitSgQuiz = async function() {
    if (!sgActivePack || sgQuizSubmitted) return;
    const qs = sgActivePack.quiz || [];
    const answeredCount = Object.keys(sgQuizAnswers).length;
    if (answeredCount < qs.length) {
        return window.showToast('أجب عن جميع الأسئلة (' + answeredCount + '/' + qs.length + ') أولاً.', 'warning');
    }
    sgQuizSubmitted = true;
    let right = 0;
    qs.forEach((q, idx) => {
        const chosen = sgQuizAnswers[idx];
        if (chosen === q.correctIndex) {
            right++;
        } else if (typeof window.recordStudentMistake === 'function') {
            window.recordStudentMistake({
                q: q.q,
                subject: sgActivePack.subject || 'مراجعة ذكية',
                options: q.options || [],
                correctIndex: q.correctIndex,
                userAnswer: q.options[chosen] || '',
                correctAnswer: q.options[q.correctIndex] || '',
                explanation: q.explanation || '',
                source: 'quiz',
                sourceTitle: sgActivePack.title
            });
        }
    });

    const pct = Math.round((right / qs.length) * 100);
    if (pct >= 60 && currentLoggedInUser && currentLoggedInUser.role === 'student') {
        if (getSgRewardCountToday() < SG_MAX_REWARDED_DAY) {
            bumpSgRewardCountToday();
            updateDoc(doc(db, "users", currentLoggedInUser.docId || currentLoggedInUser.id), {
                points: increment(SG_REWARD_GEMS)
            }).catch(() => {});
            if (typeof window.launchConfetti === 'function') window.launchConfetti();
            playGentleChime();
            window.showToast('🎉 أحسنت! نتيجتك ' + pct + '% وكسبت +' + SG_REWARD_GEMS + ' 💎!', 'success');
        }
    }
    renderActiveStudyPackUI();
};

function renderSgFlashcardsPane(container) {
    const cards = (sgActivePack && sgActivePack.flashcards) || [];
    if (!cards.length) {
        container.innerHTML = '<div style="text-align:center; padding:20px; color:var(--text-muted); font-weight:700;">لا توجد بطاقات في هذه الحزمة.</div>';
        return;
    }
    const card = cards[sgCardIdx % cards.length];
    container.innerHTML =
        '<div style="text-align:center; font-size:12.5px; font-weight:800; color:var(--text-muted); margin-bottom:10px;">بطاقة ' + (sgCardIdx + 1) + ' من ' + cards.length + ' • اضغط على البطاقة لقلبها 🔄</div>' +
        '<div class="flashcard-stage" style="margin-bottom:14px;">' +
            '<div class="flashcard-3d' + (sgCardFlipped ? ' flipped' : '') + '" style="min-height:220px;" onclick="flipSgCard()">' +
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
            '<button type="button" class="btn btn-outline btn-sm" style="flex:1;" onclick="stepSgCard(-1)">➡️ السابقة</button>' +
            '<button type="button" class="btn btn-primary btn-sm" style="flex:1;" onclick="stepSgCard(1)">التالية ⬅️</button>' +
        '</div>';
}

window.flipSgCard = function() {
    sgCardFlipped = !sgCardFlipped;
    renderActiveStudyPackUI();
};

window.stepSgCard = function(delta) {
    if (!sgActivePack || !sgActivePack.flashcards || !sgActivePack.flashcards.length) return;
    const len = sgActivePack.flashcards.length;
    sgCardIdx = (sgCardIdx + delta + len) % len;
    sgCardFlipped = false;
    renderActiveStudyPackUI();
};

// Teacher / Librarian One-Click Publish directly to Firestore!
window.publishSgPackAsQuiz = async function() {
    if (!sgActivePack || !sgActivePack.quiz || !sgActivePack.quiz.length || !currentLoggedInUser) return;
    const gradeCode = currentLoggedInUser.gradeCode || reverseGradeNames[currentLoggedInUser.grade] || 's3_sci';
    try {
        await addDoc(collection(db, "quizzes"), {
            title: sgActivePack.title,
            grade: gradeCode,
            subject: sgActivePack.subject || currentLoggedInUser.subject || 'عام',
            timeLimit: Math.max(3, sgActivePack.quiz.length * 2),
            pointsPerQuestion: 10,
            questions: sgActivePack.quiz.map(q => ({
                q: q.q,
                options: q.options,
                correctIndex: q.correctIndex
            })),
            createdBy: currentLoggedInUser.id || '',
            createdByName: currentLoggedInUser.name || '',
            createdAt: Date.now()
        });
        window.showToast('🚀 تم نشر الاختبار المولّد في ساحة التحديات للطلاب بنجاح!', 'success');
    } catch (e) {
        window.showToast('تعذر نشر الاختبار الآن.', 'error');
    }
};

window.publishSgPackAsFlashcards = async function() {
    if (!sgActivePack || !sgActivePack.flashcards || !sgActivePack.flashcards.length || !currentLoggedInUser) return;
    const gradeCode = currentLoggedInUser.gradeCode || reverseGradeNames[currentLoggedInUser.grade] || 's3_sci';
    try {
        await addDoc(collection(db, "flashcards"), {
            title: sgActivePack.title,
            grade: gradeCode,
            subject: sgActivePack.subject || currentLoggedInUser.subject || 'عام',
            cards: sgActivePack.flashcards,
            createdBy: currentLoggedInUser.id || '',
            createdAt: Date.now()
        });
        window.showToast('🗂️ تم نشر حزمة البطاقات في المكتبة للطلاب بنجاح!', 'success');
    } catch (e) {
        window.showToast('تعذر نشر البطاقات الآن.', 'error');
    }
};
