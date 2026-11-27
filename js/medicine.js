// Nibras Al-Maarefah — University Medicine Department & Interactive Anatomy Lab Module
        // =========================================================================
        // V28: Medicine Department & Interactive Anatomy Lab (المستوى الجامعي - قسم الطب)
        // =========================================================================
        let medHubReturnView = 'grades-view';
        let anatCurrentOrgan = null;
        let anatCurrentMode = 'layers';
        let anatCurrentQuizIdx = 0;

        const MED_SUBJECTS_DATA = [
            { id: 'anatomy', name: 'علم التشريح البشري', en: 'Human Anatomy', icon: '🦴', grad: 'linear-gradient(135deg,#ef4444,#f97316)', desc: 'دراسة تراكيب الجسم البشري، العظام، العضلات، الأعصاب، والأوعية الدموية.', prompt: 'اشرح لي أساسيات علم التشريح البشري (Anatomy) مع تقسيمات الجسم والمصطلحات الاتجاهية (Anterior, Posterior, Medial, Lateral) لطلاب الطب.' },
            { id: 'physiology', name: 'علم وظائف الأعضاء', en: 'Human Physiology', icon: '❤️', grad: 'linear-gradient(135deg,#ec4899,#f43f5e)', desc: 'آليات عمل الأجهزة الحيوية: القلب، التنفس، الكلى، الأعصاب، والغدد الصماء.', prompt: 'اشرح لي آلية عمل الدورة القلبية (Cardiac Cycle) وجهد الفعل (Action Potential) بأسلوب مبسط لطلاب الطب.' },
            { id: 'biochem', name: 'الكيمياء الحيوية الطبية', en: 'Medical Biochemistry', icon: '🧬', grad: 'linear-gradient(135deg,#8b5cf6,#6366f1)', desc: 'الإنزيمات، مسارات الأيض (Glycolysis, Krebs)، والبيولوجيا الجزيئية.', prompt: 'لخّص لي مسار تحلل الجلوكوز (Glycolysis) وأهم الإنزيمات المنظمة له (Rate-limiting enzymes) والربط السريري لطلاب الطب.' },
            { id: 'pathology', name: 'علم الأمراض', en: 'Pathology', icon: '🔬', grad: 'linear-gradient(135deg,#0ea5e9,#2563eb)', desc: 'الالتهابات، إصابة الخلايا، الأورام، وآليات حدوث الأمراض السريرية.', prompt: 'اشرح لي الفرق بين النخر (Necrosis) والموت الخلوي المبرمج (Apoptosis) مع أمثلة سريرية لطلاب الطب.' },
            { id: 'pharmacology', name: 'علم الأدوية', en: 'Pharmacology', icon: '💊', grad: 'linear-gradient(135deg,#10b981,#059669)', desc: 'حركية وديناميكية الدواء، المضادات الحيوية، وأدوية الجهاز القلبي والعصبي.', prompt: 'اشرح لي مبادئ حركية الدواء (Pharmacokinetics: ADME) والفرق بين Agonist و Antagonist لطلاب الطب.' },
            { id: 'micro', name: 'الأحياء الدقيقة والمناعة', en: 'Microbiology & Immunology', icon: '🦠', grad: 'linear-gradient(135deg,#f59e0b,#d97706)', desc: 'البكتيريا، الفيروسات، الفطريات، الطفيليات، وآليات المناعة الفطرية والمكتسبة.', prompt: 'لخّص لي الفرق بين البكتيريا موجبة الجرام (Gram-positive) وسالبة الجرام (Gram-negative) مع أشهر الأمثلة السريرية.' }
        ];

        const MED_TERMINOLOGY_DATA = [
            { word: '-itis', type: 'لاحقة Suffix', ar: 'التهاب (Inflammation)', ex: 'Appendicitis (التهاب الزائدة)، Gastritis (التهاب المعدة)' },
            { word: '-ectomy', type: 'لاحقة Suffix', ar: 'استئصال جراحي (Removal)', ex: 'Tonsillectomy (استئصال اللوزتين)، Cholecystectomy (استئصال المرارة)' },
            { word: 'Hyper-', type: 'بادئة Prefix', ar: 'زيادة / ارتفاع (Excessive)', ex: 'Hypertension (ارتفاع ضغط الدم)، Hyperglycemia (ارتفاع السكر)' },
            { word: 'Hypo-', type: 'بادئة Prefix', ar: 'نقص / انخفاض (Deficient)', ex: 'Hypoglycemia (انخفاض السكر)، Hypothermia (انخفاض حرارة الجسم)' },
            { word: 'Brady- / Tachy-', type: 'بادئة Prefix', ar: 'بطء / تسارع (Slow / Fast)', ex: 'Bradycardia (بطء القلب)، Tachycardia (تسارع نبض القلب)' },
            { word: 'Cardio-', type: 'جذر Root', ar: 'القلب (Heart)', ex: 'Cardiology (طب القلب)، Cardiomegaly (تضخم القلب)' },
            { word: 'Hepato-', type: 'جذر Root', ar: 'الكبد (Liver)', ex: 'Hepatitis (التهاب الكبد)، Hepatomegaly (تضخم الكبد)' },
            { word: 'Nephro- / Renal', type: 'جذر Root', ar: 'الكلى (Kidney)', ex: 'Nephritis (التهاب الكلى)، Nephrolithiasis (حصوات الكلى)' },
            { word: 'Pneumo- / Pulmo-', type: 'جذر Root', ar: 'الرئة / الهواء (Lung)', ex: 'Pneumonia (التهاب رئوي)، Pneumothorax (استرواح الصدر)' },
            { word: 'Neuro-', type: 'جذر Root', ar: 'الأعصاب (Nerve)', ex: 'Neuropathy (اعتلال الأعصاب)، Neurology (طب الأعصاب)' },
            { word: '-pathy', type: 'لاحقة Suffix', ar: 'مرض أو اعتلال (Disease)', ex: 'Cardiomyopathy (اعتلال عضلة القلب)، Nephropathy (اعتلال الكلى)' },
            { word: '-megaly', type: 'لاحقة Suffix', ar: 'تضخم (Enlargement)', ex: 'Splenomegaly (تضخم الطحال)، Acromegaly (تضخم الأطراف)' }
        ];

        const MED_CLINICAL_CASES = [
            {
                badge: 'باطنية / قلب • Cardiology',
                scenario: 'رجل عمره 58 عاماً مدخن، حضر للطوارئ بألم ضاغط شديد في منتصف الصدر يمتد للذراع الأيسر والفك منذ 40 دقيقة، مع تعرق بارد وغثيان. تخطيط القلب ECG أظهر ارتفاعاً في قطعة ST في الوصلات V1–V4.',
                options: ['التهاب المعدة الحاد (Acute Gastritis)', 'احتشاء عضلة القلب الأمامي (Anterior STEMI)', 'ربو قصبي حاد (Acute Asthma)', 'التهاب اللوزتين'],
                answer: 1,
                explanation: 'الألم الضاغط الممتد للفك والذراع الأيسر مع تعرق بارد وارتفاع ST في V1–V4 يشير كلاسيكياً إلى احتشاء عضلة القلب الأمامي (Anterior STEMI) غالباً بسبب انسداد شريان LAD.',
                aiPrompt: 'ناقش معي هذه الحالة السريرية لطلاب الطب: رجل 58 عاماً بألم صدري ضاغط وارتفاع ST في V1-V4 (Anterior STEMI). ما هي خطوات الإسعاف الأولي (MONA / PCI) والمضاعفات المحتملة؟'
            },
            {
                badge: 'جراحة عامة • General Surgery',
                scenario: 'شاب عمره 21 عاماً يشكو من ألم بدأ حول السرة ثم انتقل خلال 12 ساعة إلى الربع السفلي الأيمن (RLQ) مع فقدان شهية، حمى خفيفة (38.1°C)، وعلامة ألم ارتدادي (Rebound tenderness) عند نقطة ماكبيرني.',
                options: ['التهاب الزائدة الدودية الحاد (Acute Appendicitis)', 'قرحة الاثني عشر', 'حصوة مرارية', 'التهاب رئوي'],
                answer: 0,
                explanation: 'انتقال الألم من حول السرة إلى الربع السفلي الأيمن مع ألم في نقطة McBurney وفقدان الشهية والحمى الخفيفة هي الصورة الكلاسيكية لالتهاب الزائدة الدودية الحاد.',
                aiPrompt: 'اشرح لي تشخيص وعلامات الفحص السريري (McBurney, Rovsing, Psoas signs) ومعيار Alvarado في حالة التهاب الزائدة الدودية الحاد لطلاب الطب.'
            },
            {
                badge: 'باطنية / صدرية • Pulmonology',
                scenario: 'شاب طويل ونحيف عمره 24 عاماً شعر فجأة بضيق تنفس حاد وألم طاعن في الجانب الأيمن من الصدر. بالفحص: اختفاء أصوات التنفس في الجهة اليمنى مع فرط رنين (Hyperresonance) عند القرع.',
                options: ['انصباب جنبي (Pleural Effusion)', 'استرواح الصدر التلقائي (Spontaneous Pneumothorax)', 'فشل قلبي احتقاني', 'التهاب شعب هوائية مزمن'],
                answer: 1,
                explanation: 'الألم المفاجئ مع ضيق التنفس واختفاء أصوات التنفس + Hyperresonance في شاب طويل ونحيف هي علامات مميزة لاسترواح الصدر التلقائي الأولي (Primary Spontaneous Pneumothorax).',
                aiPrompt: 'اشرح لي الفروق السريرية في الفحص البدني للصدر بين Pneumothorax و Pleural Effusion و Pneumonia لطلاب الطب.'
            },
            {
                badge: 'أعصاب • Neurology',
                scenario: 'سيدة عمرها 66 عاماً مصابة بارتفاع ضغط الدم، ظهرت لديها فجأة صعوبة في الكلام مع تدلي الجانب الأيمن من الوجه وضعف مفاجئ في الذراع الأيمن.',
                options: ['الصداع النصفي البسيط', 'سكتة دماغية حادة في النصف الأيسر (Left MCA Stroke)', 'شلل العصب السابع الطرفي فقط', 'انخفاض فيتامين د'],
                answer: 1,
                explanation: 'الأعراض العصبية المفاجئة في الجانب الأيمن من الجسم + الحبسة الكلامية تشير غالباً إلى سكتة دماغية في الشريان المخي الأوسط الأيسر (Left MCA)، ويجب عمل أشعة مقطعية (Non-contrast CT) فوراً لاستبعاد النزيف.',
                aiPrompt: 'اشرح لي بروتوكول التعامل الطارئ مع السكتة الدماغية الحادة (Acute Ischemic Stroke) وأهمية Non-contrast CT ونافذة tPA لطلاب الطب.'
            }
        ];

        const ANATOMY_ORGANS_DATA = [
            {
                id: 'heart',
                name: 'القلب',
                enName: 'Human Heart',
                system: 'Cardiovascular',
                sketchfabQuery: 'human heart anatomy',
                description: 'عضو عضلي أجوف يتكون من أربع حجرات (أذينين وبطينين)، يعمل كمضخة مزدوجة لدفع الدم المؤكسج للجسم وغير المؤكسج للرئتين.',
                location: 'المنصف الأوسط (Middle Mediastinum) مائلاً قليلاً نحو اليسار.',
                bloodSupply: 'الشرايين التاجية اليمنى واليسرى (Right & Left Coronary Arteries).',
                func: 'الحفاظ على الدورة الدموية الصغرى والكبرى وتروية كافة أنسجة الجسم.',
                clinical: 'انسداد الشريان الأمامي النازل الأيسر (LAD) يُعرف بـ Widowmaker وهو أكثر أسباب احتشاء عضلة القلب (MI) شيوعاً.',
                quiz: [
                    { q: 'ما هو الصمام الذي يفصل بين الأذين الأيسر والبطين الأيسر؟', options: ['الصمام ثلاثي الشرفات (Tricuspid)', 'الصمام الميترالي (Mitral / Bicuspid)', 'الصمام الأورطي (Aortic)', 'الصمام الرئوي (Pulmonary)'], answer: 1, explanation: 'الصمام الميترالي (ثنائي الشرفات) يفصل بين الأذين الأيسر والبطين الأيسر، بينما ثلاثي الشرفات في الجانب الأيمن.' },
                    { q: 'أي شريان يغذي عضلة القلب نفسها بالدم المؤكسج؟', options: ['الشريان الرئوي', 'الوريد الأجوف العلوي', 'الشرايين التاجية (Coronary Arteries)', 'الشريان السباتي'], answer: 2, explanation: 'الشرايين التاجية تتفرع مباشرة من قاعدة الأورطي الصاعد لتغذية عضلة القلب.' }
                ]
            },
            {
                id: 'brain',
                name: 'الدماغ',
                enName: 'Human Brain',
                system: 'Central Nervous',
                sketchfabQuery: 'human brain anatomy',
                description: 'المركز الأعلى للجهاز العصبي المركزي، يضم نصفي الكرة المخية والمخيخ وجذع الدماغ، ويدير الإدراك والحركة والإحساس والوظائف الحيوية.',
                location: 'داخل تجويف الجمجمة (Cranial Cavity) محاطاً بالسحايا والسائل الدماغي الشوكي (CSF).',
                bloodSupply: 'دائرة ويليس (Circle of Willis) عبر الشرايين السباتية الداخلية والفقارية.',
                func: 'معالجة المعلومات الحسية، التحكم الحركي، الذاكرة، اللغة، وتنظيم التنفس والنبض.',
                clinical: 'إصابة منطقة بروكا (Broca area) في الفص الجبهي تؤدي إلى حبسة كلامية حركية (يعرف المريض ما يريد قوله لكنه يعجز عن النطق السلس).',
                quiz: [
                    { q: 'أي جزء من الدماغ مسؤول بشكل أساسي عن التوازن وتنسيق الحركات الدقيقة؟', options: ['المخيخ (Cerebellum)', 'الفص القذالي (Occipital lobe)', 'تحت المهاد (Hypothalamus)', 'الجسم الثفني'], answer: 0, explanation: 'المخيخ يتحكم في التوازن وتناسق الحركة، وإصابته تسبب الرنح (Ataxia).' },
                    { q: 'ما اسم الشبكة الشريانية المسؤولة عن تروية قاعدة الدماغ؟', options: ['القوس الأورطي', 'دائرة ويليس (Circle of Willis)', 'الضفيرة العضدية', 'الوريد البابي'], answer: 1, explanation: 'دائرة ويليس توفر تروية جانبية تحمي الدماغ عند انسداد أحد الشرايين.' }
                ]
            },
            {
                id: 'lungs',
                name: 'الرئتان',
                enName: 'Human Lungs',
                system: 'Respiratory',
                sketchfabQuery: 'human lungs anatomy',
                description: 'عضوان إسفنجيان مسؤولان عن تبادل الغازات؛ الرئة اليمنى بها 3 فصوص واليسرى بها فصان فقط لإفساح المجال للقلب.',
                location: 'داخل القفص الصدري على جانبي المنصف، محاطتين بغشاء الجنب (Pleura).',
                bloodSupply: 'الشرايين الرئوية (لتبادل الغازات) والشرايين الشعبية (Bronchial arteries لتغذية النسيج).',
                func: 'تزويد الدم بالأكسجين (O₂) والتخلص من ثاني أكسيد الكربون (CO₂) وتنظيم حموضة الدم.',
                clinical: 'القصبة الهوائية الرئيسية اليمنى أوسع وأقصر وأكثر استقامة، لذلك الأجسام الغريبة المستنشقة تستقر غالباً في الرئة اليمنى.',
                quiz: [
                    { q: 'كم عدد فصوص الرئة اليسرى (Left Lung)؟', options: ['فص واحد', 'فصان (علوي وسفلي)', 'ثلاثة فصوص', 'أربعة فصوص'], answer: 1, explanation: 'الرئة اليسرى تتكون من فصين فقط وتحتوي على الثلمة القلبية (Cardiac notch).' },
                    { q: 'أين يحدث تبادل الغازات الفعلي داخل الرئة؟', options: ['القصبة الهوائية', 'الشعب الهوائية الرئيسية', 'الحويصلات الهوائية (Alveoli)', 'الحنجرة'], answer: 2, explanation: 'يتم تبادل الغازات عبر الغشاء التنفسي الرقيق في الحويصلات الهوائية.' }
                ]
            },
            {
                id: 'liver',
                name: 'الكبد',
                enName: 'Human Liver',
                system: 'Digestive / Metabolic',
                sketchfabQuery: 'human liver anatomy',
                description: 'أكبر غدة وعضو داخلي في الجسم، يقوم بأكثر من 500 وظيفة حيوية تشمل الأيض، إزالة السموم، وإنتاج الصفراء وعوامل التجلط.',
                location: 'الربع العلوي الأيمن من البطن (RUQ) تحت الحجاب الحاجز مباشرة.',
                bloodSupply: 'تروية مزدوجة: الوريد البابي الكبدي (75%) والشريان الكبدي المخصوص (25%).',
                func: 'تخزين الجليكوجين، تصنيع الألبومين وعوامل التخثر، استقلاب الأدوية، وإفراز الصفراء.',
                clinical: 'أغلب الأدوية الفموية تمر بظاهرة المرور الأول (First-pass metabolism) عبر الوريد البابي قبل وصولها للدورة الدموية العامة.',
                quiz: [
                    { q: 'ما هو الوعاء الدموي الذي يمد الكبد بـ 75% من تدفقه الدموي؟', options: ['الشريان الكبدي', 'الوريد البابي الكبدي (Hepatic Portal Vein)', 'الوريد الأجوف السفلي', 'الشريان المساريقي'], answer: 1, explanation: 'الوريد البابي ينقل الدم الغني بالمغذيات من الجهاز الهضمي إلى الكبد.' },
                    { q: 'أين يقع الكبد تشريحياً في تجويف البطن؟', options: ['الربع السفلي الأيسر', 'الربع العلوي الأيمن (RUQ)', 'الربع السفلي الأيمن', 'خلف الصفاق بالكامل'], answer: 1, explanation: 'يشغل الكبد الجزء الأكبر من الربع العلوي الأيمن (RUQ) تحت الحجاب الحاجز.' }
                ]
            },
            {
                id: 'stomach',
                name: 'المعدة',
                enName: 'Human Stomach',
                system: 'Digestive',
                sketchfabQuery: 'human stomach anatomy',
                description: 'عضو عضلي على شكل حرف J يربط المريء بالاثني عشر، يفرز حمض الهيدروكلوريك (HCl) وإنزيم البيبسين لبدء هضم البروتينات.',
                location: 'الربع العلوي الأيسر (LUQ) والمنطقة الشرسوفية (Epigastrium).',
                bloodSupply: 'تفرعات الجذع البطني (Celiac Trunk) مثل الشرايين المعدية اليمنى واليسرى.',
                func: 'الطحن الميكانيكي للطعام، الهضم الكيميائي للبروتينات، وإفراز العامل الداخلي لامتصاص B12.',
                clinical: 'الخلايا الجدارية (Parietal cells) تفرز HCl والعامل الداخلي (Intrinsic Factor)؛ تدميرها يؤدي لفقر الدم الخبيث (Pernicious Anemia).',
                quiz: [
                    { q: 'أي خلايا في المعدة تفرز حمض HCl والعامل الداخلي (Intrinsic Factor)؟', options: ['الخلايا الرئيسية (Chief cells)', 'الخلايا الجدارية (Parietal cells)', 'خلايا G', 'الخلايا المخاطية'], answer: 1, explanation: 'الخلايا الجدارية مسؤولة عن إفراز HCl والعامل الداخلي الضروري لامتصاص فيتامين B12.' },
                    { q: 'ما هو الشريان الرئيسي الذي تنبثق منه تروية المعدة؟', options: ['الجذع البطني (Celiac Trunk)', 'الشريان الكلوي', 'الشريان الحرقفي', 'الشريان الفخذي'], answer: 0, explanation: 'تتغذى المعدة بالكامل عبر فروع قادمة من الجذع البطني (Celiac Trunk).' }
                ]
            },
            {
                id: 'skeleton',
                name: 'الهيكل العظمي',
                enName: 'Human Skeleton',
                system: 'Musculoskeletal',
                sketchfabQuery: 'human skeleton anatomy',
                description: 'الإطار الداعم للجسم البشري، يتكون في البالغين من 206 عظمة مقسمة إلى هيكل محوري (80 عظمة) وهيكل طرفي (126 عظمة).',
                location: 'يمتد في كامل الجسم لتوفير الدعامة والحماية ونقاط ارتكاز للعضلات.',
                bloodSupply: 'الشرايين المغذية للعظام (Nutrient Arteries) وأوعية السمحاق (Periosteal vessels).',
                func: 'حماية الأعضاء الحيوية، الحركة، تخزين الكالسيوم والفوسفات، وتكوين خلايا الدم في نخاع العظم.',
                clinical: 'نخاع العظم الأحمر في البالغين يتركز في العظام المسطحة مثل القص (Sternum) والحوض والفقرات، لذا تُؤخذ منه خزعة النخاع.',
                quiz: [
                    { q: 'كم يبلغ عدد العظام في جسم الإنسان البالغ الطبيعي؟', options: ['196 عظمة', '206 عظمة', '220 عظمة', '300 عظمة'], answer: 1, explanation: 'يولد الطفل بحوالي 270–300 عظمة تلتحم تدريجياً لتصبح 206 عظمة في البالغين.' },
                    { q: 'ما هي أطول وأقوى عظمة في جسم الإنسان؟', options: ['عظمة العضد (Humerus)', 'عظمة الظنبوب (Tibia)', 'عظمة الفخذ (Femur)', 'عظمة القص (Sternum)'], answer: 2, explanation: 'عظمة الفخذ (Femur) هي الأطول والأثقل والأقوى في الهيكل العظمي البشري.' }
                ]
            }
        ];

        window.openMedicineHub = function(returnTo = 'grades-view') {
            medHubReturnView = returnTo || 'grades-view';
            const backBtn = document.getElementById('medHubBackBtn');
            if (backBtn) {
                backBtn.textContent = medHubReturnView === 'subjects-view' ? '→ مساقات الجامعة' : '→ الصفوف';
            }
            renderMedSubjects();
            renderMedTerminology('');
            renderMedCases();
            switchStudentScreen('medicine-hub-view');
        };

        window.goBackFromMedicineHub = function() {
            switchStudentScreen(medHubReturnView || 'grades-view');
        };

        window.switchMedicineTab = function(tabKey, btnEl) {
            document.querySelectorAll('.med-tab-btn').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');
            document.querySelectorAll('.med-tab-pane').forEach(p => p.classList.remove('active'));
            const pane = document.getElementById('med-pane-' + tabKey);
            if (pane) pane.classList.add('active');
        };

        function sendPromptToNibrasAi(promptText, mode = 'chat') {
            if (typeof openAiTeacherModal === 'function') {
                openAiTeacherModal(mode);
                setTimeout(() => {
                    if (typeof sendAiQuickPrompt === 'function') {
                        sendAiQuickPrompt(promptText);
                    }
                }, 320);
            } else if (typeof showToast === 'function') {
                showToast('افتح المعلم الذكي لطرح السؤال', 'info');
            }
        }

        function renderMedSubjects() {
            const grid = document.getElementById('medSubjectsGrid');
            if (!grid || grid.dataset.ready === '1') return;
            grid.dataset.ready = '1';
            grid.innerHTML = MED_SUBJECTS_DATA.map((s, idx) => `
                <div class="med-sub-card">
                    <div class="med-sub-head">
                        <div class="med-sub-ico" style="background:${s.grad};">${s.icon}</div>
                        <div>
                            <h4>${s.name}</h4>
                            <small>${s.en}</small>
                        </div>
                    </div>
                    <p class="med-sub-desc">${s.desc}</p>
                    <div class="med-sub-actions">
                        <button type="button" class="med-mini-btn" onclick="askMedSubjectAi(${idx}, 'chat')">🤖 شرح ذكي</button>
                        <button type="button" class="med-mini-btn is-board" onclick="askMedSubjectAi(${idx}, 'board')">🧑‍🏫 سبورة</button>
                    </div>
                </div>
            `).join('');
        }

        window.askMedSubjectAi = function(idx, mode) {
            const sub = MED_SUBJECTS_DATA[idx];
            if (!sub) return;
            sendPromptToNibrasAi(sub.prompt, mode);
        };

        window.renderMedTerminology = function(query = '') {
            const grid = document.getElementById('medTermsGrid');
            if (!grid) return;
            const q = (query || '').trim().toLowerCase();
            const list = MED_TERMINOLOGY_DATA.filter(t =>
                !q || t.word.toLowerCase().includes(q) || t.ar.toLowerCase().includes(q) || t.ex.toLowerCase().includes(q)
            );
            grid.innerHTML = list.map(t => `
                <div class="med-term-card">
                    <div class="med-term-top">
                        <span class="med-term-word">${t.word}</span>
                        <span class="med-term-type">${t.type}</span>
                    </div>
                    <div class="med-term-ar">${t.ar}</div>
                    <div class="med-term-ex"><b>أمثلة:</b> ${t.ex}</div>
                </div>
            `).join('') || '<p style="grid-column:1/-1; text-align:center; padding:24px; color:var(--text-muted); font-weight:800;">لا توجد مصطلحات مطابقة لبحثك.</p>';
        };

        function renderMedCases() {
            const grid = document.getElementById('medCasesGrid');
            if (!grid || grid.dataset.ready === '1') return;
            grid.dataset.ready = '1';
            grid.innerHTML = MED_CLINICAL_CASES.map((c, cIdx) => `
                <div class="med-case-card" id="med-case-${cIdx}">
                    <span class="med-case-badge">${c.badge}</span>
                    <p class="med-case-scenario">${c.scenario}</p>
                    <div class="med-case-opts">
                        ${c.options.map((opt, oIdx) => `
                            <button type="button" class="med-case-opt" onclick="answerMedCase(${cIdx}, ${oIdx}, this)">${opt}</button>
                        `).join('')}
                    </div>
                    <div class="med-case-exp" id="med-case-exp-${cIdx}"></div>
                    <button type="button" class="med-mini-btn" style="flex:none;" onclick="discussMedCaseAi(${cIdx})">🤖 ناقش الحالة مع المعلم الذكي</button>
                </div>
            `).join('');
        }

        window.answerMedCase = function(caseIdx, optIdx, btnEl) {
            const c = MED_CLINICAL_CASES[caseIdx];
            const card = document.getElementById('med-case-' + caseIdx);
            const expEl = document.getElementById('med-case-exp-' + caseIdx);
            if (!c || !card || !expEl) return;
            const btns = card.querySelectorAll('.med-case-opt');
            btns.forEach(b => b.disabled = true);
            if (optIdx === c.answer) {
                btnEl.classList.add('is-correct');
                expEl.innerHTML = `<b style="color:var(--success);">✅ تشخيص سليم!</b> ${c.explanation}`;
            } else {
                btnEl.classList.add('is-wrong');
                if (btns[c.answer]) btns[c.answer].classList.add('is-correct');
                expEl.innerHTML = `<b style="color:var(--danger);">❌ التشخيص الأدق موضح بالأخضر.</b> ${c.explanation}`;
            }
            expEl.style.display = 'block';
        };

        window.discussMedCaseAi = function(caseIdx) {
            const c = MED_CLINICAL_CASES[caseIdx];
            if (!c) return;
            sendPromptToNibrasAi(c.aiPrompt, 'chat');
        };

        // ----- Anatomy Lab Engine -----
        window.openAnatomyLab = function() {
            initAnatomyLabUI();
            switchStudentScreen('anatomy-lab-view');
        };

        function initAnatomyLabUI() {
            const listEl = document.getElementById('anatOrganList');
            if (listEl && listEl.dataset.ready !== '1') {
                listEl.dataset.ready = '1';
                listEl.innerHTML = ANATOMY_ORGANS_DATA.map(o => `
                    <button type="button" class="anat-organ-btn" data-anat-id="${o.id}" onclick="selectAnatomyOrgan('${o.id}')">
                        <span>${o.name}</span>
                        <small>${o.enName.replace('Human ', '')}</small>
                    </button>
                `).join('');
            }
            if (!anatCurrentOrgan) {
                selectAnatomyOrgan('heart');
            }
        }

        window.updateAnatomyLayer = function(layerKey, percent) {
            const map = {
                skin: { range: 'anatRangeSkin', val: 'anatValSkin', svg: 'anat-layer-skin' },
                muscle: { range: 'anatRangeMuscle', val: 'anatValMuscle', svg: 'anat-layer-muscle' },
                skeleton: { range: 'anatRangeSkeleton', val: 'anatValSkeleton', svg: 'anat-layer-skeleton' },
                organs: { range: 'anatRangeOrgans', val: 'anatValOrgans', svg: 'anat-layer-organs' }
            };
            const item = map[layerKey];
            if (!item) return;
            const rEl = document.getElementById(item.range);
            const vEl = document.getElementById(item.val);
            const gEl = document.getElementById(item.svg);
            if (rEl) rEl.value = percent;
            if (vEl) vEl.textContent = percent + '%';
            if (gEl) {
                gEl.style.opacity = Number(percent) / 100;
                gEl.style.pointerEvents = Number(percent) < 8 ? 'none' : 'auto';
            }
        };

        window.applyAnatomyPreset = function(type) {
            if (type === 'full') {
                updateAnatomyLayer('skin', 70); updateAnatomyLayer('muscle', 55); updateAnatomyLayer('skeleton', 80); updateAnatomyLayer('organs', 100);
            } else if (type === 'peel') {
                updateAnatomyLayer('skin', 10); updateAnatomyLayer('muscle', 0); updateAnatomyLayer('skeleton', 55); updateAnatomyLayer('organs', 100);
            } else if (type === 'organs') {
                updateAnatomyLayer('skin', 0); updateAnatomyLayer('muscle', 0); updateAnatomyLayer('skeleton', 15); updateAnatomyLayer('organs', 100);
            } else if (type === 'xray') {
                updateAnatomyLayer('skin', 18); updateAnatomyLayer('muscle', 0); updateAnatomyLayer('skeleton', 100); updateAnatomyLayer('organs', 20);
            }
        };

        window.setAnatomyLabMode = function(mode) {
            anatCurrentMode = mode;
            document.getElementById('anatBtnLayers')?.classList.toggle('active', mode === 'layers');
            document.getElementById('anatBtn3D')?.classList.toggle('active', mode === '3d');
            const layersStage = document.getElementById('anatLayersStage');
            const layersHint = document.getElementById('anatLayersHint');
            const layersBox = document.getElementById('anatLayersBox');
            const stage3D = document.getElementById('anat3DStage');
            if (mode === 'layers') {
                if (layersStage) layersStage.style.display = 'flex';
                if (layersHint) layersHint.style.display = 'block';
                if (layersBox) layersBox.style.display = 'block';
                if (stage3D) stage3D.style.display = 'none';
            } else {
                if (layersStage) layersStage.style.display = 'none';
                if (layersHint) layersHint.style.display = 'none';
                if (layersBox) layersBox.style.display = 'none';
                if (stage3D) stage3D.style.display = 'flex';
                if (anatCurrentOrgan) renderAnatomy3DForOrgan(anatCurrentOrgan);
            }
        };

        function extractAnatSketchfabId(input) {
            const clean = (input || '').trim();
            if (!clean) return '';
            const match = clean.match(/([a-f0-9]{32})/i);
            return match ? match[1] : '';
        }

        function renderAnatomy3DForOrgan(organ) {
            const savedId = localStorage.getItem('nibras_anat_sf_' + organ.id) || '';
            const searchLink = document.getElementById('anatSketchfabSearch');
            const emptyTitle = document.getElementById('anatEmpty3DTitle');
            const urlInp = document.getElementById('anatSketchfabInput');
            const iframe = document.getElementById('anatSketchfabIframe');
            const emptyBox = document.getElementById('anatEmpty3D');
            if (searchLink) searchLink.href = `https://sketchfab.com/search?q=${encodeURIComponent(organ.sketchfabQuery)}&type=models`;
            if (emptyTitle) emptyTitle.textContent = `مجسم 3D لـ ${organ.name} (${organ.enName})`;
            if (urlInp) urlInp.value = savedId ? `https://sketchfab.com/3d-models/${savedId}` : '';
            if (savedId && iframe && emptyBox) {
                iframe.src = `https://sketchfab.com/models/${savedId}/embed?ui_theme=dark&ui_infos=0&ui_watermark_link=0&ui_watermark=0&autospin=0.1`;
                iframe.style.display = 'block';
                emptyBox.style.display = 'none';
            } else if (iframe && emptyBox) {
                iframe.src = '';
                iframe.style.display = 'none';
                emptyBox.style.display = 'block';
            }
        }

        window.saveAnatomy3DModel = function() {
            if (!anatCurrentOrgan) return;
            const urlInp = document.getElementById('anatSketchfabInput');
            const id = extractAnatSketchfabId(urlInp ? urlInp.value : '');
            if (!id) {
                if (typeof showToast === 'function') showToast('الرجاء لصق رابط Sketchfab صحيح يحتوي على معرّف المجسم', 'error');
                return;
            }
            localStorage.setItem('nibras_anat_sf_' + anatCurrentOrgan.id, id);
            renderAnatomy3DForOrgan(anatCurrentOrgan);
            if (typeof showToast === 'function') showToast(`تم حفظ وعرض مجسم ${anatCurrentOrgan.name} 3D بنجاح!`, 'success');
        };

        window.selectAnatomyOrgan = function(organId) {
            const found = ANATOMY_ORGANS_DATA.find(o => o.id === organId);
            if (!found) return;
            anatCurrentOrgan = found;
            anatCurrentQuizIdx = 0;

            document.querySelectorAll('.anat-organ-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.anatId === organId);
            });
            document.querySelectorAll('.anat-svg-organ').forEach(el => {
                el.classList.toggle('selected', el.dataset.anatOrgan === organId);
            });

            document.getElementById('anatInfoTitle').textContent = found.name;
            document.getElementById('anatInfoEn').textContent = found.enName;
            document.getElementById('anatInfoSystem').textContent = found.system;
            document.getElementById('anatInfoDesc').textContent = found.description;
            document.getElementById('anatInfoLocation').textContent = found.location;
            document.getElementById('anatInfoBlood').textContent = found.bloodSupply;
            document.getElementById('anatInfoFunc').textContent = found.func;
            document.getElementById('anatInfoClinical').textContent = found.clinical;

            renderAnatomyQuiz();
            if (anatCurrentMode === '3d') renderAnatomy3DForOrgan(found);
        };

        function renderAnatomyQuiz() {
            if (!anatCurrentOrgan) return;
            const qData = anatCurrentOrgan.quiz[anatCurrentQuizIdx];
            document.getElementById('anatQuizCounter').textContent = `${anatCurrentQuizIdx + 1} / ${anatCurrentOrgan.quiz.length}`;
            document.getElementById('anatQuizQ').textContent = qData.q;
            const optsEl = document.getElementById('anatQuizOpts');
            const fbEl = document.getElementById('anatQuizFb');
            const nextBtn = document.getElementById('anatNextQBtn');
            optsEl.innerHTML = '';
            fbEl.style.display = 'none';
            nextBtn.style.display = 'none';

            qData.options.forEach((opt, idx) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'anat-quiz-opt';
                btn.textContent = opt;
                btn.addEventListener('click', () => {
                    const all = optsEl.querySelectorAll('.anat-quiz-opt');
                    all.forEach(b => b.disabled = true);
                    if (idx === qData.answer) {
                        btn.classList.add('is-correct');
                        fbEl.innerHTML = `<b style="color:var(--success);">✅ إجابة صحيحة!</b> ${qData.explanation}`;
                    } else {
                        btn.classList.add('is-wrong');
                        if (all[qData.answer]) all[qData.answer].classList.add('is-correct');
                        fbEl.innerHTML = `<b style="color:var(--danger);">❌ إجابة غير دقيقة.</b> ${qData.explanation}`;
                        if (typeof window.recordStudentMistake === 'function') {
                            window.recordStudentMistake({
                                q: qData.q,
                                subject: 'التشريح — ' + (anatCurrentOrgan ? anatCurrentOrgan.name : 'الطب'),
                                options: qData.options || [],
                                correctIndex: qData.answer,
                                userAnswer: opt,
                                correctAnswer: (qData.options && qData.options[qData.answer]) ? qData.options[qData.answer] : '',
                                explanation: qData.explanation || '',
                                source: 'anatomy',
                                sourceTitle: 'المشرحة التفاعلية'
                            });
                        }
                    }
                    fbEl.style.display = 'block';
                    nextBtn.style.display = 'block';
                    nextBtn.textContent = anatCurrentQuizIdx < anatCurrentOrgan.quiz.length - 1 ? 'السؤال التالي ←' : 'إعادة الاختبار ↻';
                });
                optsEl.appendChild(btn);
            });
        }

        window.nextAnatomyQuiz = function() {
            if (!anatCurrentOrgan) return;
            anatCurrentQuizIdx = (anatCurrentQuizIdx + 1) % anatCurrentOrgan.quiz.length;
            renderAnatomyQuiz();
        };

        window.askNibrasAiAboutOrgan = function(mode = 'chat') {
            if (!anatCurrentOrgan) return;
            const prompt = `اشرح لي بالتفصيل تشريح ${anatCurrentOrgan.name} (${anatCurrentOrgan.enName})، موقعه التشريحي، التروية الدموية، الوظيفة، وأشهر الحالات السريرية المرتبطة به بأسلوب منظم ومختصر لطلاب الطب.`;
            sendPromptToNibrasAi(prompt, mode);
        };

