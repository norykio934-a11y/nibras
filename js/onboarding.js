// Nibras Al-Maarefah — New-User Onboarding & Contextual Help Module
import { currentLoggedInUser } from './core.js';

        // ===== V24.3: Integrated New-User Onboarding & Contextual Help Engine =====
        const USER_GUIDE_STEPS = [
            {
                icon: '🎓',
                title: 'أهلاً بك في نبراس المعرفة!',
                sub: 'خطوتك الأولى نحو التفوق بذكاء وسهولة',
                points: [
                    '👤 <b>القائمة الشاملة:</b> اضغط على الأيقونة الدائرية أعلى اليسار للوصول السريع لمقرراتك، المعلم الذكي، غرفة التركيز، المفضلات، متجر الألقاب، وتعديل البروفايل.',
                    '📢 <b>حائط الإعلانات والعد التنازلي:</b> يظهر لك في الرئيسية أحدث التنبيهات الرسمية والوقت المتبقي للامتحانات.',
                    '🏆 <b>لوحة الشرف:</b> تعرض أبطال صفك الأكثر جمعاً للجواهر — نافسهم واصعد للمركز الأول!'
                ],
                tip: '💡 يمكنك إعادة فتح هذا الدليل في أي وقت من زر "❓ دليل الاستخدام" في الرئيسية أو من القائمة الجانبية.',
                actionLabel: '',
                actionFn: null
            },
            {
                icon: '📚',
                title: 'كيف تصل لكتبك ومذكراتك؟',
                sub: 'المستودع الأكاديمي المنظم حسب الصف والمادة',
                points: [
                    '📖 <b>وصول فوري لصفك:</b> افتح القائمة 👤 واضغط <b>مقرراتي</b> للانتقال مباشرة لمواد صفك، أو اضغط <b>بوابة المستودع الأكاديمي</b> لتصفح كل المراحل.',
                    '👁️ <b>استعراض حي بدون تحميل:</b> اضغط "استعراض حي 📖" لقراءة الكتاب داخل المنصة مباشرة، أو "تنزيل 📥" لحفظه في جهازك وكسب <b>+5 💎</b>.',
                    '🚨 <b>رابط لا يعمل؟</b> اضغط زر "إبلاغ عن عطل 🚨" أسفل الملف ليصل البلاغ فوراً لأمين المكتبة ويقوم بإصلاحه.'
                ],
                tip: '💡 استخدم شريط البحث السريع أعلى صفحة الكتب للوصول لأي مذكرة أو امتحان سابق خلال ثوانٍ.',
                actionLabel: '📖 افتح مقرراتي الآن',
                actionFn: () => { closeUserGuideModal(); openMyGradeBooksDirectly(); }
            },
            {
                icon: '💎',
                title: 'نظام الجواهر وشعلة الالتزام 🔥',
                sub: 'تعلّم واجمع الجواهر مجاناً لفتح المميزات',
                points: [
                    '🔥 <b>الدخول اليومي:</b> كل يوم تدخل فيه المنصة تكسب <b>+5 💎</b> وتزيد شعلتك، وعند <b>7 أيام متتالية</b> تفتح صندوق الالتزام بـ <b>+40 💎</b>!',
                    '🎯 <b>طرق أخرى لكسب الجواهر:</b> حل الاختبارات (+10 💎 للسؤال)، إكمال جلسة غرفة التركيز (+10 إلى +20 💎)، تنزيل الكتب (+5 💎)، إتقان بطاقات المراجعة (+5 💎)، ودعوة صديق (+25 💎).',
                    '🔒 <b>فيمَ تستخدمها؟</b> لفتح الملفات المقفلة مدى الحياة، أو شراء ألقاب وإطارات مضيئة من <b>متجر الألقاب 👑</b> لتتألق في لوحة الشرف!'
                ],
                tip: '💡 كلما زادت جواهرك ارتفع ترتيبك في لوحة الشرف الخاصة بصفك.',
                actionLabel: '👑 استعرض متجر الألقاب',
                actionFn: () => { closeUserGuideModal(); openStoreModal(); }
            },
            {
                icon: '🤖',
                title: 'المعلم الذكي وسبورة الأستاذ 🧑‍🏫',
                sub: 'أستاذ خاص يشرح لك بالكتابة والصوت والسبورة',
                points: [
                    '💬 <b>وضع المحادثة السريعة:</b> اسأل في أي درس أو مسألة أو اطلب تلخيصاً أو اختباراً فورياً. اضغط الميكروفون 🎤 للتحدث بصوتك وزر 🔊 لتشغيل/كتم القراءة الصوتية.',
                    '🧑‍🏫 <b>وضع سبورة الأستاذ:</b> اختر تبويب "سبورة الأستاذ" واطلب شرح أي درس (مثلاً: اشرح قانون أوم) وسيكتبه لك خطوة بخطوة مع المعادلات والرسومات والصوت البشري!',
                    '⛶ <b>تحكم كامل بالسبورة:</b> يمكنك تكبيرها بملء الشاشة ⛶، تبديل لونها (خضراء/بيضاء)، تغيير سرعة الكتابة، إيقافها أو مقاطعة الأستاذ بسؤال، وحفظها كصورة 📸.'
                ],
                tip: '💡 يمكنك فتح المعلم الذكي من أي شاشة عبر الزر الأزرق العائم 🤖 أسفل اليمين.',
                actionLabel: '🤖 جرّب المعلم الذكي الآن',
                actionFn: () => { closeUserGuideModal(); openAiTeacherModal(); }
            },
            {
                icon: '🧠',
                title: 'الاختبارات، البطاقات، وغرفة التركيز',
                sub: 'ثلاث أدوات ذكية لمضاعفة تحصيلك الدراسي',
                points: [
                    '🧠 <b>الاختبارات التفاعلية:</b> داخل كل مادة ستجد قسم الاختبارات بمؤقت ⏱️ وتصحيح فوري. تذكّر أن كل اختبار يُخاض <b>مرة واحدة فقط</b>!',
                    '🗂️ <b>بطاقات المراجعة السريعة (Flashcards):</b> اضغط على البطاقة لتقلبها 3D 🔄 وترى الإجابة، ثم اختر "عرفتها ✅" أو "أعدها لاحقاً 🔁".',
                    '🎧 <b>غرفة التركيز الذكية (بومودورو):</b> اختر 25 أو 50 دقيقة، شغّل أصوات المطر أو الموج الهادئ <b>بدون إنترنت</b>، واكسب جواهر عند إنهاء الجلسة!'
                ],
                tip: '💡 جرب غرفة التركيز مع صوت "مطر ناعم 🌧️" أثناء حل الواجبات أو مراجعة المذكرات.',
                actionLabel: '🎧 ادخل غرفة التركيز',
                actionFn: () => { closeUserGuideModal(); openFocusRoom(); }
            },
            {
                icon: '⭐',
                title: 'أدوات إضافية تسهل يومك',
                sub: 'المفضلات، الدعوة، الخط الساخن، وتثبيت التطبيق',
                points: [
                    '⭐ <b>خزانة المفضلات وملاحظات ليلة الامتحان:</b> اضغط النجمة ★ على أي كتاب ليظهر في مفضلاتك مع مساحة سرية لكتابة ملخصاتك الخاصة.',
                    '🎁 <b>ادعُ أصدقاءك:</b> شارك رابط دعوتك في واتساب من القائمة؛ فور تسجيل صديقك تكسب أنت <b>+25 💎</b> ويكسب هو <b>+10 💎</b>!',
                    '💬 <b>الخط الساخن والوضع الليلي:</b> الزر الأحمر 💬 أسفل اليمين لإرسال شكوى أو مقترح سري للإدارة، والزر 🌓 أسفل اليسار للوضع الليلي المريح، وزر 📲 لتثبيت المنصة كتطبيق على هاتفك.'
                ],
                tip: '🎉 أنت الآن جاهز تماماً للانطلاق! بالتوفيق في رحلتك نحو التفوق.',
                actionLabel: '',
                actionFn: null
            }
        ];

        const USER_GUIDE_FAQ = [
            {
                q: '🔑 ما هو المعرف الأكاديمي (ID)؟ وكيف أعدّل بياناتي أو صفي؟',
                a: 'المعرف الأكاديمي هو الرقم أو الاسم الفريد الذي اخترته عند إنشاء حسابك (مثل <b>2026001</b>) وتستخدمه مع كلمة المرور لتسجيل الدخول. لتعديل اسمك أو صفك أو كلمة المرور لاحقاً، اضغط أيقونة البروفايل <b>👤</b> أعلى اليسار ثم اختر <b>✏️ البروفايل</b>.'
            },
            {
                q: '📚 كيف أصل بسرعة لكتب ومذكرات صفي؟',
                a: 'أسرع طريقة: اضغط <b>👤</b> ثم <b>📖 مقرراتي</b> وستنتقل مباشرة إلى مواد صفك! أو اضغط <b>بوابة المستودع الأكاديمي</b> في الرئيسية ← اختر المرحلة والصف ← المادة ← ثم القسم (الكتب، أوراق العمل، الامتحانات السابقة).'
            },
            {
                q: '📖 ما الفرق بين "استعراض حي" و "تنزيل الجهاز"؟ وماذا أفعل لو الرابط لا يعمل؟',
                a: '<b>استعراض حي 📖</b> يفتح الملف للقراءة داخل المنصة فوراً دون شغل مساحة من هاتفك (وإذا منع موقع خارجي العرض، اضغط زر <b>↗️ فتح خارجي</b> بالأعلى). أما <b>تنزيل الجهاز 📥</b> فيحفظ الملف في هاتفك ويمنحك <b>+5 💎</b>. لو واجهت ملفاً تالفاً اضغط <b>🚨 إبلاغ عن رابط تالف</b> ليصلحها أمين المكتبة.'
            },
            {
                q: '💎 كيف أجمع الجواهر (الماسات)؟ وفيمَ أستخدمها؟',
                a: 'تكسب الجواهر مجاناً عبر: <b>الدخول اليومي (+5 💎)</b>، <b>إكمال 7 أيام متتالية (+40 💎)</b>، <b>حل الاختبارات التفاعلية (+10 💎 للسؤال)</b>، <b>غرفة التركيز (+10 إلى +20 💎)</b>، <b>تنزيل الكتب (+5 💎)</b>، <b>إتقان بطاقات المراجعة (+5 💎)</b>، و<b>دعوة الأصدقاء (+25 💎)</b>. وتستخدمها لفتح الملفات المقفلة <b>🔒</b> أو الشراء من <b>متجر الألقاب والإطارات المضيئة 👑</b>.'
            },
            {
                q: '🔥 ما هي شعلة الالتزام وصندوق الـ 7 أيام؟',
                a: 'شعلة الالتزام تحسب عدد الأيام المتتالية التي فتحت فيها المنصة. كل يوم يمنحك <b>+5 💎</b>، وإذا واظبت <b>7 أيام متتالية</b> بدون انقطاع تفتح صندوق الالتزام وتحصل على مكافأة كبرى (<b>+40 💎</b>) وتظهر شعلتك بجانب اسمك في لوحة الشرف!'
            },
            {
                q: '🤖 كيف أستعمل المعلم الذكي والمحادثة الصوتية؟',
                a: 'اضغط على <b>🤖 المعلم الذكي</b> من الرئيسية أو الزر العائم أسفل اليمين. في وضع <b>💬 محادثة سريعة</b> اكتب سؤالك أو اضغط زر الميكروفون <b>🎤</b> وتحدث بصوتك مباشرة، وسيقرأ لك الإجابة بصوت واضح (يمكنك كتم أو تفعيل الصوت من زر <b>🔊 الصوت</b> بالأعلى).'
            },
            {
                q: '🧑‍🏫 كيف أستعمل سبورة الأستاذ التفاعلية؟',
                a: 'داخل المعلم الذكي، اختر تبويب <b>🧑‍🏫 سبورة الأستاذ</b> ثم اكتب اسم أي درس أو مسألة (أو اختر من المقترحات الجاهزة). سيشرح لك الأستاذ الدرس خطوة بخطوة مع المعادلات والرسومات والصوت. يمكنك استخدام أزرار: <b>⛶ ملء الشاشة</b> للتكبير، <b>⬜ سبورة بيضاء/خضراء</b> لتغيير اللون، <b>✍️ عادي</b> لتغيير سرعة الكتابة، <b>⏮️/⏸️/⏭️</b> للتحكم بالخطوات، و<b>📸 حفظ</b> لتنزيل ملخص السبورة كصورة.'
            },
            {
                q: '🧠 كيف تعمل الاختبارات التفاعلية؟ ولماذا يُغلق الاختبار بعد حله؟',
                a: 'تجد الاختبارات داخل كل مادة في قسم <b>🧠 تحديات واختبارات تفاعلية</b>. كل اختبار قد يحتوي على مؤقت ⏱️، وبعد الضغط على <b>تسليم الورقة 🏆</b> تظهر نتيجتك والتصحيح الفوري بالأخضر والأحمر. يُسمح بأداء كل اختبار <b>مرة واحدة فقط</b> لضمان عدالة المنافسة في لوحة الشرف.'
            },
            {
                q: '🗂️ كيف أستخدم بطاقات المراجعة السريعة (Flashcards)؟',
                a: 'ادخل للمادة ثم <b>🗂️ بطاقات المراجعة السريعة</b> واختر حزمة. اضغط على البطاقة لتدور 3D وتكشف الإجابة، ثم اضغط <b>✅ عرفتها</b> لتسجيل إتقانها أو <b>🔁 أعدها لاحقاً</b> لمراجعتها مجدداً، ويمكنك خلطها بزر <b>🔀 خلط</b>. عند إتقان 100% من الحزمة تكسب <b>+5 💎</b>.'
            },
            {
                q: '🎧 كيف أستخدم غرفة التركيز الذكية وأصوات الطبيعة؟',
                a: 'افتح <b>🎧 غرفة التركيز</b> من الرئيسية أو القائمة. اختر جلسة 25 دقيقة (+10 💎) أو 50 دقيقة (+20 💎) أو استراحة 5 دقائق، ثم اضغط <b>▶️ بدء الجلسة</b>. بالأسفل يمكنك تشغيل أصوات مريحة (مطر ناعم 🌧️، موج هادئ 🌊، هدوء ليلي 🌌) تعمل <b>بدون إنترنت</b> مع التحكم بمستوى الصوت.'
            },
            {
                q: '⭐ كيف أحفظ الكتب في المفضلات وأكتب ملاحظات ليلة الامتحان؟',
                a: 'اضغط على أيقونة النجمة <b>★</b> في زاوية أي كتاب ليُحفظ في <b>⭐ المفضلات</b> (تفتحها من القائمة 👤). داخل المفضلات ستجد مربعاً أسفل كل كتاب لكتابة ملخصاتك السرية وحفظها حتى لا تنساها قبل الامتحان.'
            },
            {
                q: '🎁 كيف أدعو أصدقائي؟ وكيف أتواصل مع الإدارة أو أثبّت التطبيق؟',
                a: '<b>• دعوة الأصدقاء 🎁:</b> افتح القائمة 👤 ← <b>دعوة (+25 💎)</b> ← انسخ الرابط أو شاركه في واتساب.<br><b>• الخط الساخن 💬:</b> الزر الأحمر أسفل اليمين يرسل رسالتك بسرية للمدير العام.<br><b>• تثبيت التطبيق 📲:</b> اضغط "تثبيت التطبيق" من شاشة الدخول أو القائمة ليعمل نبراس المعرفة كتطبيق مستقل على شاشة هاتفك.'
            }
        ];

        let currentGuideStepIdx = 0;
        let activeGuideTab = 'tour';

        function getGuideSeenKey(userObj) {
            const uid = userObj ? (userObj.id || userObj.docId || 'guest') : 'guest';
            return 'nibras_guide_seen_' + uid;
        }

        function maybeShowNewStudentGuide(userObj) {
            if (!userObj || userObj.role !== 'student') return;
            const key = getGuideSeenKey(userObj);
            if (!localStorage.getItem(key)) {
                setTimeout(() => {
                    if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                        openUserGuideModal('tour');
                    }
                }, 850);
            }
        }

        window.openUserGuideModal = function(tab = 'tour') {
            currentGuideStepIdx = 0;
            activeGuideTab = tab;
            renderGuideFaq();
            switchGuideTab(tab);
            const m = document.getElementById('userGuideModal');
            if (m) {
                m.style.display = 'flex';
                setTimeout(() => m.classList.add('active'), 10);
            }
        };

        window.closeUserGuideModal = function() {
            if (currentLoggedInUser && currentLoggedInUser.role === 'student') {
                localStorage.setItem(getGuideSeenKey(currentLoggedInUser), '1');
            }
            const m = document.getElementById('userGuideModal');
            if (m) {
                m.classList.remove('active');
                setTimeout(() => m.style.display = 'none', 280);
            }
        };

        window.finishUserGuide = function() {
            closeUserGuideModal();
            showToast('🎉 رائع! يمكنك إعادة فتح دليل الاستخدام في أي وقت من زر ❓', 'success');
        };

        window.switchGuideTab = function(tab) {
            activeGuideTab = tab;
            const isTour = tab === 'tour';
            document.getElementById('guideTabTour')?.classList.toggle('active', isTour);
            document.getElementById('guideTabFaq')?.classList.toggle('active', !isTour);
            const tourPane = document.getElementById('guideTourPane');
            const faqPane = document.getElementById('guideFaqPane');
            const fTour = document.getElementById('guideFooterTour');
            const fFaq = document.getElementById('guideFooterFaq');
            if (tourPane) tourPane.style.display = isTour ? 'block' : 'none';
            if (faqPane) faqPane.style.display = isTour ? 'none' : 'block';
            if (fTour) fTour.style.display = isTour ? 'flex' : 'none';
            if (fFaq) fFaq.style.display = isTour ? 'none' : 'flex';
            if (isTour) renderGuideStep();
        };

        window.goToGuideStep = function(idx) {
            currentGuideStepIdx = Math.max(0, Math.min(USER_GUIDE_STEPS.length - 1, idx));
            renderGuideStep();
        };

        window.nextGuideStep = function() {
            if (currentGuideStepIdx < USER_GUIDE_STEPS.length - 1) {
                currentGuideStepIdx++;
                renderGuideStep();
            } else {
                finishUserGuide();
            }
        };

        window.prevGuideStep = function() {
            if (currentGuideStepIdx > 0) {
                currentGuideStepIdx--;
                renderGuideStep();
            }
        };

        window.runGuideStepAction = function() {
            const step = USER_GUIDE_STEPS[currentGuideStepIdx];
            if (step && typeof step.actionFn === 'function') {
                if (!currentLoggedInUser || currentLoggedInUser.role !== 'student') {
                    showToast('سجّل الدخول بحساب الطالب أولاً لتجربة هذه الميزة 🎓', 'warning');
                    return;
                }
                step.actionFn();
            }
        };

        function renderGuideStep() {
            const step = USER_GUIDE_STEPS[currentGuideStepIdx];
            const total = USER_GUIDE_STEPS.length;
            const pct = Math.round(((currentGuideStepIdx + 1) / total) * 100);
            const fill = document.getElementById('guideProgressFill');
            if (fill) fill.style.width = pct + '%';

            const dotsEl = document.getElementById('guideStepDots');
            if (dotsEl) {
                dotsEl.innerHTML = USER_GUIDE_STEPS.map((_, i) => {
                    const cls = i === currentGuideStepIdx ? 'active' : (i < currentGuideStepIdx ? 'done' : '');
                    return `<button type="button" class="guide-dot ${cls}" onclick="goToGuideStep(${i})" title="الخطوة ${i + 1}">${i + 1}</button>`;
                }).join('');
            }

            const cardEl = document.getElementById('guideStepCard');
            if (cardEl && step) {
                const actionBtnHtml = (step.actionLabel && currentLoggedInUser && currentLoggedInUser.role === 'student')
                    ? `<button type="button" class="btn btn-outline btn-sm" style="width:100%; margin-top:12px;" onclick="runGuideStepAction()">${step.actionLabel}</button>`
                    : '';
                cardEl.innerHTML = `
                    <div class="guide-step-hero">
                        <div class="guide-step-icon">${step.icon}</div>
                        <div>
                            <div class="guide-step-title">${step.title}</div>
                            <div class="guide-step-sub">${step.sub} (${currentGuideStepIdx + 1} / ${total})</div>
                        </div>
                    </div>
                    <ul class="guide-points-list">
                        ${step.points.map(p => `<li>${p}</li>`).join('')}
                    </ul>
                    <div class="guide-pro-tip">${step.tip}</div>
                    ${actionBtnHtml}
                `;
            }

            const prevBtn = document.getElementById('guidePrevBtn');
            const nextBtn = document.getElementById('guideNextBtn');
            if (prevBtn) prevBtn.disabled = currentGuideStepIdx === 0;
            if (nextBtn) nextBtn.innerText = (currentGuideStepIdx === total - 1) ? 'ابدأ التعلم الآن 🚀' : 'التالي ⬅️';
        }

        function renderGuideFaq(filterText = '') {
            const listEl = document.getElementById('guideFaqList');
            if (!listEl) return;
            const q = filterText.trim().toLowerCase();
            const items = USER_GUIDE_FAQ.filter(it => !q || it.q.toLowerCase().includes(q) || it.a.toLowerCase().includes(q));
            if (items.length === 0) {
                listEl.innerHTML = '<div style="text-align:center; padding:25px; color:var(--text-muted); font-weight:800;">لم نجد نتيجة مطابقة لبحثك.. جرب كلمة أخرى 🔍</div>';
                return;
            }
            listEl.innerHTML = items.map((it, idx) => `
                <div class="guide-faq-item ${idx === 0 && !q ? 'open' : (q ? 'open' : '')}">
                    <button type="button" class="guide-faq-q" onclick="this.parentElement.classList.toggle('open')">
                        <span>${it.q}</span>
                        <span class="faq-arrow">▼</span>
                    </button>
                    <div class="guide-faq-a">${it.a}</div>
                </div>
            `).join('');
        }

        window.filterGuideFaq = function() {
            const val = document.getElementById('guideSearchInput')?.value || '';
            renderGuideFaq(val);
        };

        function initInlineTips() {
            document.querySelectorAll('.inline-tip-banner[data-tip-id]').forEach(el => {
                const id = el.getAttribute('data-tip-id');
                if (localStorage.getItem('nibras_tip_dismissed_' + id) === '1') {
                    el.style.display = 'none';
                } else {
                    el.style.display = 'flex';
                }
            });
        }

        window.dismissInlineTip = function(tipId) {
            localStorage.setItem('nibras_tip_dismissed_' + tipId, '1');
            const el = document.querySelector(`.inline-tip-banner[data-tip-id="${tipId}"]`);
            if (el) el.style.display = 'none';
        };

        window.resetAllInlineTips = function() {
            ['books', 'quizzes', 'flashcards', 'focus'].forEach(id => {
                localStorage.removeItem('nibras_tip_dismissed_' + id);
            });
            initInlineTips();
            showToast('✅ تم إعادة إظهار جميع التلميحات السريعة في شاشات المنصة!', 'success');
        };


window.initInlineTips = initInlineTips;
window.maybeShowNewStudentGuide = maybeShowNewStudentGuide;
export { initInlineTips, maybeShowNewStudentGuide };
