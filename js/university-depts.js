// Nibras Al-Maarefah — University Expansion: Engineering & IT Hub + Pharmacy Lab (V36)
import { escapeHtml } from './core.js';

let uniEngReturnScreen = 'grades-view';
let uniPharmReturnScreen = 'grades-view';
let uniEngInitDone = false;
let uniPharmInitDone = false;
let engSandboxMode = 'web'; // 'web' | 'js'

function askAiFromUniversity(promptText, mode = 'chat') {
    if (typeof window.openAiTeacherModal === 'function') {
        window.openAiTeacherModal(mode);
        setTimeout(() => {
            if (typeof window.sendAiQuickPrompt === 'function') {
                window.sendAiQuickPrompt(promptText);
            } else {
                const inp = document.getElementById('aiUserInput');
                if (inp) {
                    inp.value = promptText;
                    if (typeof window.sendAiMessage === 'function') window.sendAiMessage();
                }
            }
        }, 320);
    } else if (typeof window.showToast === 'function') {
        window.showToast('افتح المعلم الذكي لطرح السؤال.', 'info');
    }
}

// =========================================================================
// PART A: ENGINEERING & IT HUB (قسم الهندسة وتقنية المعلومات)
// =========================================================================
const ENG_CODE_TEMPLATES = {
    web_card: {
        mode: 'web',
        code: `<style>
  body { font-family: Tahoma, sans-serif; direction: rtl; background: #0f172a; color: #f8fafc; padding: 20px; }
  .box { background: #1e293b; border: 2px solid #38bdf8; border-radius: 16px; padding: 18px; text-align: center; }
  button { background: #2563eb; color: #fff; border: none; padding: 10px 18px; border-radius: 10px; font-weight: bold; cursor: pointer; margin-top: 10px; }
</style>
<div class="box">
  <h2>⚡ أهلاً بك في مختبر نبراس الهندسي</h2>
  <p id="msg">اضغط الزر لتجربة التفاعل بلغة JavaScript</p>
  <button onclick="runDemo()">تشغيل التجربة 🚀</button>
</div>
<script>
  let count = 0;
  function runDemo() {
    count++;
    document.getElementById('msg').innerText = 'تم الضغط ' + count + ' مرة بنجاح ✅';
    console.log('Button clicked:', count);
  }
</script>`
    },
    js_bsearch: {
        mode: 'js',
        code: `// خوارزمية البحث الثنائي Binary Search — التعقيد O(log n)
function binarySearch(arr, target) {
  let left = 0, right = arr.length - 1, steps = 0;
  while (left <= right) {
    steps++;
    const mid = Math.floor((left + right) / 2);
    if (arr[mid] === target) return { index: mid, steps };
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return { index: -1, steps };
}

const data = [4, 9, 15, 22, 31, 47, 58, 63, 79, 94];
console.log('المصفوفة:', data);
console.log('البحث عن 63 =>', binarySearch(data, 63));
console.log('البحث عن 15 =>', binarySearch(data, 15));`
    },
    js_ohm: {
        mode: 'js',
        code: `// حساب دائرة توالي وتوازي — قانون أوم والقدرة الكهربائية
const V = 24; // فولت
const R1 = 6, R2 = 12; // أوم

const R_series = R1 + R2;
const R_parallel = (R1 * R2) / (R1 + R2);
const I_series = V / R_series;
const I_parallel = V / R_parallel;

console.log('المقاومة المكافئة (توالي):', R_series.toFixed(2), 'Ω | التيار:', I_series.toFixed(2), 'A');
console.log('المقاومة المكافئة (توازي):', R_parallel.toFixed(2), 'Ω | التيار:', I_parallel.toFixed(2), 'A');
console.log('القدرة في التوازي P = V*I =', (V * I_parallel).toFixed(2), 'Watt');`
    }
};

const ENG_SUBJECTS = [
    {
        icon: '🧩', color: 'linear-gradient(135deg,#2563eb,#06b6d4)',
        title: 'هياكل البيانات والخوارزميات', en: 'Data Structures & Algorithms',
        desc: 'المصفوفات، القوائم المترابطة، الأشجار الثنائية، تحليل التعقيد الزمني Big-O، والبحث والفرز.',
        prompt: 'اشرح لي الفرق بين المصفوفة (Array) والقائمة المترابطة (Linked List) مع تحليل التعقيد الزمني Big-O لكل عملية ومثال عملي.'
    },
    {
        icon: '🔌', color: 'linear-gradient(135deg,#f59e0b,#ea580c)',
        title: 'الدوائر الكهربائية والإلكترونيات', en: 'Electric Circuits & Electronics',
        desc: 'قانون أوم، قوانين كيرشوف (KVL/KCL)، تحليل العقد والتيارات، المكثفات، والترانزستور.',
        prompt: 'اشرح لي قانوني كيرشوف للجهد والتيار (KVL و KCL) مع مثال محلول خطوة بخطوة لدائرة كهربائية.'
    },
    {
        icon: '📐', color: 'linear-gradient(135deg,#8b5cf6,#6366f1)',
        title: 'التفاضل والتكامل والجبر الخطي', en: 'Calculus & Linear Algebra',
        desc: 'المشتقات، التكامل، المصفوفات والمحددات، القيم الذاتية (Eigenvalues)، والمعادلات التفاضلية.',
        prompt: 'اشرح لي كيفية إيجاد محدد ومعكوس مصفوفة وحل نظام معادلات خطية بطريقة كرامر مع مثال واضح.'
    },
    {
        icon: '💾', color: 'linear-gradient(135deg,#10b981,#059669)',
        title: 'قواعد البيانات ولغة SQL', en: 'Database Systems & SQL',
        desc: 'مخطط الكيانات ER، التطبيع (Normalization 1NF-3NF)، استعلامات JOIN، والفهارس.',
        prompt: 'اشرح لي التطبيع في قواعد البيانات (1NF, 2NF, 3NF) والفرق بين INNER JOIN و LEFT JOIN مع أمثلة SQL.'
    },
    {
        icon: '🔢', color: 'linear-gradient(135deg,#ec4899,#be185d)',
        title: 'التصميم المنطقي الرقمي', en: 'Digital Logic Design',
        desc: 'البوابات المنطقية (AND/OR/XOR/NAND)، جبر بول، خرائط كارنو (K-Map)، والقلابات Flip-Flops.',
        prompt: 'اشرح لي كيفية تبسيط دالة منطقية باستخدام خريطة كارنو (K-Map) وقوانين دي مورغان مع مثال محلول.'
    },
    {
        icon: '🌐', color: 'linear-gradient(135deg,#0284c7,#1d4ed8)',
        title: 'شبكات الحاسوب والأمن السيبراني', en: 'Computer Networks & Security',
        desc: 'نموذج OSI ذو الطبقات السبع، بروتوكولات TCP/UDP، تقسيم الشبكات (Subnetting)، والتشفير.',
        prompt: 'اشرح لي الفرق بين بروتوكولي TCP و UDP وطبقات نموذج OSI السبع مع أمثلة عملية لكل طبقة.'
    }
];

const ENG_QUIZZES = [
    {
        badge: 'خوارزميات • Big-O',
        q: 'ما هو التعقيد الزمني (Time Complexity) لخوارزمية البحث الثنائي (Binary Search) في مصفوفة مرتبة حجمها n؟',
        options: ['O(n)', 'O(log n)', 'O(n²)', 'O(n log n)'],
        answer: 1,
        explanation: 'في كل خطوة يتم تقسيم مجال البحث إلى النصف، لذلك عدد الخطوات يتناسب مع log₂(n).'
    },
    {
        badge: 'دوائر كهربائية • Circuits',
        q: 'مقاومتان قيمتهما 6Ω و 3Ω موصلتان على التوازي مع مصدر جهد 12V. ما قيمة التيار الكلي المار من المصدر؟',
        options: ['1.33 أمبير', '2 أمبير', '6 أمبير', '9 أمبير'],
        answer: 2,
        explanation: 'المقاومة المكافئة على التوازي R = (6×3)/(6+3) = 2Ω، إذن التيار الكلي I = V/R = 12/2 = 6A.'
    },
    {
        badge: 'تصميم منطقي • Digital Logic',
        q: 'ما ناتج تحويل العدد الثنائي (10110)₂ إلى النظام العشري؟',
        options: ['20', '22', '24', '26'],
        answer: 1,
        explanation: '1×16 + 0×8 + 1×4 + 1×2 + 0×1 = 16 + 4 + 2 = 22.'
    },
    {
        badge: 'قواعد بيانات • SQL',
        q: 'أي عبارة SQL تُستخدم لتصفية المجموعات الناتجة بعد استخدام GROUP BY؟',
        options: ['WHERE', 'HAVING', 'ORDER BY', 'DISTINCT'],
        answer: 1,
        explanation: 'WHERE تصفّي الصفوف قبل التجميع، بينما HAVING تصفّي المجموعات بعد GROUP BY ودوال التجميع.'
    }
];

window.openEngineeringHub = function(fromScreen) {
    uniEngReturnScreen = fromScreen || 'grades-view';
    const backBtn = document.getElementById('engHubBackBtn');
    if (backBtn) backBtn.innerText = uniEngReturnScreen === 'subjects-view' ? '→ المستوى الجامعي' : '→ الصفوف';
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('engineering-hub-view');
    }
    if (!uniEngInitDone) {
        uniEngInitDone = true;
        renderEngSubjects();
        renderEngQuizzes();
        loadEngTemplate('web_card');
        renderEngMatrixInputs();
        convertNumberSystems('dec', '42');
    }
};

window.goBackFromEngineeringHub = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen(uniEngReturnScreen || 'grades-view');
    }
};

window.switchEngTab = function(tabName, btnEl) {
    document.querySelectorAll('#engineering-hub-view .med-tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    document.querySelectorAll('#engineering-hub-view .med-tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById('eng-pane-' + tabName)?.classList.add('active');
};

window.setEngSandboxMode = function(mode) {
    engSandboxMode = mode === 'js' ? 'js' : 'web';
    document.getElementById('engModeWebBtn')?.classList.toggle('active', engSandboxMode === 'web');
    document.getElementById('engModeJsBtn')?.classList.toggle('active', engSandboxMode === 'js');
    const previewWrap = document.getElementById('engWebPreviewWrap');
    if (previewWrap) previewWrap.style.display = engSandboxMode === 'web' ? 'block' : 'none';
};

window.loadEngTemplate = function(tplKey) {
    const tpl = ENG_CODE_TEMPLATES[tplKey];
    if (!tpl) return;
    window.setEngSandboxMode(tpl.mode);
    const ta = document.getElementById('engCodeEditor');
    if (ta) ta.value = tpl.code;
    window.runEngSandboxCode();
};

window.runEngSandboxCode = function() {
    const code = document.getElementById('engCodeEditor')?.value || '';
    const outEl = document.getElementById('engConsoleOut');
    const frame = document.getElementById('engPreviewFrame');
    if (!outEl) return;

    if (engSandboxMode === 'web') {
        if (!frame) return;
        const wrapped = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><script>
            (function(){
                const send = (type, args) => {
                    try {
                        parent.postMessage({ __nibrasSandbox: true, type, text: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*');
                    } catch(e){}
                };
                const origLog = console.log;
                console.log = function(){ send('log', Array.from(arguments)); origLog.apply(console, arguments); };
                console.error = function(){ send('err', Array.from(arguments)); };
                window.onerror = function(msg){ send('err', [msg]); };
            })();
        <\/script></head><body>${code}</body></html>`;
        outEl.innerHTML = '<div class="eng-log-info">✅ تم تحديث المعاينة الحية بالأسفل...</div>';
        frame.srcdoc = wrapped;
    } else {
        const logs = [];
        const t0 = performance.now();
        const customConsole = {
            log: (...args) => logs.push({ t: 'log', s: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }),
            warn: (...args) => logs.push({ t: 'warn', s: args.map(a => String(a)).join(' ') }),
            error: (...args) => logs.push({ t: 'err', s: args.map(a => String(a)).join(' ') })
        };
        try {
            const runner = new Function('console', '"use strict";\n' + code);
            const ret = runner(customConsole);
            const dt = (performance.now() - t0).toFixed(2);
            if (ret !== undefined) logs.push({ t: 'log', s: '↩ Return: ' + (typeof ret === 'object' ? JSON.stringify(ret) : String(ret)) });
            if (!logs.length) logs.push({ t: 'info', s: '✅ تم التنفيذ بنجاح بدون مخرجات (استخدم console.log للطباعة).' });
            outEl.innerHTML = logs.map(l => '<div class="eng-log-' + l.t + '">' + escapeHtml(l.s) + '</div>').join('') +
                '<div class="eng-log-meta">⏱️ زمن التنفيذ: ' + dt + ' ms</div>';
        } catch (err) {
            outEl.innerHTML = '<div class="eng-log-err">❌ خطأ برمجي: ' + escapeHtml(err.message || String(err)) + '</div>';
        }
    }
};

window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || !d.__nibrasSandbox) return;
    const outEl = document.getElementById('engConsoleOut');
    if (!outEl) return;
    const row = document.createElement('div');
    row.className = d.type === 'err' ? 'eng-log-err' : 'eng-log-log';
    row.textContent = (d.type === 'err' ? '❌ ' : '› ') + String(d.text || '');
    outEl.appendChild(row);
    outEl.scrollTop = outEl.scrollHeight;
});

window.askAiReviewEngCode = function() {
    const code = (document.getElementById('engCodeEditor')?.value || '').trim();
    if (!code) return window.showToast('اكتب كوداً في المحرر أولاً.', 'warning');
    askAiFromUniversity('راجع هذا الكود البرمجي، اشرح كيف يعمل، واذكر أي أخطاء أو تحسينات مقترحة:\n```\n' + code.slice(0, 1800) + '\n```', 'chat');
};

// ----- Matrix Calculator (2x2 & 3x3) -----
window.renderEngMatrixInputs = function() {
    const size = Number(document.getElementById('engMatSize')?.value || 2);
    const buildGrid = (prefix, defaults) => {
        let html = '<div class="eng-mat-grid cols-' + size + '">';
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const val = defaults[r * size + c] ?? 0;
                html += '<input type="number" step="any" id="engMat_' + prefix + '_' + r + '_' + c + '" class="eng-mat-cell" value="' + val + '">';
            }
        }
        return html + '</div>';
    };
    const defA = size === 2 ? [2, 1, 5, 3] : [2, 1, 0, 1, 3, 2, 0, 1, 2];
    const defB = size === 2 ? [1, 4, 2, 1] : [1, 0, 2, 0, 1, 1, 2, 1, 0];
    const boxA = document.getElementById('engMatABox');
    const boxB = document.getElementById('engMatBBox');
    if (boxA) boxA.innerHTML = buildGrid('A', defA);
    if (boxB) boxB.innerHTML = buildGrid('B', defB);
};

function readMatrix(prefix, size) {
    const M = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) {
            row.push(Number(document.getElementById('engMat_' + prefix + '_' + r + '_' + c)?.value || 0));
        }
        M.push(row);
    }
    return M;
}

function fmtNum(n) {
    if (!isFinite(n)) return '∞';
    const rounded = Math.round(n * 1000) / 1000;
    return Object.is(rounded, -0) ? '0' : String(rounded);
}

function renderMatrixHtml(M) {
    const cols = M[0].length;
    return '<div class="eng-mat-result-grid cols-' + cols + '">' +
        M.flat().map(v => '<div class="eng-mat-out-cell">' + fmtNum(v) + '</div>').join('') +
    '</div>';
}

function detMatrix(M) {
    if (M.length === 2) return M[0][0] * M[1][1] - M[0][1] * M[1][0];
    return (
        M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
        M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
        M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
    );
}

function invertMatrix(M) {
    const d = detMatrix(M);
    if (Math.abs(d) < 1e-10) return null;
    if (M.length === 2) {
        return [
            [M[1][1] / d, -M[0][1] / d],
            [-M[1][0] / d, M[0][0] / d]
        ];
    }
    const C = [
        [
            (M[1][1] * M[2][2] - M[1][2] * M[2][1]) / d,
            -(M[0][1] * M[2][2] - M[0][2] * M[2][1]) / d,
            (M[0][1] * M[1][2] - M[0][2] * M[1][1]) / d
        ],
        [
            -(M[1][0] * M[2][2] - M[1][2] * M[2][0]) / d,
            (M[0][0] * M[2][2] - M[0][2] * M[2][0]) / d,
            -(M[0][0] * M[1][2] - M[0][2] * M[1][0]) / d
        ],
        [
            (M[1][0] * M[2][1] - M[1][1] * M[2][0]) / d,
            -(M[0][0] * M[2][1] - M[0][1] * M[2][0]) / d,
            (M[0][0] * M[1][1] - M[0][1] * M[1][0]) / d
        ]
    ];
    return C;
}

window.calcEngMatrixOp = function(op) {
    const size = Number(document.getElementById('engMatSize')?.value || 2);
    const A = readMatrix('A', size);
    const B = readMatrix('B', size);
    const out = document.getElementById('engMatResult');
    if (!out) return;

    if (op === 'det') {
        const d = detMatrix(A);
        const trace = A.reduce((s, row, i) => s + row[i], 0);
        out.innerHTML = '<div><b>محدد المصفوفة det(A) = </b><span style="color:var(--primary); font-size:18px; font-weight:900;">' + fmtNum(d) + '</span></div>' +
            '<div style="font-size:12.5px; color:var(--text-muted); margin-top:4px;">أثر المصفوفة Trace(A) = <b>' + fmtNum(trace) + '</b> • ' + (Math.abs(d) < 1e-10 ? '⚠️ المصفوفة منفردة (ليس لها معكوس)' : '✅ المصفوفة قابلة للعكس (Invertible)') + '</div>';
    } else if (op === 'transpose') {
        const T = A[0].map((_, c) => A.map(r => r[c]));
        out.innerHTML = '<div style="font-weight:900; margin-bottom:6px;">منقول المصفوفة Aᵀ:</div>' + renderMatrixHtml(T);
    } else if (op === 'inv') {
        const inv = invertMatrix(A);
        if (!inv) {
            out.innerHTML = '<div style="color:var(--danger); font-weight:800;">❌ لا يوجد معكوس لأن المحدد det(A) = 0.</div>';
        } else {
            out.innerHTML = '<div style="font-weight:900; margin-bottom:6px;">معكوس المصفوفة A⁻¹ (det = ' + fmtNum(detMatrix(A)) + '):</div>' + renderMatrixHtml(inv);
        }
    } else if (op === 'add') {
        const R = A.map((row, r) => row.map((v, c) => v + B[r][c]));
        out.innerHTML = '<div style="font-weight:900; margin-bottom:6px;">حاصل الجمع A + B:</div>' + renderMatrixHtml(R);
    } else if (op === 'mul') {
        const R = Array.from({ length: size }, (_, r) =>
            Array.from({ length: size }, (_, c) => {
                let sum = 0;
                for (let k = 0; k < size; k++) sum += A[r][k] * B[k][c];
                return sum;
            })
        );
        out.innerHTML = '<div style="font-weight:900; margin-bottom:6px;">حاصل الضرب A × B:</div>' + renderMatrixHtml(R);
    }
};

// ----- Quadratic Equation Solver -----
window.solveEngQuadratic = function() {
    const a = Number(document.getElementById('engQuadA')?.value || 0);
    const b = Number(document.getElementById('engQuadB')?.value || 0);
    const c = Number(document.getElementById('engQuadC')?.value || 0);
    const out = document.getElementById('engQuadResult');
    if (!out) return;

    if (a === 0) {
        if (b === 0) {
            out.innerHTML = '<span style="color:var(--danger);">⚠️ ليست معادلة (a=0 و b=0).</span>';
        } else {
            out.innerHTML = 'معادلة خطية: <b>x = ' + fmtNum(-c / b) + '</b>';
        }
        return;
    }
    const disc = b * b - 4 * a * c;
    if (disc > 0) {
        const x1 = (-b + Math.sqrt(disc)) / (2 * a);
        const x2 = (-b - Math.sqrt(disc)) / (2 * a);
        out.innerHTML = '<div>المميز Δ = b² - 4ac = <b>' + fmtNum(disc) + '</b> (&gt; 0: جذران حقيقيان مختلفان)</div>' +
            '<div style="margin-top:5px; direction:ltr; font-family:monospace; font-size:14.5px; color:var(--primary); font-weight:900;">x₁ = ' + fmtNum(x1) + ' &nbsp;|&nbsp; x₂ = ' + fmtNum(x2) + '</div>';
    } else if (disc === 0) {
        const x = -b / (2 * a);
        out.innerHTML = '<div>المميز Δ = <b>0</b> (جذر حقيقي مكرر)</div>' +
            '<div style="margin-top:5px; direction:ltr; font-family:monospace; font-size:14.5px; color:var(--success); font-weight:900;">x = ' + fmtNum(x) + '</div>';
    } else {
        const re = -b / (2 * a);
        const im = Math.sqrt(-disc) / (2 * a);
        out.innerHTML = '<div>المميز Δ = <b>' + fmtNum(disc) + '</b> (&lt; 0: جذران مركّبان مترافقان)</div>' +
            '<div style="margin-top:5px; direction:ltr; font-family:monospace; font-size:14.5px; color:var(--purple); font-weight:900;">x₁ = ' + fmtNum(re) + ' + ' + fmtNum(im) + 'i &nbsp;|&nbsp; x₂ = ' + fmtNum(re) + ' - ' + fmtNum(im) + 'i</div>';
    }
};

// ----- CS Number System Converter (Bin / Oct / Dec / Hex) -----
window.convertNumberSystems = function(fromBase, rawVal) {
    const val = String(rawVal || '').trim().toUpperCase();
    const elBin = document.getElementById('engNumBin');
    const elOct = document.getElementById('engNumOct');
    const elDec = document.getElementById('engNumDec');
    const elHex = document.getElementById('engNumHex');
    if (!val) {
        [elBin, elOct, elDec, elHex].forEach(el => { if (el) el.value = ''; });
        return;
    }
    const radixMap = { bin: 2, oct: 8, dec: 10, hex: 16 };
    const regexMap = { bin: /^[01]+$/, oct: /^[0-7]+$/, dec: /^\d+$/, hex: /^[0-9A-F]+$/ };
    if (!regexMap[fromBase].test(val)) return;
    const num = parseInt(val, radixMap[fromBase]);
    if (isNaN(num)) return;

    if (fromBase !== 'bin' && elBin) elBin.value = num.toString(2);
    if (fromBase !== 'oct' && elOct) elOct.value = num.toString(8);
    if (fromBase !== 'dec' && elDec) elDec.value = num.toString(10);
    if (fromBase !== 'hex' && elHex) elHex.value = num.toString(16).toUpperCase();
};

function renderEngSubjects() {
    const grid = document.getElementById('engSubjectsGrid');
    if (!grid) return;
    grid.innerHTML = ENG_SUBJECTS.map((s, idx) =>
        '<div class="med-sub-card">' +
            '<div class="med-sub-head">' +
                '<div class="med-sub-ico" style="background:' + s.color + ';">' + s.icon + '</div>' +
                '<div><h4>' + escapeHtml(s.title) + '</h4><small>' + escapeHtml(s.en) + '</small></div>' +
            '</div>' +
            '<p class="med-sub-desc">' + escapeHtml(s.desc) + '</p>' +
            '<div class="med-sub-actions">' +
                '<button type="button" class="med-mini-btn" onclick="askEngSubjectAi(' + idx + ', \'chat\')">🤖 اسأل المعلم</button>' +
                '<button type="button" class="med-mini-btn is-board" onclick="askEngSubjectAi(' + idx + ', \'board\')">🧑‍🏫 على السبورة</button>' +
            '</div>' +
        '</div>'
    ).join('');
}

window.askEngSubjectAi = function(idx, mode) {
    const s = ENG_SUBJECTS[idx];
    if (s) askAiFromUniversity(s.prompt, mode);
};

function renderEngQuizzes() {
    const grid = document.getElementById('engQuizzesGrid');
    if (!grid) return;
    grid.innerHTML = ENG_QUIZZES.map((item, qIdx) =>
        '<div class="med-case-card">' +
            '<span class="med-case-badge" style="background:var(--primary-light); color:var(--primary);">' + escapeHtml(item.badge) + '</span>' +
            '<p class="med-case-scenario">' + escapeHtml(item.q) + '</p>' +
            '<div class="med-case-opts" id="engQuizOpts_' + qIdx + '">' +
                item.options.map((opt, oIdx) =>
                    '<button type="button" class="med-case-opt" onclick="answerEngQuiz(' + qIdx + ',' + oIdx + ',this)">' + escapeHtml(opt) + '</button>'
                ).join('') +
            '</div>' +
            '<div class="med-case-exp" id="engQuizExp_' + qIdx + '"></div>' +
        '</div>'
    ).join('');
}

window.answerEngQuiz = function(qIdx, oIdx, btnEl) {
    const item = ENG_QUIZZES[qIdx];
    if (!item) return;
    const opts = document.querySelectorAll('#engQuizOpts_' + qIdx + ' .med-case-opt');
    opts.forEach(b => b.disabled = true);
    const exp = document.getElementById('engQuizExp_' + qIdx);
    if (oIdx === item.answer) {
        btnEl.classList.add('is-correct');
        if (exp) exp.innerHTML = '<b style="color:var(--success);">✅ إجابة صحيحة!</b> ' + escapeHtml(item.explanation);
    } else {
        btnEl.classList.add('is-wrong');
        if (opts[item.answer]) opts[item.answer].classList.add('is-correct');
        if (exp) exp.innerHTML = '<b style="color:var(--danger);">❌ إجابة غير دقيقة.</b> ' + escapeHtml(item.explanation);
        if (typeof window.recordStudentMistake === 'function') {
            window.recordStudentMistake({
                q: item.q,
                subject: 'الهندسة — ' + item.badge,
                options: item.options,
                correctIndex: item.answer,
                userAnswer: item.options[oIdx] || '',
                correctAnswer: item.options[item.answer] || '',
                explanation: item.explanation,
                source: 'quiz',
                sourceTitle: 'تحديات قسم الهندسة'
            });
        }
    }
    if (exp) exp.style.display = 'block';
};

// =========================================================================
// PART B: PHARMACY & PHARMACOLOGY LAB (قسم الصيدلة والعلوم الدوائية)
// =========================================================================
const PHARM_DRUGS = [
    { id: 'warfarin', name: 'Warfarin (وارفارين — مميّع دم)' },
    { id: 'aspirin', name: 'Aspirin / NSAIDs (أسبرين / مسكنات مضادة للالتهاب)' },
    { id: 'clarithromycin', name: 'Clarithromycin (كلاريثروميسين — ماكروليد)' },
    { id: 'simvastatin', name: 'Simvastatin (سيمفاستاتين — خافض كوليسترول)' },
    { id: 'acei', name: 'ACE Inhibitors (مثل Enalapril / Lisinopril)' },
    { id: 'spironolactone', name: 'Spironolactone (سبيرونولاكتون — مدرّ حافظ للبوتاسيوم)' },
    { id: 'ciprofloxacin', name: 'Ciprofloxacin (سيبروفلوكساسين — فلوروكينولون)' },
    { id: 'iron_calcium', name: 'Iron / Calcium / Antacids (حديد / كالسيوم / مضادات حموضة)' },
    { id: 'omeprazole', name: 'Omeprazole (أوميبرازول — مثبط مضخة البروتون)' },
    { id: 'clopidogrel', name: 'Clopidogrel (كلوبيدوجريل — مضاد صفائح)' },
    { id: 'metronidazole', name: 'Metronidazole (ميترونيدازول — فلاجيل)' },
    { id: 'digoxin', name: 'Digoxin (ديجوكسين — مقوّي لعضلة القلب)' },
    { id: 'amiodarone', name: 'Amiodarone (أميودارون — مضاد اضطراب النظم)' },
    { id: 'beta_blocker', name: 'Beta-Blockers (مثل Propranolol / Atenolol)' },
    { id: 'verapamil', name: 'Verapamil (فيراباميل — حاصر قنوات الكالسيوم)' },
    { id: 'metformin', name: 'Metformin (ميتفورمين — منظم السكر)' }
];

const PHARM_INTERACTIONS = [
    {
        a: 'warfarin', b: 'aspirin', severity: 'major',
        title: '🔴 تفاعل خطير — ارتفاع شديد لخطر النزيف',
        mechanism: 'الأسبرين ومضادات الالتهاب (NSAIDs) تثبّط تجمّع الصفائح وتهيّج الغشاء المخاطي للمعدة وتزيح الوارفارين من بروتينات البلازما، مما يرفع الـ INR ويضاعف خطر النزيف الهضمي والدماغي.',
        management: 'تجنب الجمع بينهما إلا بضرورة قلبية صارمة تحت إشراف الطبيب، مع استخدام باراسيتامول كمسكّن بديل ومراقبة لصيقة لفحص INR.'
    },
    {
        a: 'clarithromycin', b: 'simvastatin', severity: 'major',
        title: '🔴 تفاعل ممنوع (Contraindicated) — خطر انحلال العضلات',
        mechanism: 'الكلاريثروميسين مثبط قوي لإنزيم CYP3A4 المسؤول عن استقلاب السيمفاستاتين، مما يرفع تركيز الستاتين بالدم أضعافاً ويسبب التهاب وانحلال العضلات (Rhabdomyolysis).',
        management: 'يُمنع الجمع تماماً: إما إيقاف السيمفاستاتين مؤقتاً طوال فترة المضاد الحيوي أو استبدال الكلاريثروميسين بـ Azithromycin (لا يثبط CYP3A4).'
    },
    {
        a: 'acei', b: 'spironolactone', severity: 'major',
        title: '🔴 تفاعل خطير — فرط بوتاسيوم الدم (Hyperkalemia)',
        mechanism: 'كلا الدواءين يقللان من إفراز الألدوستيرون وإطراح البوتاسيوم عبر الكلى، مما قد يؤدي لارتفاع خطير في بوتاسيوم الدم واضطراب نظم القلب.',
        management: 'إذا استدعت حالة فشل القلب الجمع بينهما، يجب البدء بجرعات منخفضة مع مراقبة دورية لمستوى البوتاسيوم (K+) ووظائف الكلى (Creatinine).'
    },
    {
        a: 'ciprofloxacin', b: 'iron_calcium', severity: 'moderate',
        title: '🟠 تفاعل متوسط — فشل امتصاص المضاد الحيوي (Chelation)',
        mechanism: 'الأيونات ثنائية وثلاثية التكافؤ (الحديد، الكالسيوم، المغنيسيوم والألمنيوم) ترتبط بالسيبروفلوكساسين في المعدة وتكوّن معقدات غير قابلة للامتصاص فتفشل المعالجة.',
        management: 'الفصل الزمني الإلزامي: يُؤخذ السيبروفلوكساسين قبل المكملات بساعتين على الأقل أو بعدها بـ 4 إلى 6 ساعات.'
    },
    {
        a: 'omeprazole', b: 'clopidogrel', severity: 'major',
        title: '🔴 تفاعل خطير — فقدان فعالية مضاد التجلط',
        mechanism: 'الكلوبيدوجريل دواء أولي (Prodrug) يحتاج إنزيم CYP2C19 لتنشيطه؛ الأوميبرازول يثبط هذا الإنزيم فيضعف الحماية من الجلطات القلبية.',
        management: 'استبدل الأوميبرازول بـ Pantoprazole الذي يمتلك أقل تأثير على إنزيم CYP2C19.'
    },
    {
        a: 'warfarin', b: 'metronidazole', severity: 'major',
        title: '🔴 تفاعل خطير — تضاعف سيولة الدم (ارتفاع INR)',
        mechanism: 'الميترونيدازول يثبط إنزيم CYP2C9 المسؤول عن تكسير المتماكب الفعال (S-Warfarin) في الكبد مما يؤدي لتراكم الوارفارين وخطر النزيف.',
        management: 'مراقبة فورية للـ INR وتقليل جرعة الوارفارين بنسبة 25–35% تحت إشراف الطبيب طوال فترة العلاج.'
    },
    {
        a: 'digoxin', b: 'amiodarone', severity: 'major',
        title: '🔴 تفاعل خطير — تسمم الديجوكسين (Digoxin Toxicity)',
        mechanism: 'الأميودارون يثبط ناقل P-glycoprotein ويقلل الإطراح الكلوي للديجوكسين، فيرفع مستواه بالدم بنسبة 70–100% مسبباً غثياناً ورؤية صفراء واضطراب نظم قلبي.',
        management: 'تخفيض جرعة الديجوكسين إلى النصف (50%) فور بدء الأميودارون مع متابعة مستوى الديجوكسين بالدم.'
    },
    {
        a: 'beta_blocker', b: 'verapamil', severity: 'major',
        title: '🔴 تفاعل خطير — بطء قلب شديد وإحصار أذيني بطيني',
        mechanism: 'تأثير تثبيطي مزدوج على العقدة الجيبية والأذينية البطينية (SA & AV Nodes) مما يسبب Bradycardia حادة وهبوط ضغط وفشل قلب.',
        management: 'تجنب الجمع بينهما، وفي حال الحاجة لحاصر كالسيوم مع حاصر بيتا يُفضّل اختيار Amlodipine (من مجموعة Dihydropyridines).'
    },
    {
        a: 'acei', b: 'aspirin', severity: 'moderate',
        title: '🟠 تفاعل متوسط — إضعاف خفض الضغط وإجهاد الكلى',
        mechanism: 'الـ NSAIDs تثبط البروستاجلاندينات الموسّعة للشريان الكلوي الوارد بينما يوسّع ACEI الشريان الصادر، مما يخفض معدل الترشيح الكبيبي (GFR) ويرفع الضغط.',
        management: 'تجنب المسكنات لفترات طويلة مع مرضى الضغط والكلى، واللجوء للباراسيتامول أو أقل جرعة لأقصر مدة مع شرب سوائل كافية.'
    }
];

const PHARM_CLASSES = [
    {
        icon: '🦠', color: 'linear-gradient(135deg,#059669,#10b981)',
        title: 'البيتالاكتام (Beta-Lactams)', en: 'Amoxicillin, Ceftriaxone, Meropenem',
        moa: 'تثبيط بناء الجدار الخلوي البكتيري عبر الارتباط بـ PBPs (قاتلة للبكتيريا Bactericidal).',
        sideEffects: 'حساسية (Anaphylaxis/طفح جلدي)، إسهال. يُحذر من الحساسية المتصالبة في الصدمة التحسسية.',
        prompt: 'اشرح لي تصنيف مضادات البيتالاكتام (البنسلينات والسيفالوسبورينات) وآلية عملها وأهم الفروقات السريرية بين أجيال السيفالوسبورين.'
    },
    {
        icon: '❤️', color: 'linear-gradient(135deg,#dc2626,#f97316)',
        title: 'مثبطات الإنزيم المحول (ACE Inhibitors)', en: 'Enalapril, Lisinopril, Captopril',
        moa: 'منع تحوّل Angiotensin I إلى II مما يوسّع الأوعية ويقلل الألدوستيرون ويحمي الكلى لدى مرضى السكري.',
        sideEffects: 'سعال جاف مزمن (بسبب تراكم Bradykinin)، فرط بوتاسيوم، وذمة وعائية. ممنوعة في الحمل (Teratogenic).',
        prompt: 'اشرح لي آلية عمل ACE Inhibitors ولماذا تسبب السعال الجاف ومتى نستبدلها بـ ARBs مثل Losartan.'
    },
    {
        icon: '🧪', color: 'linear-gradient(135deg,#2563eb,#06b6d4)',
        title: 'مثبطات مضخة البروتون (PPIs)', en: 'Omeprazole, Pantoprazole, Esomeprazole',
        moa: 'تثبيط غير عكوس لمضخة H+/K+ ATPase في الخلايا الجدارية للمعدة؛ تُؤخذ قبل الإفطار بـ 30–60 دقيقة.',
        sideEffects: 'الاستخدام المزمن قد يسبب نقص B12 والمغنيسيوم وزيادة خطر الكسور وعدوى C. difficile.',
        prompt: 'اشرح لي مثبطات مضخة البروتون (PPIs)، أفضل وقت لتناولها، والفروق الدوائية بين Omeprazole و Pantoprazole.'
    },
    {
        icon: '🩸', color: 'linear-gradient(135deg,#8b5cf6,#ec4899)',
        title: 'خافضات السكر الفموية (Biguanides)', en: 'Metformin (الخط الأول للسكري النوع 2)',
        moa: 'يقلل تصنيع الجلوكوز في الكبد (Gluconeogenesis) ويزيد حساسية الأنسجة للأنسولين بدون التسبب بهبوط سكر.',
        sideEffects: 'اضطرابات هضمية (تقل بتناوله مع الطعام)، نقص فيتامين B12، ويُمنع عند هبوط eGFR أقل من 30.',
        prompt: 'اشرح لي آلية عمل الميتفورمين (Metformin) ولماذا هو الخيار الأول للسكري من النوع الثاني وما هي موانع استعماله.'
    },
    {
        icon: '💊', color: 'linear-gradient(135deg,#d97706,#f59e0b)',
        title: 'الستاتينات (Statins)', en: 'Atorvastatin, Rosuvastatin, Simvastatin',
        moa: 'تثبيط إنزيم HMG-CoA Reductase في الكبد مما يخفض LDL الكوليسترول ويستقر اللويحات الشريانية.',
        sideEffects: 'آلام عضلية (Myopathy)، ارتفاع إنزيمات الكبد؛ Simvastatin يُؤخذ مساءً بينما Atorvastatin في أي وقت.',
        prompt: 'اشرح لي آلية عمل أدوية الستاتين (Statins) ولماذا يُفضل تناول بعضها في المساء وأهم تفاعلاتها الدوائية.'
    },
    {
        icon: '💧', color: 'linear-gradient(135deg,#0284c7,#0ea5e9)',
        title: 'مدرات العروة (Loop Diuretics)', en: 'Furosemide (Lasix), Bumetanide',
        moa: 'تثبيط ناقل Na+/K+/2Cl- في الطرف الصاعد السميك لثنية هنلي — أقوى المدرّات لعلاج الوذمة وفشل القلب.',
        sideEffects: 'نقص البوتاسيوم (Hypokalemia)، جفاف، ارتفاع حمض اليوريك (نقرس)، وسمّية أذنية بالجرعات الوريدية العالية.',
        prompt: 'اشرح لي مدرات البول (Loop vs Thiazide vs Potassium-sparing) وأثر كل مجموعة على أملاح الدم.'
    }
];

const PHARM_CASES = [
    {
        badge: 'صرف وصفة • التفاعلات الدوائية',
        scenario: 'مريض قلب يتناول Clopidogrel بعد تركيب دعامة شريانية، وجاء يطلب دواءً لحموضة المعدة. أي خيار هو الأكثر أماناً صيدلانياً؟',
        options: ['Omeprazole 20mg', 'Esomeprazole 40mg', 'Pantoprazole 40mg', 'Cimetidine 400mg'],
        answer: 2,
        explanation: 'Pantoprazole هو الأفضل لأنه أقل مثبطات مضخة البروتون تثبيطاً لإنزيم CYP2C19 اللازم لتنشيط Clopidogrel.'
    },
    {
        badge: 'تثقيف دوائي • Pregnancy Safety',
        scenario: 'سيدة حامل في الشهر الرابع تعاني من ارتفاع ضغط الدم. أي دواء من التالي يُعد ممنوعاً تماماً أثناء الحمل؟',
        options: ['Methyldopa', 'Labetalol', 'Nifedipine', 'Enalapril (ACE Inhibitor)'],
        answer: 3,
        explanation: 'مثبطات الإنزيم المحول (ACE Inhibitors) مثل Enalapril ممنوعة تماماً في الحمل لأنها تسبب تشوهات كلوية ونقص السائل الأمنيوسي للجنين.'
    },
    {
        badge: 'حساب جرعة أطفال • Pediatrics',
        scenario: 'طفل وزنه 15 كجم وُصف له Amoxicillin بجرعة 45 مجم/كجم/يوم مقسّمة كل 12 ساعة (مرتين يومياً). كم الجرعة الواحدة بالمليغرام تقريباً؟',
        options: ['150 مجم كل 12 ساعة', '337.5 مجم كل 12 ساعة', '675 مجم كل 12 ساعة', '900 مجم كل 12 ساعة'],
        answer: 1,
        explanation: 'الجرعة اليومية الكلية = 15 × 45 = 675 مجم/يوم، وبالتقسيم على جرعتين يومياً تصبح الجرعة الواحدة 337.5 مجم.'
    }
];

window.openPharmacyHub = function(fromScreen) {
    uniPharmReturnScreen = fromScreen || 'grades-view';
    const backBtn = document.getElementById('pharmHubBackBtn');
    if (backBtn) backBtn.innerText = uniPharmReturnScreen === 'subjects-view' ? '→ المستوى الجامعي' : '→ الصفوف';
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen('pharmacy-hub-view');
    }
    if (!uniPharmInitDone) {
        uniPharmInitDone = true;
        populatePharmDrugSelects();
        renderPharmClasses('');
        renderPharmCases();
        window.checkDrugInteraction();
        window.calcPediatricDose();
    }
};

window.goBackFromPharmacyHub = function() {
    if (typeof window.switchStudentScreen === 'function') {
        window.switchStudentScreen(uniPharmReturnScreen || 'grades-view');
    }
};

window.switchPharmTab = function(tabName, btnEl) {
    document.querySelectorAll('#pharmacy-hub-view .med-tab-btn').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    document.querySelectorAll('#pharmacy-hub-view .med-tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById('pharm-pane-' + tabName)?.classList.add('active');
};

function populatePharmDrugSelects() {
    const selA = document.getElementById('pharmDrugA');
    const selB = document.getElementById('pharmDrugB');
    if (!selA || !selB) return;
    const opts = PHARM_DRUGS.map(d => '<option value="' + d.id + '">' + escapeHtml(d.name) + '</option>').join('');
    selA.innerHTML = opts;
    selB.innerHTML = opts;
    selA.value = 'warfarin';
    selB.value = 'aspirin';
}

window.checkDrugInteraction = function() {
    const a = document.getElementById('pharmDrugA')?.value || '';
    const b = document.getElementById('pharmDrugB')?.value || '';
    const box = document.getElementById('pharmInteractionResult');
    if (!box) return;

    if (!a || !b || a === b) {
        box.innerHTML = '<div class="pharm-res-card is-safe">ℹ️ اختر دواءين مختلفين من القائمتين بالأعلى لفحص التفاعل الدوائي بينهما.</div>';
        return;
    }

    const found = PHARM_INTERACTIONS.find(it => (it.a === a && it.b === b) || (it.a === b && it.b === a));
    const nameA = (PHARM_DRUGS.find(d => d.id === a) || {}).name || a;
    const nameB = (PHARM_DRUGS.find(d => d.id === b) || {}).name || b;

    if (found) {
        const cls = found.severity === 'major' ? 'is-major' : 'is-moderate';
        box.innerHTML =
            '<div class="pharm-res-card ' + cls + '">' +
                '<div style="font-size:15.5px; font-weight:900; margin-bottom:6px;">' + escapeHtml(found.title) + '</div>' +
                '<div style="font-size:12.5px; line-height:1.65; margin-bottom:7px;"><b>🔬 الآلية الدوائية:</b> ' + escapeHtml(found.mechanism) + '</div>' +
                '<div style="font-size:12.5px; line-height:1.65; margin-bottom:10px;"><b>✅ التصرف الصيدلاني والبديل:</b> ' + escapeHtml(found.management) + '</div>' +
                '<button type="button" class="med-mini-btn" style="width:100%;" onclick="askAiAboutSelectedInteraction()">🤖 اسأل المعلم الذكي عن تفاصيل هذا التفاعل</button>' +
            '</div>';
    } else {
        box.innerHTML =
            '<div class="pharm-res-card is-safe">' +
                '<div style="font-size:15px; font-weight:900; color:var(--success); margin-bottom:5px;">🟢 لا يوجد تفاعل خطير مسجّل بين هذين الدواءين في القاعدة الأساسية</div>' +
                '<div style="font-size:12.5px; color:var(--text-muted); line-height:1.6; margin-bottom:9px;">بين: <b>' + escapeHtml(nameA) + '</b> و <b>' + escapeHtml(nameB) + '</b>. راعِ دائماً وظائف الكلى والكبد وتوقيت الجرعات، أو اسأل المعلم الذكي للتأكد السريري الأوسع.</div>' +
                '<button type="button" class="med-mini-btn" style="width:100%;" onclick="askAiAboutSelectedInteraction()">🤖 تحقق بالتفصيل من المعلم الذكي</button>' +
            '</div>';
    }
};

window.askAiAboutSelectedInteraction = function() {
    const a = document.getElementById('pharmDrugA')?.value || '';
    const b = document.getElementById('pharmDrugB')?.value || '';
    const nameA = (PHARM_DRUGS.find(d => d.id === a) || {}).name || a;
    const nameB = (PHARM_DRUGS.find(d => d.id === b) || {}).name || b;
    askAiFromUniversity('اشرح لي بالتفصيل الصيدلاني هل يوجد تفاعل دوائي بين ' + nameA + ' و ' + nameB + '، وما هي الآلية الدوائية والتصرف السريري الصحيح؟', 'chat');
};

window.calcPediatricDose = function() {
    const weight = Number(document.getElementById('pharmWeightKg')?.value || 0);
    const dosePerKg = Number(document.getElementById('pharmDosePerKg')?.value || 0);
    const freq = Math.max(1, Number(document.getElementById('pharmFreq')?.value || 3));
    const concMg = Number(document.getElementById('pharmConcMg')?.value || 250);
    const concMl = Number(document.getElementById('pharmConcMl')?.value || 5);
    const out = document.getElementById('pharmPedResult');
    if (!out) return;

    if (weight <= 0 || dosePerKg <= 0 || concMg <= 0 || concMl <= 0) {
        out.innerHTML = '<span style="color:var(--danger);">أدخل قيماً موجبة صحيحة لحساب الجرعة.</span>';
        return;
    }
    const dailyMg = weight * dosePerKg;
    const singleMg = dailyMg / freq;
    const singleMl = (singleMg * concMl) / concMg;
    const hrs = Math.round(24 / freq);

    out.innerHTML =
        '<div class="pharm-dose-grid">' +
            '<div class="pharm-dose-box"><small>الجرعة اليومية الكلية</small><b>' + fmtNum(dailyMg) + ' mg/day</b></div>' +
            '<div class="pharm-dose-box"><small>الجرعة الواحدة (كل ' + hrs + ' س)</small><b>' + fmtNum(singleMg) + ' mg</b></div>' +
            '<div class="pharm-dose-box is-hl"><small>حجم الشراب لكل جرعة</small><b>' + fmtNum(singleMl) + ' mL</b></div>' +
        '</div>';
};

window.calcIvDripRate = function() {
    const vol = Number(document.getElementById('pharmIvVol')?.value || 0);
    const hrs = Number(document.getElementById('pharmIvHrs')?.value || 0);
    const dropFactor = Number(document.getElementById('pharmIvFactor')?.value || 20);
    const out = document.getElementById('pharmIvResult');
    if (!out) return;
    if (vol <= 0 || hrs <= 0) {
        out.innerHTML = '<span style="color:var(--danger);">أدخل حجم المحلول والزمن بالساعات بشكل صحيح.</span>';
        return;
    }
    const mlPerHr = vol / hrs;
    const gttPerMin = (vol * dropFactor) / (hrs * 60);
    out.innerHTML =
        '<div class="pharm-dose-grid" style="grid-template-columns:1fr 1fr;">' +
            '<div class="pharm-dose-box"><small>معدل التسريب</small><b>' + fmtNum(mlPerHr) + ' mL/hr</b></div>' +
            '<div class="pharm-dose-box is-hl"><small>عدد القطرات بالدقيقة</small><b>' + Math.round(gttPerMin) + ' قطرة/دقيقة</b></div>' +
        '</div>';
};

window.renderPharmClasses = function(queryStr) {
    const grid = document.getElementById('pharmClassesGrid');
    if (!grid) return;
    const q = String(queryStr || '').trim().toLowerCase();
    const list = PHARM_CLASSES.filter(c =>
        !q || c.title.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.moa.toLowerCase().includes(q)
    );
    grid.innerHTML = list.map((c, idx) =>
        '<div class="med-sub-card">' +
            '<div class="med-sub-head">' +
                '<div class="med-sub-ico" style="background:' + c.color + ';">' + c.icon + '</div>' +
                '<div><h4>' + escapeHtml(c.title) + '</h4><small>' + escapeHtml(c.en) + '</small></div>' +
            '</div>' +
            '<div class="med-sub-desc"><b>⚙️ الآلية:</b> ' + escapeHtml(c.moa) + '<br><b>⚠️ الأعراض والتحذيرات:</b> ' + escapeHtml(c.sideEffects) + '</div>' +
            '<div class="med-sub-actions">' +
                '<button type="button" class="med-mini-btn" onclick="askPharmClassAi(' + PHARM_CLASSES.indexOf(c) + ', \'chat\')">🤖 اسأل المعلم</button>' +
                '<button type="button" class="med-mini-btn is-board" onclick="askPharmClassAi(' + PHARM_CLASSES.indexOf(c) + ', \'board\')">🧑‍🏫 على السبورة</button>' +
            '</div>' +
        '</div>'
    ).join('') || '<div style="grid-column:1/-1; text-align:center; color:var(--text-muted); font-weight:700; padding:18px;">لا توجد نتائج مطابقة للبحث.</div>';
};

window.askPharmClassAi = function(idx, mode) {
    const c = PHARM_CLASSES[idx];
    if (c) askAiFromUniversity(c.prompt, mode);
};

function renderPharmCases() {
    const grid = document.getElementById('pharmCasesGrid');
    if (!grid) return;
    grid.innerHTML = PHARM_CASES.map((c, cIdx) =>
        '<div class="med-case-card">' +
            '<span class="med-case-badge" style="background:var(--success-light); color:var(--success);">' + escapeHtml(c.badge) + '</span>' +
            '<p class="med-case-scenario">' + escapeHtml(c.scenario) + '</p>' +
            '<div class="med-case-opts" id="pharmCaseOpts_' + cIdx + '">' +
                c.options.map((opt, oIdx) =>
                    '<button type="button" class="med-case-opt" onclick="answerPharmCase(' + cIdx + ',' + oIdx + ',this)">' + escapeHtml(opt) + '</button>'
                ).join('') +
            '</div>' +
            '<div class="med-case-exp" id="pharmCaseExp_' + cIdx + '"></div>' +
        '</div>'
    ).join('');
}

window.answerPharmCase = function(cIdx, oIdx, btnEl) {
    const item = PHARM_CASES[cIdx];
    if (!item) return;
    const opts = document.querySelectorAll('#pharmCaseOpts_' + cIdx + ' .med-case-opt');
    opts.forEach(b => b.disabled = true);
    const exp = document.getElementById('pharmCaseExp_' + cIdx);
    if (oIdx === item.answer) {
        btnEl.classList.add('is-correct');
        if (exp) exp.innerHTML = '<b style="color:var(--success);">✅ قرار صيدلاني سليم!</b> ' + escapeHtml(item.explanation);
    } else {
        btnEl.classList.add('is-wrong');
        if (opts[item.answer]) opts[item.answer].classList.add('is-correct');
        if (exp) exp.innerHTML = '<b style="color:var(--danger);">❌ قرار غير دقيق.</b> ' + escapeHtml(item.explanation);
        if (typeof window.recordStudentMistake === 'function') {
            window.recordStudentMistake({
                q: item.scenario,
                subject: 'الصيدلة — ' + item.badge,
                options: item.options,
                correctIndex: item.answer,
                userAnswer: item.options[oIdx] || '',
                correctAnswer: item.options[item.answer] || '',
                explanation: item.explanation,
                source: 'quiz',
                sourceTitle: 'حالات قسم الصيدلة'
            });
        }
    }
    if (exp) exp.style.display = 'block';
};
