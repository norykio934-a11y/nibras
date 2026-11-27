// Nibras Al-Maarefah — Smart AI Teacher, Whiteboard, Diagrams & Camera Solver Module
import {
    db,
    currentLoggedInUser,
    reverseGradeNames,
    escapeHtml,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    increment
} from './core.js';

        // ===== V23.5: Smart Teacher AI Assistant — Same-Origin Free Arabic Audio (/.netlify/functions/tts) + Native Fallback 🤖🎤🔊 =====
        let aiChatHistory = [];
        let aiIsLoading = false;
        let aiSoundEnabled = localStorage.getItem('nibras_ai_sound') !== 'disabled';
        let aiSpeechRecognition = null;
        let aiIsListening = false;
        let aiMicSentFinal = false;
        let aiSpeechSessionId = 0;
        let aiActiveUtterance = null;
        let aiSpeechWatchdog = null;
        let aiAudioUnlocked = false;
        let aiServerTtsUnavailable = false;
        let aiTtsAudio = null;

        const AI_SEND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
        const SILENT_WAV_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

        function ensureTtsAudioElement() {
            if (!aiTtsAudio) {
                aiTtsAudio = new Audio();
                aiTtsAudio.preload = 'auto';
            }
            return aiTtsAudio;
        }

        function unlockAiAudioAndSpeech() {
            if (!aiAudioUnlocked) {
                aiAudioUnlocked = true;
                try {
                    const audio = ensureTtsAudioElement();
                    audio.src = SILENT_WAV_URI;
                    audio.muted = true;
                    const p = audio.play();
                    if (p && typeof p.then === 'function') {
                        p.then(() => {
                            audio.pause();
                            audio.muted = false;
                            audio.currentTime = 0;
                        }).catch(() => {
                            audio.muted = false;
                        });
                    } else {
                        audio.muted = false;
                    }
                } catch (e) {}
            }

            if ('speechSynthesis' in window) {
                try {
                    window.speechSynthesis.getVoices();
                    window.speechSynthesis.resume();
                } catch (e) {}
            }
        }

        window.autoResizeAiInput = function(el) {
            if (!el) return;
            el.style.height = 'auto';
            el.style.height = Math.min(el.scrollHeight, 128) + 'px';
        };

        function updateAiSoundBtnUI() {
            const btn = document.getElementById('aiSoundToggleBtn');
            if (btn) {
                btn.innerText = aiSoundEnabled ? '🔊 الصوت' : '🔇 مكتوم';
                btn.classList.toggle('sound-on', aiSoundEnabled);
                btn.classList.toggle('sound-off', !aiSoundEnabled);
                btn.title = aiSoundEnabled ? 'كتم القراءة الصوتية التلقائية' : 'تفعيل القراءة الصوتية التلقائية';
            }
            const fsBtn = document.getElementById('wbFsSoundBtn');
            if (fsBtn) {
                fsBtn.innerText = aiSoundEnabled ? '🔊' : '🔇';
                fsBtn.title = aiSoundEnabled ? 'كتم الصوت' : 'تفعيل الصوت';
            }
        }

        function setAiVoiceStatus(mode, text) {
            const bar = document.getElementById('aiVoiceStatus');
            if (!bar) return;
            if (!mode) {
                bar.style.display = 'none';
                bar.classList.remove('listening-bar');
                bar.innerHTML = '';
                return;
            }
            bar.style.display = 'flex';
            bar.classList.toggle('listening-bar', mode === 'listening');
            const stopAction = mode === 'listening' ? 'stopAiMic()' : 'stopAiSpeaking()';
            bar.innerHTML = `
                <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                    <span class="ai-voice-eq"><i></i><i></i><i></i><i></i></span>
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(text)}</span>
                </div>
                <button type="button" class="ai-voice-stop-btn" onclick="${stopAction}">إيقاف ⏹</button>`;
        }

        window.stopAiSpeaking = function() {
            aiSpeechSessionId++;
            if (aiSpeechWatchdog) { clearTimeout(aiSpeechWatchdog); aiSpeechWatchdog = null; }
            aiActiveUtterance = null;

            if ('speechSynthesis' in window) {
                try {
                    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
                        window.speechSynthesis.cancel();
                    }
                } catch (e) {}
            }
            if (aiTtsAudio) {
                try {
                    aiTtsAudio.onended = null;
                    aiTtsAudio.onerror = null;
                    aiTtsAudio.pause();
                    aiTtsAudio.currentTime = 0;
                } catch (e) {}
            }
            if (!aiIsListening) setAiVoiceStatus('', '');
        };

        window.toggleAiSound = function() {
            unlockAiAudioAndSpeech();
            aiSoundEnabled = !aiSoundEnabled;
            localStorage.setItem('nibras_ai_sound', aiSoundEnabled ? 'enabled' : 'disabled');
            updateAiSoundBtnUI();
            if (!aiSoundEnabled) {
                stopAiSpeaking();
                showToast('🔇 تم كتم الصوت التلقائي للمعلم الذكي.', 'warning');
            } else {
                showToast('🔊 تم تفعيل القراءة الصوتية للمعلم الذكي!', 'success');
            }
        };

        function cleanTextForSpeech(text) {
            return String(text || '')
                .replace(/https?:\/\/\S+/g, '')
                .replace(/[*#_`~>|•]/g, ' ')
                .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ' ')
                .replace(/[\u2600-\u27BF]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }

        function splitSpeechChunks(text, maxLen = 155) {
            const chunks = [];
            const rawParts = text.match(/[^.؟!،\n]+[.؟!،\n]?/g) || [text];
            let current = '';
            for (const raw of rawParts) {
                const s = raw.trim();
                if (!s) continue;
                if ((current + ' ' + s).trim().length <= maxLen) {
                    current = (current + ' ' + s).trim();
                } else {
                    if (current) chunks.push(current);
                    if (s.length <= maxLen) {
                        current = s;
                    } else {
                        const words = s.split(/\s+/);
                        let part = '';
                        for (const w of words) {
                            if ((part + ' ' + w).trim().length <= maxLen) {
                                part = (part + ' ' + w).trim();
                            } else {
                                if (part) chunks.push(part);
                                part = w;
                            }
                        }
                        current = part;
                    }
                }
            }
            if (current) chunks.push(current);
            return chunks;
        }

        function pickArabicVoice() {
            if (!('speechSynthesis' in window)) return null;
            const voices = window.speechSynthesis.getVoices() || [];
            const norm = (v) => (v.lang || '').toLowerCase().replace('_', '-');
            const arVoices = voices.filter(v => norm(v).startsWith('ar') || /arab/i.test(v.name || ''));
            if (!arVoices.length) return null;
            return arVoices.find(v => norm(v) === 'ar-sa' && v.localService)
                || arVoices.find(v => norm(v) === 'ar-eg' && v.localService)
                || arVoices.find(v => v.localService)
                || arVoices.find(v => norm(v) === 'ar-sa')
                || arVoices[0];
        }

        // Fallback engine: Synchronous Native Browser SpeechSynthesis
        function speakWithNativeSynthesis(chunks, startIdx, mySession, forceSpeak, onDone = null) {
            if (mySession !== aiSpeechSessionId) return;
            if (!('speechSynthesis' in window)) {
                if (!aiIsListening) setAiVoiceStatus('', '');
                if (forceSpeak) {
                    showToast('⚠️ لتشغيل الصوت على هذا الهاتف، أضف ملف netlify/functions/tts.js إلى مشروعك.', 'warning');
                }
                if (typeof onDone === 'function') onDone(false);
                return;
            }

            const arVoice = pickArabicVoice();
            let idx = startIdx;
            let errorShown = false;

            const showOnceError = () => {
                if (errorShown) return;
                errorShown = true;
                if (!aiIsListening) setAiVoiceStatus('', '');
                if (forceSpeak) {
                    showToast('⚠️ الهاتف لا يحتوي على حزمة النطق العربية. أضف ملف netlify/functions/tts.js ليعمل الصوت على كل الهواتف.', 'warning');
                }
                if (typeof onDone === 'function') onDone(false);
            };

            setAiVoiceStatus('speaking', 'المعلم الذكي يتحدث الآن...');

            const speakNext = () => {
                if (mySession !== aiSpeechSessionId) return;
                if (idx >= chunks.length) {
                    aiActiveUtterance = null;
                    if (!aiIsListening) setAiVoiceStatus('', '');
                    if (typeof onDone === 'function') onDone(true);
                    return;
                }

                const chunkText = chunks[idx++];
                const utter = new SpeechSynthesisUtterance(chunkText);
                aiActiveUtterance = utter;
                utter.lang = (arVoice && arVoice.lang) ? arVoice.lang : 'ar-SA';
                if (arVoice) utter.voice = arVoice;
                utter.rate = 1.0;
                utter.pitch = 1.0;
                utter.volume = 1.0;

                let started = false;
                if (aiSpeechWatchdog) clearTimeout(aiSpeechWatchdog);
                aiSpeechWatchdog = setTimeout(() => {
                    if (mySession === aiSpeechSessionId && !started) {
                        try { window.speechSynthesis.cancel(); } catch (e) {}
                        showOnceError();
                    }
                }, 2200);

                utter.onstart = () => {
                    if (mySession !== aiSpeechSessionId) return;
                    started = true;
                    if (aiSpeechWatchdog) { clearTimeout(aiSpeechWatchdog); aiSpeechWatchdog = null; }
                };

                utter.onend = () => {
                    if (mySession !== aiSpeechSessionId) return;
                    if (aiSpeechWatchdog) { clearTimeout(aiSpeechWatchdog); aiSpeechWatchdog = null; }
                    speakNext();
                };

                utter.onerror = (ev) => {
                    if (mySession !== aiSpeechSessionId) return;
                    if (aiSpeechWatchdog) { clearTimeout(aiSpeechWatchdog); aiSpeechWatchdog = null; }
                    if (ev && (ev.error === 'canceled' || ev.error === 'interrupted')) return;
                    showOnceError();
                };

                try {
                    window.speechSynthesis.resume();
                    window.speechSynthesis.speak(utter);
                } catch (e) {
                    showOnceError();
                }
            };

            speakNext();
        }

        // Primary engine: Same-Origin Netlify Function (/.netlify/functions/tts) -> Real MP3 audio
        function playChunksWithServerTts(chunks, startIdx, mySession, forceSpeak, onDone = null) {
            if (mySession !== aiSpeechSessionId) return;
            if (startIdx >= chunks.length) {
                if (!aiIsListening) setAiVoiceStatus('', '');
                if (typeof onDone === 'function') onDone(true);
                return;
            }

            const audio = ensureTtsAudioElement();
            const chunk = chunks[startIdx];
            const ttsUrl = `/.netlify/functions/tts?lang=ar&q=${encodeURIComponent(chunk)}`;
            let handledFailure = false;

            const handleFailure = (isAutoplayBlocked) => {
                if (handledFailure || mySession !== aiSpeechSessionId) return;
                handledFailure = true;
                audio.onended = null;
                audio.onerror = null;

                if (isAutoplayBlocked) {
                    if (!aiIsListening) setAiVoiceStatus('', '');
                    if (!forceSpeak) {
                        showToast('اضغط زر "🔊 استماع" أو "▶️" لتشغيل الصوت.', 'warning');
                    }
                    if (typeof onDone === 'function') onDone(false);
                    return;
                }

                // Server TTS function missing or returned error -> mark unavailable and fallback to native browser TTS
                aiServerTtsUnavailable = true;
                speakWithNativeSynthesis(chunks, startIdx, mySession, forceSpeak, onDone);
            };

            setAiVoiceStatus('speaking', 'المعلم الذكي يتحدث الآن...');
            audio.onended = () => {
                if (mySession !== aiSpeechSessionId) return;
                playChunksWithServerTts(chunks, startIdx + 1, mySession, forceSpeak, onDone);
            };
            audio.onerror = () => handleFailure(false);

            try {
                audio.muted = false;
                audio.volume = 1.0;
                audio.src = ttsUrl;
                const playPromise = audio.play();
                if (playPromise && typeof playPromise.catch === 'function') {
                    playPromise.catch((err) => {
                        const isAutoplay = err && err.name === 'NotAllowedError';
                        handleFailure(isAutoplay);
                    });
                }
            } catch (e) {
                handleFailure(false);
            }
        }

        window.speakAiText = function(text, forceSpeak = false, onDone = null) {
            if (forceSpeak) unlockAiAudioAndSpeech();
            if (!forceSpeak && !aiSoundEnabled) {
                if (typeof onDone === 'function') onDone(false);
                return;
            }

            const clean = cleanTextForSpeech(text);
            if (!clean) {
                if (typeof onDone === 'function') onDone(false);
                return;
            }

            stopAiSpeaking();
            const mySession = aiSpeechSessionId;
            const chunks = splitSpeechChunks(clean, 155);
            if (!chunks.length) {
                if (typeof onDone === 'function') onDone(false);
                return;
            }

            const canUseServerTts = !aiServerTtsUnavailable && (location.protocol === 'https:' || location.protocol === 'http:');
            if (canUseServerTts) {
                playChunksWithServerTts(chunks, 0, mySession, forceSpeak, onDone);
            } else {
                speakWithNativeSynthesis(chunks, 0, mySession, forceSpeak, onDone);
            }
        };

        window.stopAiMic = function() {
            aiIsListening = false;
            const micBtn = document.getElementById('aiMicBtn');
            if (micBtn) {
                micBtn.classList.remove('listening');
                micBtn.innerText = '🎤';
            }
            if (aiSpeechRecognition) {
                try { aiSpeechRecognition.stop(); } catch (e) {}
            }
            setAiVoiceStatus('', '');
        };

        function setupAiSpeechRecognition() {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            const micBtn = document.getElementById('aiMicBtn');
            if (!SpeechRecognition) {
                if (micBtn) micBtn.style.display = 'none';
                return null;
            }
            if (aiSpeechRecognition) return aiSpeechRecognition;

            const rec = new SpeechRecognition();
            rec.lang = 'ar-SA';
            rec.interimResults = true;
            rec.continuous = false;

            rec.onstart = () => {
                aiIsListening = true;
                aiMicSentFinal = false;
                if (micBtn) {
                    micBtn.classList.add('listening');
                    micBtn.innerText = '⏹';
                }
                setAiVoiceStatus('listening', 'جاري الاستماع لصوتك... تحدث الآن');
            };

            rec.onresult = (event) => {
                let transcript = '';
                let isFinal = false;
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    transcript += event.results[i][0].transcript;
                    if (event.results[i].isFinal) isFinal = true;
                }
                const inp = document.getElementById('aiUserInput');
                if (inp && transcript.trim()) {
                    inp.value = transcript.trim();
                    autoResizeAiInput(inp);
                }
                if (isFinal && transcript.trim() && !aiMicSentFinal) {
                    aiMicSentFinal = true;
                    aiIsListening = false;
                    if (micBtn) {
                        micBtn.classList.remove('listening');
                        micBtn.innerText = '🎤';
                    }
                    setAiVoiceStatus('', '');
                    sendAiMessage();
                }
            };

            rec.onerror = (event) => {
                aiIsListening = false;
                if (micBtn) {
                    micBtn.classList.remove('listening');
                    micBtn.innerText = '🎤';
                }
                setAiVoiceStatus('', '');
                if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
                    if (location.protocol !== 'https:' && location.hostname !== 'localhost') {
                        showToast('⚠️ الميكروفون يعمل فقط على رابط الموقع الآمن (HTTPS) بعد الرفع على Netlify.', 'warning');
                    } else {
                        showToast('⚠️ يرجى السماح بصلاحية الميكروفون من إعدادات المتصفح للتحدث.', 'error');
                    }
                } else if (event.error === 'no-speech') {
                    showToast('لم أسمع صوتاً واضحاً، اضغط 🎤 وتحدث مرة أخرى.', 'warning');
                } else if (event.error !== 'aborted') {
                    showToast('تعذر تشغيل الميكروفون حالياً، جرب الكتابة أو أعد المحاولة.', 'warning');
                }
            };

            rec.onend = () => {
                aiIsListening = false;
                if (micBtn) {
                    micBtn.classList.remove('listening');
                    micBtn.innerText = '🎤';
                }
                const bar = document.getElementById('aiVoiceStatus');
                if (bar && bar.classList.contains('listening-bar')) {
                    setAiVoiceStatus('', '');
                }
            };

            aiSpeechRecognition = rec;
            return rec;
        }

        window.toggleAiMic = function() {
            if (aiIsLoading) return;
            unlockAiAudioAndSpeech();
            if (aiIsListening) {
                stopAiMic();
                return;
            }
            const rec = setupAiSpeechRecognition();
            if (!rec) {
                showToast('متصفحك لا يدعم التحدث عبر الميكروفون، استخدم Google Chrome.', 'warning');
                return;
            }
            stopAiSpeaking();
            try {
                rec.start();
            } catch (e) {
                stopAiMic();
            }
        };

        if ('speechSynthesis' in window) {
            try {
                window.speechSynthesis.getVoices();
                window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
            } catch (e) {}
        }

                function renderKatexSafe(tex, displayMode = false) {
            const cleaned = String(tex || '').trim();
            if (!cleaned) return '';
            if (window.katex && typeof window.katex.renderToString === 'function') {
                try {
                    return window.katex.renderToString(cleaned, { displayMode, throwOnError: false, strict: false });
                } catch (e) {}
            }
            return displayMode
                ? `<div style="direction:ltr;text-align:center;font-family:monospace;padding:6px;">${escapeHtml(cleaned)}</div>`
                : `<code>${escapeHtml(cleaned)}</code>`;
        }

        function formatAiInline(text) {
            const placeholders = [];
            let src = String(text || '');
            src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
                const idx = placeholders.push(renderKatexSafe(expr, true)) - 1;
                return `@@MATH_${idx}@@`;
            });
            src = src.replace(/\$([^$\n]+?)\$/g, (_, expr) => {
                const idx = placeholders.push(renderKatexSafe(expr, false)) - 1;
                return `@@MATH_${idx}@@`;
            });

            let safe = escapeHtml(src);
            safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
            safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');
            safe = safe.replace(/@@MATH_(\d+)@@/g, (_, i) => placeholders[Number(i)] || '');
            return safe;
        }

        function formatAiText(rawText) {
            const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
            let htmlOut = '';
            let listType = '';

            const closeList = () => {
                if (listType) {
                    htmlOut += `</${listType}>`;
                    listType = '';
                }
            };

            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line) {
                    closeList();
                    continue;
                }
                const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
                const ulMatch = line.match(/^[-*•]\s+(.+)$/);
                const olMatch = line.match(/^\d+[\.)]\s+(.+)$/);

                if (headingMatch) {
                    closeList();
                    htmlOut += `<h4>${formatAiInline(headingMatch[1])}</h4>`;
                } else if (ulMatch) {
                    if (listType !== 'ul') { closeList(); htmlOut += '<ul>'; listType = 'ul'; }
                    htmlOut += `<li>${formatAiInline(ulMatch[1])}</li>`;
                } else if (olMatch) {
                    if (listType !== 'ol') { closeList(); htmlOut += '<ol>'; listType = 'ol'; }
                    htmlOut += `<li>${formatAiInline(olMatch[1])}</li>`;
                } else {
                    closeList();
                    htmlOut += `<p>${formatAiInline(line)}</p>`;
                }
            }
            closeList();
            return htmlOut || `<p>${formatAiInline(rawText)}</p>`;
        }

        function getShortTimeNow() {
            try {
                return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
            } catch (e) {
                return '';
            }
        }

        function removeAiWelcomeStage() {
            const stage = document.getElementById('aiWelcomeStage');
            if (stage) stage.remove();
        }

        function appendAiMessage(role, text, isError = false, imageDataUrl = '') {
            const area = document.getElementById('aiMessagesArea');
            if (!area) return;
            removeAiWelcomeStage();

            const row = document.createElement('div');
            row.className = `ai-msg-row ${role === 'user' ? 'user' : 'bot'}`;

            const bubble = document.createElement('div');
            bubble.className = `ai-bubble${isError ? ' error-bubble' : ''}`;

            if (role === 'user' && imageDataUrl) {
                const imgEl = document.createElement('img');
                imgEl.src = imageDataUrl;
                imgEl.alt = 'صورة المسألة';
                imgEl.className = 'ai-bubble-photo';
                imgEl.onclick = () => openAiImageLightbox(imageDataUrl);
                bubble.appendChild(imgEl);
            }

            const contentDiv = document.createElement('div');
            contentDiv.className = 'ai-bubble-content';
            contentDiv.innerHTML = role === 'user'
                ? `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`
                : formatAiText(text);
            bubble.appendChild(contentDiv);

            if (role !== 'user' && !isError) {
                const footer = document.createElement('div');
                footer.className = 'ai-bubble-footer';

                const timeEl = document.createElement('span');
                timeEl.className = 'ai-msg-time';
                timeEl.innerText = getShortTimeNow();
                footer.appendChild(timeEl);

                const tools = document.createElement('div');
                tools.className = 'ai-bubble-tools';

                const copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'ai-tool-btn';
                copyBtn.innerText = '📋 نسخ';
                copyBtn.addEventListener('click', async () => {
                    try {
                        await navigator.clipboard.writeText(text);
                        copyBtn.innerText = '✅ تم النسخ';
                        copyBtn.classList.add('copied');
                        setTimeout(() => {
                            copyBtn.innerText = '📋 نسخ';
                            copyBtn.classList.remove('copied');
                        }, 1800);
                    } catch (e) {
                        showToast('تعذر النسخ التلقائي.', 'warning');
                    }
                });
                tools.appendChild(copyBtn);

                const playBtn = document.createElement('button');
                playBtn.type = 'button';
                playBtn.className = 'ai-tool-btn';
                playBtn.innerText = '🔊 استماع';
                playBtn.addEventListener('click', () => speakAiText(text, true));
                tools.appendChild(playBtn);

                const boardBtn = document.createElement('button');
                boardBtn.type = 'button';
                boardBtn.className = 'ai-tool-btn';
                boardBtn.innerText = '🧑‍🏫 على السبورة';
                boardBtn.addEventListener('click', () => sendTextToWhiteboardDirect(text));
                tools.appendChild(boardBtn);

                footer.appendChild(tools);
                bubble.appendChild(footer);

                const avatar = document.createElement('div');
                avatar.className = 'ai-msg-avatar';
                avatar.innerText = '🤖';
                row.appendChild(bubble);
                row.appendChild(avatar);
            } else {
                row.appendChild(bubble);
            }

            area.appendChild(row);
            area.scrollTop = area.scrollHeight;
        }

        function showAiTyping() {
            const area = document.getElementById('aiMessagesArea');
            if (!area) return;
            removeAiTyping();
            const row = document.createElement('div');
            row.id = 'aiTypingRow';
            row.className = 'ai-msg-row bot';
            row.innerHTML = '<div class="ai-bubble"><div class="ai-typing-dots"><span></span><span></span><span></span></div></div><div class="ai-msg-avatar">🤖</div>';
            area.appendChild(row);
            area.scrollTop = area.scrollHeight;
        }

        function removeAiTyping() {
            const el = document.getElementById('aiTypingRow');
            if (el) el.remove();
        }

        function initAiWelcomeIfEmpty() {
            const area = document.getElementById('aiMessagesArea');
            if (!area || area.children.length > 0) return;
            const firstName = escapeHtml((currentLoggedInUser?.name || 'يا بطل').split(' ')[0]);
            const grade = escapeHtml(currentLoggedInUser?.grade || 'المرحلة الدراسية');
            area.innerHTML = `
                <div id="aiWelcomeStage" class="ai-welcome-stage">
                    <div class="ai-welcome-orb">🤖</div>
                    <div class="ai-welcome-title">أهلاً بك يا ${firstName} 👋</div>
                    <p class="ai-welcome-desc">أنا <b>المعلم الذكي</b> لمنهج <b>${grade}</b>. اكتب سؤالك أو اضغط على <b>🎤</b> للتحدث بصوتك، أو اختر أحد الاختصارات السريعة لنبدأ فوراً:</p>
                    <div class="ai-prompt-grid">
                        <button type="button" class="ai-prompt-card" onclick="triggerAiCameraCapture()" style="border-color:rgba(16,185,129,0.45); background:linear-gradient(135deg, rgba(16,185,129,0.08), rgba(6,182,212,0.06));">
                            <div class="ai-prompt-card-icon" style="background:rgba(16,185,129,0.16);">📷</div>
                            <div>
                                <div class="ai-prompt-card-title">صوّر مسألة وحلها فوراً</div>
                                <div class="ai-prompt-card-sub">ارفع أو صوّر أي مسألة للشرح خطوة بخطوة</div>
                            </div>
                        </button>
                        <button type="button" class="ai-prompt-card" onclick="sendAiQuickPrompt('اشرح لي درساً مهماً من منهجي بأسلوب مبسط مع مثال')">
                            <div class="ai-prompt-card-icon">📝</div>
                            <div>
                                <div class="ai-prompt-card-title">شرح درس مبسط</div>
                                <div class="ai-prompt-card-sub">تبسيط المفاهيم الصعبة مع أمثلة واضحة</div>
                            </div>
                        </button>
                        <button type="button" class="ai-prompt-card" onclick="sendAiQuickPrompt('اختبرني بـ 3 أسئلة سريعة ومتدرجة في منهجي مع التصحيح')">
                            <div class="ai-prompt-card-icon">🧠</div>
                            <div>
                                <div class="ai-prompt-card-title">اختبرني بـ 3 أسئلة</div>
                                <div class="ai-prompt-card-sub">أسئلة متدرجة مع التصحيح والشرح</div>
                            </div>
                        </button>
                        <button type="button" class="ai-prompt-card" onclick="sendAiQuickPrompt('ساعدني في عمل جدول مذاكرة ذكي لليوم لمدة ساعتين')">
                            <div class="ai-prompt-card-icon">📅</div>
                            <div>
                                <div class="ai-prompt-card-title">خطة مذاكرة لليوم</div>
                                <div class="ai-prompt-card-sub">تنظيم وقتك بذكاء وبدون ضغط</div>
                            </div>
                        </button>
                        <button type="button" class="ai-prompt-card" onclick="sendAiQuickPrompt('أعطني نصائح سريعة للتركيز وحفظ القوانين قبل الامتحان')">
                            <div class="ai-prompt-card-icon">⚡</div>
                            <div>
                                <div class="ai-prompt-card-title">نصائح وحفظ القوانين</div>
                                <div class="ai-prompt-card-sub">طرق ذكية للمراجعة قبل الامتحان</div>
                            </div>
                        </button>
                    </div>
                </div>`;
        }

        // ===== V24.1: Live Chalk/Marker Whiteboard Engine (Real-Time Letter-by-Letter + KaTeX + SVG Drawing) 🧑‍🏫✍️ =====
        let aiCurrentMode = 'chat'; // 'chat' | 'board'
        let wbTheme = localStorage.getItem('nibras_wb_theme') === 'white' ? 'white' : 'green';
        let wbWriteSpeed = Number(localStorage.getItem('nibras_wb_speed')) || 1; // 0.65 (slow), 1 (normal), 1.6 (fast)
        let wbLesson = null;
        let wbCurrentStep = -1;
        let wbIsPlaying = false;
        let wbSessionId = 0;
        let wbStepTimer = null;
        let wbTypeTimer = null;

        function clearWbTimers() {
            if (wbStepTimer) { clearTimeout(wbStepTimer); wbStepTimer = null; }
            if (wbTypeTimer) { clearTimeout(wbTypeTimer); wbTypeTimer = null; }
        }

        function updateWbSpeedBtnUI() {
            const btn = document.getElementById('wbSpeedBtn');
            if (!btn) return;
            if (wbWriteSpeed < 0.85) btn.innerText = '✍️ بطيء';
            else if (wbWriteSpeed > 1.25) btn.innerText = '✍️ سريع';
            else btn.innerText = '✍️ عادي';
        }

        window.cycleWhiteboardSpeed = function() {
            if (wbWriteSpeed < 0.85) wbWriteSpeed = 1;
            else if (wbWriteSpeed > 1.25) wbWriteSpeed = 0.65;
            else wbWriteSpeed = 1.6;
            localStorage.setItem('nibras_wb_speed', String(wbWriteSpeed));
            updateWbSpeedBtnUI();
            const lbl = wbWriteSpeed < 0.85 ? 'بطيئة ومفصّلة' : (wbWriteSpeed > 1.25 ? 'سريعة' : 'طبيعية');
            showToast(`✍️ سرعة الكتابة على السبورة: ${lbl}`, 'success');
        };

        function applyWhiteboardThemeUI() {
            const frame = document.getElementById('wbBoardFrame');
            const btn = document.getElementById('wbThemeBtn');
            if (frame) {
                frame.classList.toggle('theme-green', wbTheme === 'green');
                frame.classList.toggle('theme-white', wbTheme === 'white');
            }
            if (btn) {
                btn.innerText = wbTheme === 'green' ? '⬜ سبورة بيضاء' : '🟩 سبورة خضراء';
            }
            updateWbSpeedBtnUI();
        }

        window.toggleWhiteboardTheme = function() {
            wbTheme = wbTheme === 'green' ? 'white' : 'green';
            localStorage.setItem('nibras_wb_theme', wbTheme);
            applyWhiteboardThemeUI();
        };

        let wbIsFullscreen = false;

        function setWhiteboardFullscreenState(active) {
            wbIsFullscreen = !!active;
            const modal = document.getElementById('aiTeacherModal');
            const fsBtn = document.getElementById('wbFullscreenBtn');
            if (modal) modal.classList.toggle('wb-fullscreen-active', wbIsFullscreen);
            if (fsBtn) {
                fsBtn.innerText = wbIsFullscreen ? '↙️ تصغير' : '⛶ ملء الشاشة';
                fsBtn.title = wbIsFullscreen ? 'الخروج من وضع ملء الشاشة' : 'عرض السبورة بملء الشاشة';
            }
            updateAiSoundBtnUI();
            if (!wbIsFullscreen && document.fullscreenElement) {
                try { document.exitFullscreen().catch(() => {}); } catch (e) {}
            }
        }

        window.toggleWhiteboardFullscreen = function() {
            const nextState = !wbIsFullscreen;
            setWhiteboardFullscreenState(nextState);
            if (nextState) {
                const modal = document.getElementById('aiTeacherModal');
                if (modal && modal.requestFullscreen && !document.fullscreenElement) {
                    try { modal.requestFullscreen().catch(() => {}); } catch (e) {}
                }
            }
        };

        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && wbIsFullscreen) {
                // Keep CSS fullscreen active only if user didn't explicitly press ESC; if native fullscreen exited via ESC, sync cleanly
                setWhiteboardFullscreenState(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && wbIsFullscreen) {
                setWhiteboardFullscreenState(false);
            }
        });

        window.switchAiMode = function(mode) {
            aiCurrentMode = mode === 'board' ? 'board' : 'chat';
            const chatBtn = document.getElementById('aiModeChatBtn');
            const boardBtn = document.getElementById('aiModeBoardBtn');
            const msgArea = document.getElementById('aiMessagesArea');
            const wbArea = document.getElementById('aiWhiteboardArea');
            const inp = document.getElementById('aiUserInput');

            if (chatBtn) chatBtn.classList.toggle('active', aiCurrentMode === 'chat');
            if (boardBtn) boardBtn.classList.toggle('active', aiCurrentMode === 'board');

            if (aiCurrentMode === 'board') {
                stopAiSpeaking();
                if (msgArea) msgArea.style.display = 'none';
                if (wbArea) wbArea.classList.add('active');
                applyWhiteboardThemeUI();
                if (!wbLesson) renderWbEmptyState();
                if (inp) inp.placeholder = 'اكتب الدرس أو المسألة لشرحها على السبورة أو اضغط 🎤...';
            } else {
                setWhiteboardFullscreenState(false);
                wbPauseInternal();
                if (wbArea) wbArea.classList.remove('active');
                if (msgArea) msgArea.style.display = 'flex';
                initAiWelcomeIfEmpty();
                if (inp) inp.placeholder = 'اكتب سؤالك أو اضغط 🎤...';
            }
        };

        function renderWbEmptyState() {
            const surface = document.getElementById('wbSurfaceScroll');
            const subBar = document.getElementById('wbSubtitleBar');
            const ctrlBar = document.getElementById('wbControlsBar');
            const saveBtn = document.getElementById('wbSaveImgBtn');
            const badge = document.getElementById('wbLessonBadge');
            if (subBar) subBar.classList.remove('visible');
            if (ctrlBar) ctrlBar.classList.remove('visible');
            if (saveBtn) saveBtn.style.display = 'none';
            if (badge) badge.innerText = '🧑‍🏫 سبورة الشرح التفاعلية';
            if (!surface) return;

            const grade = escapeHtml(currentLoggedInUser?.grade || 'منهجك الدراسي');
            surface.innerHTML = `
                <div class="wb-empty-state">
                    <div style="font-size:40px; margin-bottom:8px;">🧑‍🏫</div>
                    <div class="wb-empty-title">سبورة الأستاذ الذكي — ${grade}</div>
                    <p class="wb-empty-desc">اكتب اسم أي درس أو مسألة بالأسفل (أو تحدث بالميكروفون 🎤)، وسيكتبها الأستاذ أمامك حرفاً بحرف بالمعادلات والرسومات مع الشرح الصوتي!</p>
                    <div style="margin-bottom:11px;">
                        <button type="button" class="wb-quick-card" onclick="triggerAiCameraCapture()" style="width:100%; justify-content:center; border-width:1.5px; border-style:dashed; font-size:13.5px; padding:12px;">
                            <span>📷</span><span>صوّر مسألة من كراستك أو كتابك ليحلها الأستاذ على السبورة فوراً</span>
                        </button>
                    </div>
                    <div class="wb-quick-grid">
                        <button type="button" class="wb-quick-card" onclick="startWbQuickLesson('اشرح لي قانون أوم في الفيزياء مع مثال حسابي ورسم دائرة كهربائية بسيطة')">
                            <span>⚡</span><span>قانون أوم + دائرة كهربائية</span>
                        </button>
                        <button type="button" class="wb-quick-card" onclick="startWbQuickLesson('اشرح لي نظرية فيثاغورس مع مثلث قائم الزاوية ومثال محلول خطوة بخطوة')">
                            <span>📐</span><span>نظرية فيثاغورس + رسم مثلث</span>
                        </button>
                        <button type="button" class="wb-quick-card" onclick="startWbQuickLesson('ارسم واشرح خريطة السودان وحدوده الجغرافية ومسار نهر النيل وأهم المدن')">
                            <span>🗺️</span><span>خريطة السودان ونهر النيل</span>
                        </button>
                        <button type="button" class="wb-quick-card" onclick="startWbQuickLesson('اشرح لي حل المعادلة التربيعية بالقانون العام مع مثال محلول خطوة بخطوة')">
                            <span>➗</span><span>المعادلة التربيعية خطوة بخطوة</span>
                        </button>
                    </div>
                </div>`;
        }

        window.startWbQuickLesson = function(topic) {
            unlockAiAudioAndSpeech();
            switchAiMode('board');
            const inp = document.getElementById('aiUserInput');
            if (inp) inp.value = topic;
            sendWhiteboardLesson(topic);
        };

        // ===== V12: High-Precision Vector Diagram Library (Sudan Curriculum & Science/Math) =====
        const WB_PRECISION_DIAGRAMS = {"sudan_map": {"title": "🗺️ خريطة جمهورية السودان ونهر النيل", "svg": "<svg viewBox=\"0 0 460 280\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"خريطة السودان\"><path class=\"wb-fill-soft\" d=\"M 310.5 29.9 L 415 29.9 L 415 112 L 354.2 109.2 L 346.3 103.0 L 336.3 93.3 L 333.9 84.5 L 332.4 66.2 L 329.1 50.0 L 320.9 40.7 Z\" fill=\"rgba(56,189,248,0.16)\" stroke=\"none\"/><path d=\"M 151.8 47.7 L 244.2 47.7 L 247.9 44.6 L 251.6 47.7 L 274.0 47.7 L 310.5 29.9 L 320.9 40.7 L 329.1 50.0 L 332.4 66.2 L 333.9 84.5 L 336.3 93.3 L 346.3 103.0 L 354.2 109.2 L 343.3 119.6 L 331.3 133.5 L 325.4 145.9 L 322.4 152.8 L 323.9 167.5 L 318.7 179.1 L 317.9 187.6 L 310.5 199.2 L 300.8 211.6 L 295.6 224.0 L 287.4 236.3 L 284.4 241.0 L 274.0 239.4 L 273.2 221.7 L 275.5 205.4 L 266.5 200.0 L 259.8 203.9 L 257.6 217.8 L 247.1 226.3 L 239.7 233.3 L 232.2 235.6 L 222.5 231.7 L 211.4 239.4 L 195.0 241.0 L 177.1 237.1 L 165.2 233.3 L 148.8 244.9 L 136.1 253.4 L 127.9 236.3 L 119.0 219.3 L 110.0 204.6 L 111.5 193.0 L 104.8 183.0 L 112.3 169.8 L 120.5 155.9 L 121.9 142.8 L 136.8 140.5 L 136.8 78.6 L 151.8 78.6 Z\" fill=\"rgba(253,224,71,0.12)\" stroke=\"#f59e0b\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><path d=\"M 265.8 200.0 L 266.2 184.4 L 261.3 171.4 L 263.2 155.9 L 264.0 146.5\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M 300.8 214.7 L 291.6 204.6 L 279.9 178.3 L 278.7 165.2 L 270.2 154.4 L 264.0 146.5\" fill=\"none\" stroke=\"#0284c7\" stroke-width=\"2.6\" stroke-linecap=\"round\"/><path d=\"M 317.9 168.3 L 312.7 155.9 L 303.8 138.9 L 294.1 125.0 L 285.6 114.5\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"1.9\" stroke-linecap=\"round\"/><path d=\"M 264.0 146.5 L 267.3 138.1 L 277.4 129.8 L 285.6 114.5 L 285.1 99.5 L 275.8 85.7 L 263.5 94.1 L 253.4 102.1 L 236.7 104.9 L 233.4 91.4 L 235.2 70.9 L 246.4 50.7 L 247.9 45.3\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M 136 188 L 143 176 L 150 188 Z\" fill=\"rgba(245,158,11,0.35)\" stroke=\"#fb923c\" stroke-width=\"1.5\" data-wb-pop=\"1\"/><circle cx=\"264.0\" cy=\"146.5\" r=\"4.6\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.4\" data-wb-pop=\"1\"/><circle cx=\"333.9\" cy=\"84.5\" r=\"3.4\" fill=\"#38bdf8\" stroke=\"#ffffff\" stroke-width=\"1.1\" data-wb-pop=\"1\"/><circle cx=\"233.4\" cy=\"91.4\" r=\"3.2\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"285.6\" cy=\"114.5\" r=\"3\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"278.7\" cy=\"165.2\" r=\"2.8\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"321.7\" cy=\"149.0\" r=\"2.8\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"229.6\" cy=\"184.1\" r=\"3\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"157.0\" cy=\"177.1\" r=\"3\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"150.0\" cy=\"201.5\" r=\"2.8\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><circle cx=\"246.4\" cy=\"50.7\" r=\"2.8\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1\" data-wb-pop=\"1\"/><line x1=\"42\" y1=\"54\" x2=\"42\" y2=\"24\" stroke=\"#fde047\" stroke-width=\"2\"/><polygon points=\"42,18 37,29 47,29\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"30\" y1=\"39\" x2=\"54\" y2=\"39\" stroke=\"#fde047\" stroke-width=\"1.4\" opacity=\"0.7\"/><text x=\"42\" y=\"14\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-accent\">ش</text><text x=\"256\" y=\"143\" text-anchor=\"end\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-hot\">الخرطوم</text><text x=\"342\" y=\"87\" text-anchor=\"start\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-main\">بورتسودان</text><text x=\"225\" y=\"93\" text-anchor=\"end\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-main\">دنقلا</text><text x=\"293\" y=\"117\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">عطبرة</text><text x=\"287\" y=\"168\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">ود مدني</text><text x=\"315\" y=\"152\" text-anchor=\"end\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">كسلا</text><text x=\"222\" y=\"187\" text-anchor=\"end\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-main\">الأبيض</text><text x=\"164\" y=\"177\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">الفاشر</text><text x=\"157\" y=\"205\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">نيالا</text><text x=\"242\" y=\"62\" text-anchor=\"end\" font-size=\"10\" font-weight=\"800\" class=\"wb-lbl-main\">وادي حلفا</text><text x=\"382\" y=\"60\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">البحر الأحمر</text><text x=\"252\" y=\"191\" text-anchor=\"end\" font-size=\"9.5\" font-weight=\"800\" class=\"wb-lbl-river\">النيل الأبيض</text><text x=\"292\" y=\"196\" text-anchor=\"start\" font-size=\"9.5\" font-weight=\"800\" class=\"wb-lbl-river\">النيل الأزرق</text><text x=\"218\" y=\"34\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">مصر</text><text x=\"110\" y=\"70\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">ليبيا</text><text x=\"72\" y=\"166\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">تشاد</text><text x=\"78\" y=\"232\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"800\" class=\"wb-lbl-muted\">أفريقيا الوسطى</text><text x=\"218\" y=\"264\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">جنوب السودان</text><text x=\"358\" y=\"205\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">إثيوبيا</text><text x=\"378\" y=\"140\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-muted\">إريتريا</text></svg>"}, "nile_basin": {"title": "🌊 مسار نهر النيل وروافده في السودان", "svg": "<svg viewBox=\"0 0 460 280\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"حوض نهر النيل\"><path class=\"wb-fill-soft\" d=\"M 151.8 47.7 L 247.9 44.6 L 310.5 29.9 L 333.9 84.5 L 354.2 109.2 L 323.9 167.5 L 284.4 241.0 L 259.8 203.9 L 195.0 241.0 L 136.1 253.4 L 104.8 183.0 L 136.8 140.5 L 136.8 78.6 L 151.8 78.6 Z\" fill=\"rgba(255,255,255,0.04)\" stroke=\"rgba(148,163,184,0.35)\" stroke-width=\"1.3\" stroke-dasharray=\"4 4\"/><path d=\"M 225 148 C 240 132, 255 122, 262 108 C 268 92, 256 76, 244 74 C 228 74, 214 92, 198 95 C 186 95, 185 78, 190 62 C 196 46, 206 34, 214 22\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"4.2\" stroke-linecap=\"round\"/><path d=\"M 218 256 C 216 230, 218 206, 220 185 C 222 168, 223 158, 225 148\" fill=\"none\" stroke=\"#7dd3fc\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><path d=\"M 332 232 C 306 218, 286 202, 268 184 C 252 168, 238 158, 225 148\" fill=\"none\" stroke=\"#0284c7\" stroke-width=\"3.6\" stroke-linecap=\"round\"/><path d=\"M 342 154 C 318 140, 294 126, 262 108\" fill=\"none\" stroke=\"#22d3ee\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><polygon points=\"214,16 208,27 220,27\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"225\" cy=\"148\" r=\"6\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><circle cx=\"262\" cy=\"108\" r=\"4\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"222\" cy=\"84\" r=\"3.6\" fill=\"#34d399\" stroke=\"#ffffff\" stroke-width=\"1.1\" data-wb-pop=\"1\"/><circle cx=\"187\" cy=\"80\" r=\"3.6\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.1\" data-wb-pop=\"1\"/><circle cx=\"266\" cy=\"182\" r=\"3.5\" fill=\"#34d399\" stroke=\"#ffffff\" stroke-width=\"1.1\" data-wb-pop=\"1\"/><circle cx=\"305\" cy=\"216\" r=\"3.5\" fill=\"#34d399\" stroke=\"#ffffff\" stroke-width=\"1.1\" data-wb-pop=\"1\"/><text x=\"214\" y=\"145\" text-anchor=\"end\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-hot\">المقرن (الخرطوم)</text><text x=\"272\" y=\"106\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-main\">عطبرة</text><text x=\"235\" y=\"64\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-accent\">انحناءة أبو حمد</text><text x=\"176\" y=\"83\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-main\">دنقلا</text><text x=\"226\" y=\"29\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-river\">نحو مصر (بحيرة النوبة)</text><text x=\"206\" y=\"232\" text-anchor=\"end\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">النيل الأبيض</text><text x=\"342\" y=\"246\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">النيل الأزرق (الهضبة الإثيوبية)</text><text x=\"352\" y=\"156\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-river\">نهر عطبرة</text><text x=\"218\" y=\"109\" text-anchor=\"end\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-good\">سد مروي</text><text x=\"276\" y=\"182\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-good\">خزان سنار</text><text x=\"315\" y=\"216\" text-anchor=\"start\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-good\">خزان الروصيرص</text></svg>"}, "africa_map": {"title": "🌍 خريطة قارة أفريقيا وموقع السودان", "svg": "<svg viewBox=\"0 0 460 280\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"خريطة قارة أفريقيا\"><line x1=\"40\" y1=\"148.5\" x2=\"420\" y2=\"148.5\" stroke=\"#f472b6\" stroke-width=\"1.3\" stroke-dasharray=\"6 4\" opacity=\"0.75\"/><path d=\"M 156.9 32.2 L 184.5 28.9 L 208.9 27.6 L 212.1 40.6 L 224.2 43.5 L 239.8 44.2 L 256.0 45.8 L 276.1 46.8 L 280.4 47.1 L 286.9 57.5 L 295.6 83.5 L 315.1 107.6 L 341.5 109.8 L 334.0 125.8 L 309.6 153.4 L 302.5 170.6 L 306.4 197.2 L 288.5 226.5 L 275.5 245.4 L 257.9 259.0 L 239.8 261.6 L 234.5 258.7 L 221.9 223.2 L 213.8 200.5 L 217.7 177.1 L 205.3 147.2 L 206.3 135.5 L 185.8 127.7 L 165.0 131.6 L 150.4 134.2 L 130.2 117.6 L 118.2 100.7 L 122.8 80.9 L 131.9 60.4 L 142.9 49.7 L 150.1 39.3 Z\" fill=\"rgba(52,211,153,0.14)\" stroke=\"#34d399\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/><path d=\"M 335.0 187.5 L 338.6 198.9 L 327.5 229.8 L 317.8 230.4 L 316.1 213.5 L 325.2 199.5 Z\" fill=\"rgba(52,211,153,0.16)\" stroke=\"#34d399\" stroke-width=\"2\"/><path d=\"M 256.0 77.0 L 290.4 74.4 L 299.9 90.0 L 293.4 102.0 L 284.9 117.6 L 280.4 109.5 L 269.0 117.3 L 252.8 120.2 L 246.2 105.6 L 252.8 96.5 L 252.8 83.5 L 256.0 83.5 Z\" fill=\"rgba(245,158,11,0.42)\" stroke=\"#fde047\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M 278 146 L 274 115 L 278 88 L 275 48\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><text x=\"272\" y=\"100\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-accent\">السودان</text><text x=\"225\" y=\"19\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-river\">البحر المتوسط</text><text x=\"336\" y=\"75\" text-anchor=\"start\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-river\">البحر الأحمر</text><text x=\"366\" y=\"172\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-river\">المحيط الهندي</text><text x=\"86\" y=\"172\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-river\">المحيط الأطلسي</text><text x=\"78\" y=\"143\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-hot\">خط الاستواء 0°</text><text x=\"348\" y=\"218\" text-anchor=\"start\" font-size=\"10\" font-weight=\"800\" class=\"wb-lbl-muted\">مدغشقر</text></svg>"}, "right_triangle": {"title": "📐 المثلث القائم الزاوية (فيثاغورس والنسب المثلثية)", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"مثلث قائم الزاوية\"><polygon points=\"115,48 115,212 345,212\" fill=\"rgba(56,189,248,0.12)\" stroke=\"#38bdf8\" stroke-width=\"3\" stroke-linejoin=\"round\"/><polyline points=\"115,188 139,188 139,212\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.4\"/><circle cx=\"127\" cy=\"200\" r=\"2.2\" fill=\"#fde047\" data-wb-pop=\"1\"/><path d=\"M 306 212 A 39 39 0 0 1 314 190\" fill=\"none\" stroke=\"#f472b6\" stroke-width=\"2.4\"/><circle cx=\"115\" cy=\"48\" r=\"4\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"115\" cy=\"212\" r=\"4\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"345\" cy=\"212\" r=\"4\" fill=\"#fde047\" data-wb-pop=\"1\"/><text x=\"104\" y=\"42\" text-anchor=\"end\" font-size=\"15\" font-weight=\"900\" class=\"wb-lbl-accent\">أ</text><text x=\"102\" y=\"222\" text-anchor=\"end\" font-size=\"15\" font-weight=\"900\" class=\"wb-lbl-accent\">ب</text><text x=\"358\" y=\"222\" text-anchor=\"start\" font-size=\"15\" font-weight=\"900\" class=\"wb-lbl-accent\">ج</text><text x=\"155\" y=\"198\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">90°</text><text x=\"292\" y=\"203\" text-anchor=\"end\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-hot\">θ</text><text x=\"95\" y=\"135\" text-anchor=\"end\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-good\">المقابل (أ)</text><text x=\"230\" y=\"236\" text-anchor=\"middle\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-good\">المجاور (ب)</text><text x=\"248\" y=\"114\" text-anchor=\"start\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-river\">الوتر (جـ)</text><text x=\"358\" y=\"70\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-accent\">جـ² = أ² + ب²</text></svg>"}, "circle_geometry": {"title": "⭕ الدائرة وعناصرها الهندسية", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"الدائرة وعناصرها\"><circle cx=\"215\" cy=\"135\" r=\"88\" fill=\"rgba(56,189,248,0.10)\" stroke=\"#38bdf8\" stroke-width=\"3\"/><line x1=\"127\" y1=\"135\" x2=\"303\" y2=\"135\" stroke=\"#fde047\" stroke-width=\"2.4\"/><line x1=\"215\" y1=\"135\" x2=\"277\" y2=\"73\" stroke=\"#34d399\" stroke-width=\"2.6\"/><line x1=\"146\" y1=\"189\" x2=\"284\" y2=\"189\" stroke=\"#f472b6\" stroke-width=\"2.4\"/><line x1=\"303\" y1=\"54\" x2=\"303\" y2=\"216\" stroke=\"#fb923c\" stroke-width=\"2.6\" stroke-dasharray=\"6 3\"/><polyline points=\"291,135 291,123 303,123\" fill=\"none\" stroke=\"#fb923c\" stroke-width=\"2\"/><circle cx=\"215\" cy=\"135\" r=\"4.5\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.3\" data-wb-pop=\"1\"/><circle cx=\"303\" cy=\"135\" r=\"3.6\" fill=\"#fb923c\" data-wb-pop=\"1\"/><text x=\"215\" y=\"154\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-hot\">المركز (م)</text><text x=\"260\" y=\"106\" text-anchor=\"end\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-good\">نصف القطر (نق)</text><text x=\"168\" y=\"128\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-accent\">القطر (ق = 2نق)</text><text x=\"215\" y=\"207\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-hot\">الوتر</text><text x=\"316\" y=\"105\" text-anchor=\"start\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-accent\">المماس (عمودي 90°)</text><text x=\"128\" y=\"62\" text-anchor=\"end\" font-size=\"12\" font-weight=\"800\" class=\"wb-lbl-river\">المحيط = 2 ط نق</text><text x=\"128\" y=\"82\" text-anchor=\"end\" font-size=\"12\" font-weight=\"800\" class=\"wb-lbl-river\">المساحة = ط نق²</text></svg>"}, "coordinate_plane": {"title": "📈 المستوى الديكارتي ومحاور الإحداثيات", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"المستوى الديكارتي\"><path d=\"M 110 35 V 235 M 150 35 V 235 M 190 35 V 235 M 270 35 V 235 M 310 35 V 235 M 350 35 V 235 M 80 55 H 380 M 80 95 H 380 M 80 175 H 380 M 80 215 H 380\" fill=\"none\" stroke=\"rgba(148,163,184,0.28)\" stroke-width=\"1\"/><line x1=\"70\" y1=\"135\" x2=\"392\" y2=\"135\" stroke=\"#38bdf8\" stroke-width=\"2.6\"/><line x1=\"230\" y1=\"246\" x2=\"230\" y2=\"24\" stroke=\"#38bdf8\" stroke-width=\"2.6\"/><polygon points=\"398,135 388,130 388,140\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><polygon points=\"64,135 74,130 74,140\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><polygon points=\"230,18 225,28 235,28\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><polygon points=\"230,252 225,242 235,242\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><line x1=\"150\" y1=\"215\" x2=\"330\" y2=\"35\" stroke=\"#fde047\" stroke-width=\"2.4\" stroke-dasharray=\"5 3\"/><circle cx=\"310\" cy=\"55\" r=\"5\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.4\" data-wb-pop=\"1\"/><circle cx=\"230\" cy=\"135\" r=\"4\" fill=\"#34d399\" data-wb-pop=\"1\"/><text x=\"406\" y=\"139\" text-anchor=\"start\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-river\">+س</text><text x=\"58\" y=\"139\" text-anchor=\"end\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-river\">-س</text><text x=\"230\" y=\"14\" text-anchor=\"middle\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-river\">+ص</text><text x=\"230\" y=\"266\" text-anchor=\"middle\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-river\">-ص</text><text x=\"322\" y=\"52\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-hot\">(2 , 2)</text><text x=\"242\" y=\"150\" text-anchor=\"start\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-good\">الأصل (0,0)</text><text x=\"330\" y=\"92\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-accent\">الربع الأول (+,+)</text><text x=\"140\" y=\"92\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-muted\">الربع الثاني (-,+)</text><text x=\"140\" y=\"198\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-muted\">الربع الثالث (-,-)</text><text x=\"330\" y=\"198\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-muted\">الربع الرابع (+,-)</text></svg>"}, "electric_circuit": {"title": "⚡ الدائرة الكهربائية البسيطة وقانون أوم", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"الدائرة الكهربائية وقانون أوم\"><path d=\"M 90 120 L 90 65 L 185 65 L 195 52 L 207 78 L 219 52 L 231 78 L 243 52 L 255 78 L 265 65 L 365 65 L 365 112\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M 365 152 L 365 205 L 255 205\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><path d=\"M 205 205 L 90 205 L 90 144\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><line x1=\"205\" y1=\"205\" x2=\"250\" y2=\"188\" stroke=\"#fde047\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><circle cx=\"205\" cy=\"205\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"255\" cy=\"205\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"70\" y1=\"120\" x2=\"110\" y2=\"120\" stroke=\"#ef4444\" stroke-width=\"3.2\"/><line x1=\"80\" y1=\"134\" x2=\"100\" y2=\"134\" stroke=\"#94a3b8\" stroke-width=\"4.5\"/><line x1=\"70\" y1=\"144\" x2=\"110\" y2=\"144\" stroke=\"#ef4444\" stroke-width=\"2.4\"/><circle cx=\"365\" cy=\"132\" r=\"20\" fill=\"rgba(16,185,129,0.16)\" stroke=\"#34d399\" stroke-width=\"2.6\"/><path d=\"M 178 65 L 178 122 L 207 122 M 247 122 L 274 122 L 274 65\" fill=\"none\" stroke=\"#f472b6\" stroke-width=\"2\" stroke-dasharray=\"4 3\"/><circle cx=\"227\" cy=\"122\" r=\"18\" fill=\"rgba(244,114,182,0.16)\" stroke=\"#f472b6\" stroke-width=\"2.4\"/><polygon points=\"154,65 142,59 142,71\" fill=\"#fde047\" data-wb-pop=\"1\"/><text x=\"365\" y=\"137\" text-anchor=\"middle\" font-size=\"15\" font-weight=\"900\" class=\"wb-lbl-good\">A</text><text x=\"227\" y=\"127\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-hot\">V</text><text x=\"225\" y=\"38\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-accent\">المقاومة (R)</text><text x=\"58\" y=\"123\" text-anchor=\"end\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-hot\">+</text><text x=\"58\" y=\"148\" text-anchor=\"end\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-muted\">−</text><text x=\"54\" y=\"136\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-main\">بطارية</text><text x=\"148\" y=\"50\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">التيار (I)</text><text x=\"394\" y=\"136\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-good\">أميتر</text><text x=\"227\" y=\"156\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-hot\">فولتميتر (توازي)</text><text x=\"230\" y=\"228\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"800\" class=\"wb-lbl-main\">مفتاح كهربائي</text><text x=\"230\" y=\"250\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-accent\">قانون أوم: V = I × R</text></svg>"}, "series_parallel": {"title": "🔌 مقارنة توصيل المقاومات: التوالي مقابل التوازي", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"توصيل التوالي والتوازي\"><line x1=\"230\" y1=\"22\" x2=\"230\" y2=\"242\" stroke=\"rgba(148,163,184,0.35)\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\"/><path d=\"M 255 120 L 278 120 L 284 108 L 294 132 L 304 108 L 314 132 L 320 120 L 348 120 L 354 108 L 364 132 L 374 108 L 384 132 L 390 120 L 420 120\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/><circle cx=\"255\" cy=\"120\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"420\" cy=\"120\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><text x=\"342\" y=\"42\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-accent\">توصيل على التوالي</text><text x=\"300\" y=\"98\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-main\">R₁</text><text x=\"370\" y=\"98\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-main\">R₂</text><text x=\"342\" y=\"172\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-good\">R = R₁ + R₂</text><text x=\"342\" y=\"198\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" class=\"wb-lbl-muted\">التيار متساوٍ (I ثابت)</text><text x=\"342\" y=\"218\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" class=\"wb-lbl-muted\">الجهد يتوزع (V₁ + V₂)</text><path d=\"M 38 120 L 72 120 L 72 86 L 94 86 L 100 75 L 110 97 L 120 75 L 130 97 L 136 86 L 164 86 L 164 120 L 198 120\" fill=\"none\" stroke=\"#f472b6\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><path d=\"M 72 120 L 72 152 L 94 152 L 100 141 L 110 163 L 120 141 L 130 163 L 136 152 L 164 152 L 164 120\" fill=\"none\" stroke=\"#34d399\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><circle cx=\"72\" cy=\"120\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"164\" cy=\"120\" r=\"3.5\" fill=\"#fde047\" data-wb-pop=\"1\"/><text x=\"118\" y=\"42\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-hot\">توصيل على التوازي</text><text x=\"116\" y=\"70\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-main\">R₁</text><text x=\"116\" y=\"136\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-main\">R₂</text><text x=\"118\" y=\"188\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-good\">1/R = 1/R₁ + 1/R₂</text><text x=\"118\" y=\"210\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" class=\"wb-lbl-muted\">الجهد متساوٍ (V ثابت)</text><text x=\"118\" y=\"230\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" class=\"wb-lbl-muted\">التيار يتفرع (I₁ + I₂)</text></svg>"}, "inclined_plane": {"title": "📐 تحليل القوى على المستوى المائل", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"المستوى المائل وتحليل القوى\"><polygon points=\"75,232 395,232 395,78\" fill=\"rgba(148,163,184,0.16)\" stroke=\"#94a3b8\" stroke-width=\"2.6\" stroke-linejoin=\"round\"/><path d=\"M 122 232 A 47 47 0 0 0 116 212\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.2\"/><polygon points=\"212,140 264,115 280,149 228,174\" fill=\"rgba(56,189,248,0.28)\" stroke=\"#38bdf8\" stroke-width=\"2.5\"/><circle cx=\"246\" cy=\"144\" r=\"4\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"246\" y1=\"144\" x2=\"215\" y2=\"80\" stroke=\"#34d399\" stroke-width=\"2.8\"/><polygon points=\"212,73 211,86 222,81\" fill=\"#34d399\" data-wb-pop=\"1\"/><line x1=\"246\" y1=\"144\" x2=\"246\" y2=\"225\" stroke=\"#ef4444\" stroke-width=\"2.8\"/><polygon points=\"246,232 240,221 252,221\" fill=\"#ef4444\" data-wb-pop=\"1\"/><line x1=\"246\" y1=\"144\" x2=\"275\" y2=\"204\" stroke=\"#fb923c\" stroke-width=\"2.2\" stroke-dasharray=\"5 3\"/><polygon points=\"278,210 268,203 278,198\" fill=\"#fb923c\" data-wb-pop=\"1\"/><line x1=\"246\" y1=\"144\" x2=\"180\" y2=\"176\" stroke=\"#f472b6\" stroke-width=\"2.5\" stroke-dasharray=\"5 3\"/><polygon points=\"173,179 185,179 180,169\" fill=\"#f472b6\" data-wb-pop=\"1\"/><line x1=\"246\" y1=\"144\" x2=\"306\" y2=\"115\" stroke=\"#fde047\" stroke-width=\"2.5\"/><polygon points=\"313,112 301,111 306,121\" fill=\"#fde047\" data-wb-pop=\"1\"/><text x=\"134\" y=\"224\" text-anchor=\"start\" font-size=\"13.5\" font-weight=\"900\" class=\"wb-lbl-accent\">θ</text><text x=\"206\" y=\"72\" text-anchor=\"end\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-good\">رد الفعل (N)</text><text x=\"318\" y=\"108\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">الاحتكاك (f)</text><text x=\"168\" y=\"176\" text-anchor=\"end\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-hot\">mg sin θ</text><text x=\"236\" y=\"220\" text-anchor=\"end\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-hot\">الوزن (mg)</text><text x=\"284\" y=\"216\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">mg cos θ</text></svg>"}, "prism_light": {"title": "🌈 تحلل الضوء الأبيض عبر المنشور الزجاجي", "svg": "<svg viewBox=\"0 0 460 250\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"تحلل الضوء بالمنشور\"><line x1=\"35\" y1=\"145\" x2=\"178\" y2=\"112\" stroke=\"#ffffff\" stroke-width=\"4\"/><polygon points=\"225,42 142,202 308,202\" fill=\"rgba(56,189,248,0.16)\" stroke=\"#7dd3fc\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/><line x1=\"178\" y1=\"112\" x2=\"262\" y2=\"114\" stroke=\"#ef4444\" stroke-width=\"2.2\"/><line x1=\"178\" y1=\"112\" x2=\"268\" y2=\"128\" stroke=\"#22c55e\" stroke-width=\"2.2\"/><line x1=\"178\" y1=\"112\" x2=\"275\" y2=\"142\" stroke=\"#a855f7\" stroke-width=\"2.2\"/><line x1=\"262\" y1=\"114\" x2=\"412\" y2=\"96\" stroke=\"#ef4444\" stroke-width=\"2.6\"/><line x1=\"264\" y1=\"119\" x2=\"412\" y2=\"112\" stroke=\"#f97316\" stroke-width=\"2.6\"/><line x1=\"266\" y1=\"124\" x2=\"412\" y2=\"128\" stroke=\"#eab308\" stroke-width=\"2.6\"/><line x1=\"268\" y1=\"129\" x2=\"412\" y2=\"144\" stroke=\"#22c55e\" stroke-width=\"2.6\"/><line x1=\"270\" y1=\"134\" x2=\"412\" y2=\"160\" stroke=\"#06b6d4\" stroke-width=\"2.6\"/><line x1=\"273\" y1=\"138\" x2=\"412\" y2=\"176\" stroke=\"#3b82f6\" stroke-width=\"2.6\"/><line x1=\"275\" y1=\"142\" x2=\"412\" y2=\"192\" stroke=\"#a855f7\" stroke-width=\"2.6\"/><text x=\"92\" y=\"112\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-main\">ضوء أبيض</text><text x=\"225\" y=\"226\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-river\">منشور زجاجي</text><text x=\"418\" y=\"99\" text-anchor=\"start\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-hot\">أحمر (أقل انحرافاً)</text><text x=\"418\" y=\"148\" text-anchor=\"start\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-good\">أخضر</text><text x=\"418\" y=\"196\" text-anchor=\"start\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-accent\">بنفسجي (أكثر انحرافاً)</text></svg>"}, "atom_bohr": {"title": "⚛️ التركيب الذري (نموذج بور)", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"التركيب الذري\"><circle cx=\"210\" cy=\"135\" r=\"46\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/><circle cx=\"210\" cy=\"135\" r=\"82\" fill=\"none\" stroke=\"#34d399\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/><circle cx=\"210\" cy=\"135\" r=\"112\" fill=\"none\" stroke=\"#f472b6\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/><circle cx=\"210\" cy=\"135\" r=\"18\" fill=\"rgba(239,68,68,0.28)\" stroke=\"#ef4444\" stroke-width=\"2.2\" data-wb-pop=\"1\"/><circle cx=\"204\" cy=\"131\" r=\"5\" fill=\"#ef4444\" data-wb-pop=\"1\"/><circle cx=\"215\" cy=\"130\" r=\"5\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><circle cx=\"209\" cy=\"141\" r=\"5\" fill=\"#ef4444\" data-wb-pop=\"1\"/><circle cx=\"216\" cy=\"140\" r=\"4.5\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><circle cx=\"210\" cy=\"89\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"210\" cy=\"181\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"128\" cy=\"135\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"292\" cy=\"135\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"210\" cy=\"53\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"210\" cy=\"217\" r=\"5.5\" fill=\"#fde047\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><circle cx=\"322\" cy=\"135\" r=\"5.5\" fill=\"#38bdf8\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-wb-pop=\"1\"/><line x1=\"226\" y1=\"126\" x2=\"342\" y2=\"62\" stroke=\"#ef4444\" stroke-width=\"1.4\" opacity=\"0.7\"/><line x1=\"322\" y1=\"135\" x2=\"346\" y2=\"135\" stroke=\"#fde047\" stroke-width=\"1.4\" opacity=\"0.7\"/><text x=\"350\" y=\"64\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-hot\">النواة (p⁺ + n⁰)</text><text x=\"350\" y=\"139\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">إلكترون (e⁻)</text><text x=\"350\" y=\"182\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-river\">المدار الأول (K)</text><text x=\"350\" y=\"204\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-good\">المدار الثاني (L)</text><text x=\"350\" y=\"226\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-hot\">المدار الثالث (M)</text></svg>"}, "states_of_matter": {"title": "🧊 حالات المادة الثلاث وترتيب الجزيئات", "svg": "<svg viewBox=\"0 0 460 250\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"حالات المادة الثلاث\"><rect x=\"315\" y=\"54\" width=\"115\" height=\"115\" rx=\"14\" fill=\"rgba(56,189,248,0.12)\" stroke=\"#38bdf8\" stroke-width=\"2.4\"/><rect x=\"172\" y=\"54\" width=\"115\" height=\"115\" rx=\"14\" fill=\"rgba(52,211,153,0.12)\" stroke=\"#34d399\" stroke-width=\"2.4\"/><rect x=\"30\" y=\"54\" width=\"115\" height=\"115\" rx=\"14\" fill=\"rgba(244,114,182,0.12)\" stroke=\"#f472b6\" stroke-width=\"2.4\"/><circle cx=\"344\" cy=\"84\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"372\" cy=\"84\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"400\" cy=\"84\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"344\" cy=\"112\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"372\" cy=\"112\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"400\" cy=\"112\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"344\" cy=\"140\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"372\" cy=\"140\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"400\" cy=\"140\" r=\"9\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><circle cx=\"198\" cy=\"146\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"223\" cy=\"150\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"250\" cy=\"145\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"268\" cy=\"134\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"208\" cy=\"122\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"235\" cy=\"126\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"256\" cy=\"112\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"195\" cy=\"102\" r=\"8.5\" fill=\"#34d399\" data-wb-pop=\"1\"/><circle cx=\"56\" cy=\"82\" r=\"7.5\" fill=\"#f472b6\" data-wb-pop=\"1\"/><circle cx=\"116\" cy=\"76\" r=\"7.5\" fill=\"#f472b6\" data-wb-pop=\"1\"/><circle cx=\"88\" cy=\"116\" r=\"7.5\" fill=\"#f472b6\" data-wb-pop=\"1\"/><circle cx=\"52\" cy=\"144\" r=\"7.5\" fill=\"#f472b6\" data-wb-pop=\"1\"/><circle cx=\"122\" cy=\"146\" r=\"7.5\" fill=\"#f472b6\" data-wb-pop=\"1\"/><line x1=\"312\" y1=\"98\" x2=\"291\" y2=\"98\" stroke=\"#ef4444\" stroke-width=\"2.4\"/><polygon points=\"287,98 295,93 295,103\" fill=\"#ef4444\" data-wb-pop=\"1\"/><line x1=\"169\" y1=\"98\" x2=\"148\" y2=\"98\" stroke=\"#ef4444\" stroke-width=\"2.4\"/><polygon points=\"144,98 152,93 152,103\" fill=\"#ef4444\" data-wb-pop=\"1\"/><line x1=\"290\" y1=\"130\" x2=\"311\" y2=\"130\" stroke=\"#38bdf8\" stroke-width=\"2.4\"/><polygon points=\"315,130 307,125 307,135\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><line x1=\"147\" y1=\"130\" x2=\"168\" y2=\"130\" stroke=\"#38bdf8\" stroke-width=\"2.4\"/><polygon points=\"172,130 164,125 164,135\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><text x=\"372\" y=\"38\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-river\">الحالة الصلبة</text><text x=\"230\" y=\"38\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-good\">الحالة السائلة</text><text x=\"87\" y=\"38\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"900\" class=\"wb-lbl-hot\">الحالة الغازية</text><text x=\"372\" y=\"192\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">متماسكة ومنتظمة</text><text x=\"230\" y=\"192\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">تتحرك وتنزلق</text><text x=\"87\" y=\"192\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">متباعدة وسريعة</text><text x=\"230\" y=\"224\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">التسخين: انصهار ← تبخر   |   التبريد: تكاثف → تجمد</text></svg>"}, "plant_cell": {"title": "🌿 تركيب الخلية النباتية", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"الخلية النباتية\"><polygon points=\"140,36 300,36 342,135 300,234 140,234 98,135\" fill=\"rgba(16,185,129,0.12)\" stroke=\"#10b981\" stroke-width=\"4\" stroke-linejoin=\"round\"/><polygon points=\"148,46 292,46 330,135 292,224 148,224 110,135\" fill=\"rgba(52,211,153,0.06)\" stroke=\"#fde047\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/><path d=\"M 162 82 C 185 68, 255 72, 266 105 C 276 142, 262 184, 224 192 C 184 198, 152 178, 150 135 C 149 105, 150 90, 162 82 Z\" fill=\"rgba(56,189,248,0.22)\" stroke=\"#38bdf8\" stroke-width=\"2.2\"/><circle cx=\"288\" cy=\"112\" r=\"22\" fill=\"rgba(168,85,247,0.32)\" stroke=\"#c084fc\" stroke-width=\"2.4\" data-wb-pop=\"1\"/><circle cx=\"288\" cy=\"112\" r=\"7\" fill=\"#c084fc\" data-wb-pop=\"1\"/><ellipse cx=\"180\" cy=\"64\" rx=\"14\" ry=\"7\" fill=\"rgba(34,197,94,0.45)\" stroke=\"#22c55e\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><ellipse cx=\"282\" cy=\"176\" rx=\"14\" ry=\"7\" fill=\"rgba(34,197,94,0.45)\" stroke=\"#22c55e\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><ellipse cx=\"142\" cy=\"182\" rx=\"12\" ry=\"6.5\" fill=\"rgba(34,197,94,0.45)\" stroke=\"#22c55e\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><ellipse cx=\"222\" cy=\"208\" rx=\"15\" ry=\"7\" fill=\"rgba(251,146,60,0.35)\" stroke=\"#fb923c\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><line x1=\"322\" y1=\"68\" x2=\"365\" y2=\"52\" stroke=\"#10b981\" stroke-width=\"1.4\"/><line x1=\"308\" y1=\"112\" x2=\"365\" y2=\"108\" stroke=\"#c084fc\" stroke-width=\"1.4\"/><line x1=\"296\" y1=\"176\" x2=\"365\" y2=\"176\" stroke=\"#22c55e\" stroke-width=\"1.4\"/><line x1=\"150\" y1=\"132\" x2=\"94\" y2=\"112\" stroke=\"#38bdf8\" stroke-width=\"1.4\"/><line x1=\"208\" y1=\"208\" x2=\"96\" y2=\"212\" stroke=\"#fb923c\" stroke-width=\"1.4\"/><text x=\"370\" y=\"55\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">جدار خلوي</text><text x=\"370\" y=\"111\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">النواة</text><text x=\"370\" y=\"180\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">بلاستيدة خضراء</text><text x=\"88\" y=\"114\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">فجوة عصارية</text><text x=\"90\" y=\"216\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">ميتوكوندريا</text><text x=\"208\" y=\"138\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-river\">فجوة كبيرة</text></svg>"}, "animal_cell": {"title": "🧬 تركيب الخلية الحيوانية", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"الخلية الحيوانية\"><path d=\"M 132 76 C 175 26, 286 28, 326 78 C 362 122, 352 198, 294 226 C 234 252, 146 238, 114 186 C 90 146, 102 108, 132 76 Z\" fill=\"rgba(56,189,248,0.12)\" stroke=\"#38bdf8\" stroke-width=\"3\"/><circle cx=\"222\" cy=\"128\" r=\"34\" fill=\"rgba(168,85,247,0.28)\" stroke=\"#c084fc\" stroke-width=\"2.6\" data-wb-pop=\"1\"/><circle cx=\"222\" cy=\"128\" r=\"11\" fill=\"#c084fc\" data-wb-pop=\"1\"/><ellipse cx=\"294\" cy=\"112\" rx=\"18\" ry=\"9\" transform=\"rotate(20 294 112)\" fill=\"rgba(251,146,60,0.35)\" stroke=\"#fb923c\" stroke-width=\"2\" data-wb-pop=\"1\"/><ellipse cx=\"152\" cy=\"166\" rx=\"17\" ry=\"8.5\" transform=\"rotate(-25 152 166)\" fill=\"rgba(251,146,60,0.35)\" stroke=\"#fb923c\" stroke-width=\"2\" data-wb-pop=\"1\"/><path d=\"M 244 182 Q 272 172 294 184 M 248 192 Q 274 182 296 194 M 252 202 Q 274 194 292 204\" fill=\"none\" stroke=\"#34d399\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><circle cx=\"164\" cy=\"96\" r=\"10\" fill=\"rgba(253,224,71,0.22)\" stroke=\"#fde047\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><circle cx=\"190\" cy=\"186\" r=\"3\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"204\" cy=\"196\" r=\"3\" fill=\"#fde047\" data-wb-pop=\"1\"/><circle cx=\"268\" cy=\"76\" r=\"3\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"324\" y1=\"74\" x2=\"368\" y2=\"54\" stroke=\"#38bdf8\" stroke-width=\"1.4\"/><line x1=\"312\" y1=\"114\" x2=\"368\" y2=\"114\" stroke=\"#fb923c\" stroke-width=\"1.4\"/><line x1=\"296\" y1=\"192\" x2=\"368\" y2=\"196\" stroke=\"#34d399\" stroke-width=\"1.4\"/><line x1=\"188\" y1=\"126\" x2=\"90\" y2=\"114\" stroke=\"#c084fc\" stroke-width=\"1.4\"/><line x1=\"154\" y1=\"96\" x2=\"90\" y2=\"74\" stroke=\"#fde047\" stroke-width=\"1.4\"/><text x=\"372\" y=\"58\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">غشاء بلازمي</text><text x=\"372\" y=\"118\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">ميتوكوندريا</text><text x=\"372\" y=\"200\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">أجسام جولجي</text><text x=\"84\" y=\"78\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-accent\">فجوة صغيرة</text><text x=\"84\" y=\"118\" text-anchor=\"end\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">النواة والنوية</text><text x=\"86\" y=\"176\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-muted\">سيتوبلازم</text></svg>"}, "photosynthesis": {"title": "🌱 عملية البناء الضوئي في النبات", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"البناء الضوئي\"><circle cx=\"384\" cy=\"52\" r=\"24\" fill=\"rgba(253,224,71,0.35)\" stroke=\"#fde047\" stroke-width=\"2.5\" data-wb-pop=\"1\"/><line x1=\"358\" y1=\"68\" x2=\"294\" y2=\"108\" stroke=\"#fde047\" stroke-width=\"2.4\" stroke-dasharray=\"5 3\"/><polygon points=\"288,112 299,111 294,102\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"80\" y1=\"224\" x2=\"380\" y2=\"224\" stroke=\"#a16207\" stroke-width=\"3\"/><path d=\"M 230 224 L 230 105\" fill=\"none\" stroke=\"#22c55e\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M 230 224 Q 212 240 194 252 M 230 224 Q 232 244 228 258 M 230 224 Q 252 242 272 252\" fill=\"none\" stroke=\"#ca8a04\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M 230 148 C 258 108, 304 114, 306 138 C 290 162, 254 166, 230 148 Z\" fill=\"rgba(34,197,94,0.35)\" stroke=\"#22c55e\" stroke-width=\"2.4\"/><path d=\"M 230 128 C 198 90, 152 98, 152 122 C 166 146, 204 148, 230 128 Z\" fill=\"rgba(34,197,94,0.35)\" stroke=\"#22c55e\" stroke-width=\"2.4\"/><line x1=\"72\" y1=\"118\" x2=\"142\" y2=\"118\" stroke=\"#94a3b8\" stroke-width=\"2.5\"/><polygon points=\"148,118 138,113 138,123\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><line x1=\"186\" y1=\"96\" x2=\"128\" y2=\"56\" stroke=\"#38bdf8\" stroke-width=\"2.6\"/><polygon points=\"122,52 128,62 134,54\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><line x1=\"252\" y1=\"242\" x2=\"242\" y2=\"196\" stroke=\"#38bdf8\" stroke-width=\"2.4\"/><polygon points=\"240,190 238,201 247,198\" fill=\"#38bdf8\" data-wb-pop=\"1\"/><text x=\"384\" y=\"20\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">ضوء الشمس</text><text x=\"68\" y=\"114\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-main\">ثاني أكسيد الكربون</text><text x=\"68\" y=\"130\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-muted\">(CO₂ يدخل)</text><text x=\"116\" y=\"42\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">أكسجين (O₂ ينطلق)</text><text x=\"322\" y=\"176\" text-anchor=\"start\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-good\">غذاء (سكر الجلوكوز)</text><text x=\"302\" y=\"246\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">ماء وأملاح (H₂O)</text></svg>"}, "water_cycle": {"title": "🌧️ دورة الماء في الطبيعة", "svg": "<svg viewBox=\"0 0 460 265\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"دورة الماء في الطبيعة\"><circle cx=\"395\" cy=\"48\" r=\"22\" fill=\"rgba(253,224,71,0.38)\" stroke=\"#fde047\" stroke-width=\"2.4\" data-wb-pop=\"1\"/><path d=\"M 24 225 L 105 112 L 178 192 L 222 192 L 222 240 L 24 240 Z\" fill=\"rgba(148,163,184,0.22)\" stroke=\"#94a3b8\" stroke-width=\"2.2\" stroke-linejoin=\"round\"/><path d=\"M 218 205 Q 258 196 298 205 T 378 205 T 436 205 L 436 240 L 218 240 Z\" fill=\"rgba(56,189,248,0.28)\" stroke=\"#38bdf8\" stroke-width=\"2.4\"/><path d=\"M 102 74 C 86 74, 82 54, 100 50 C 106 34, 134 32, 144 48 C 162 48, 166 74, 146 74 Z\" fill=\"rgba(226,232,240,0.28)\" stroke=\"#cbd5e1\" stroke-width=\"2.2\"/><path d=\"M 220 72 C 204 72, 200 52, 218 48 C 224 32, 252 30, 262 46 C 280 46, 284 72, 264 72 Z\" fill=\"rgba(226,232,240,0.22)\" stroke=\"#cbd5e1\" stroke-width=\"2\"/><path d=\"M 315 190 Q 305 168 315 148 Q 325 128 315 108\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.4\"/><polygon points=\"315,100 309,111 321,111\" fill=\"#fde047\" data-wb-pop=\"1\"/><path d=\"M 355 190 Q 345 168 355 148 Q 365 128 355 108\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.4\"/><polygon points=\"355,100 349,111 361,111\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"292\" y1=\"58\" x2=\"174\" y2=\"58\" stroke=\"#cbd5e1\" stroke-width=\"2\" stroke-dasharray=\"5 3\"/><polygon points=\"166,58 177,53 177,63\" fill=\"#cbd5e1\" data-wb-pop=\"1\"/><line x1=\"106\" y1=\"82\" x2=\"100\" y2=\"100\" stroke=\"#38bdf8\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><line x1=\"126\" y1=\"82\" x2=\"120\" y2=\"104\" stroke=\"#38bdf8\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><line x1=\"146\" y1=\"82\" x2=\"140\" y2=\"102\" stroke=\"#38bdf8\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M 142 156 Q 174 176 218 198\" fill=\"none\" stroke=\"#34d399\" stroke-width=\"2.6\"/><polygon points=\"224,200 213,202 217,192\" fill=\"#34d399\" data-wb-pop=\"1\"/><text x=\"395\" y=\"18\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-accent\">الشمس</text><text x=\"336\" y=\"152\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">1. التبخر</text><text x=\"242\" y=\"25\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-main\">2. التكاثف (سحب)</text><text x=\"64\" y=\"96\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">3. الهطول</text><text x=\"196\" y=\"166\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">4. جريان سطحي</text><text x=\"334\" y=\"228\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">بحار وأنهار</text></svg>"}, "heart_circulation": {"title": "❤️ حجرات القلب ومسار الدورة الدموية", "svg": "<svg viewBox=\"0 0 460 270\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"القلب والدورة الدموية\"><rect x=\"155\" y=\"62\" width=\"72\" height=\"66\" rx=\"14\" fill=\"rgba(56,189,248,0.22)\" stroke=\"#38bdf8\" stroke-width=\"2.5\"/><rect x=\"155\" y=\"138\" width=\"72\" height=\"74\" rx=\"14\" fill=\"rgba(56,189,248,0.32)\" stroke=\"#38bdf8\" stroke-width=\"2.5\"/><rect x=\"235\" y=\"62\" width=\"72\" height=\"66\" rx=\"14\" fill=\"rgba(239,68,68,0.22)\" stroke=\"#ef4444\" stroke-width=\"2.5\"/><rect x=\"235\" y=\"138\" width=\"72\" height=\"74\" rx=\"14\" fill=\"rgba(239,68,68,0.32)\" stroke=\"#ef4444\" stroke-width=\"2.5\"/><line x1=\"191\" y1=\"118\" x2=\"191\" y2=\"146\" stroke=\"#fde047\" stroke-width=\"2.5\"/><polygon points=\"191,152 186,143 196,143\" fill=\"#fde047\" data-wb-pop=\"1\"/><line x1=\"271\" y1=\"118\" x2=\"271\" y2=\"146\" stroke=\"#fde047\" stroke-width=\"2.5\"/><polygon points=\"271,152 266,143 276,143\" fill=\"#fde047\" data-wb-pop=\"1\"/><path d=\"M 155 175 L 92 175 L 92 34 L 271 34 L 271 58\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.4\" stroke-dasharray=\"5 3\"/><path d=\"M 307 175 L 368 175 L 368 242 L 116 242 L 116 95 L 151 95\" fill=\"none\" stroke=\"#ef4444\" stroke-width=\"2.4\" stroke-dasharray=\"5 3\"/><text x=\"191\" y=\"98\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">الأذين الأيمن</text><text x=\"191\" y=\"182\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">البطين الأيمن</text><text x=\"271\" y=\"98\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">الأذين الأيسر</text><text x=\"271\" y=\"182\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">البطين الأيسر</text><text x=\"190\" y=\"23\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">إلى الرئتين (دورة صغرى)</text><text x=\"242\" y=\"259\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-hot\">إلى جميع خلايا الجسم (دورة كبرى)</text><text x=\"72\" y=\"128\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-river\">دم غير مؤكسج</text><text x=\"394\" y=\"138\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-hot\">دم مؤكسج</text></svg>"}, "solar_system": {"title": "🪐 المجموعة الشمسية وترتيب الكواكب", "svg": "<svg viewBox=\"0 0 460 250\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"المجموعة الشمسية\"><circle cx=\"430\" cy=\"128\" r=\"46\" fill=\"rgba(251,191,36,0.45)\" stroke=\"#fde047\" stroke-width=\"3\" data-wb-pop=\"1\"/><path d=\"M 366 64 A 86 86 0 0 0 366 192\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 332 48 A 118 118 0 0 0 332 208\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 294 36 A 152 152 0 0 0 294 220\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 254 28 A 190 190 0 0 0 254 228\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 204 20 A 238 238 0 0 0 204 236\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 146 16 A 295 295 0 0 0 146 240\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 92 18 A 348 348 0 0 0 92 238\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><path d=\"M 46 24 A 394 394 0 0 0 46 232\" fill=\"none\" stroke=\"rgba(148,163,184,0.32)\" stroke-width=\"1.2\"/><circle cx=\"354\" cy=\"128\" r=\"5\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><circle cx=\"320\" cy=\"128\" r=\"7\" fill=\"#fbbf24\" data-wb-pop=\"1\"/><circle cx=\"282\" cy=\"128\" r=\"8\" fill=\"#38bdf8\" stroke=\"#34d399\" stroke-width=\"1.8\" data-wb-pop=\"1\"/><circle cx=\"242\" cy=\"128\" r=\"6.5\" fill=\"#ef4444\" data-wb-pop=\"1\"/><circle cx=\"192\" cy=\"128\" r=\"15\" fill=\"#f59e0b\" stroke=\"#fde68a\" stroke-width=\"1.5\" data-wb-pop=\"1\"/><ellipse cx=\"136\" cy=\"128\" rx=\"22\" ry=\"6\" transform=\"rotate(-18 136 128)\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.2\"/><circle cx=\"136\" cy=\"128\" r=\"11\" fill=\"#eab308\" data-wb-pop=\"1\"/><circle cx=\"82\" cy=\"128\" r=\"8.5\" fill=\"#22d3ee\" data-wb-pop=\"1\"/><circle cx=\"38\" cy=\"128\" r=\"8.5\" fill=\"#3b82f6\" data-wb-pop=\"1\"/><text x=\"424\" y=\"132\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">الشمس</text><text x=\"354\" y=\"106\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">عطارد</text><text x=\"320\" y=\"156\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-main\">الزهرة</text><text x=\"282\" y=\"102\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-river\">الأرض</text><text x=\"242\" y=\"156\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-hot\">المريخ</text><text x=\"192\" y=\"98\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-accent\">المشتري</text><text x=\"136\" y=\"164\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"900\" class=\"wb-lbl-accent\">زحل</text><text x=\"82\" y=\"102\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-river\">أورانوس</text><text x=\"38\" y=\"156\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" class=\"wb-lbl-river\">نبتون</text></svg>"}, "parabola_quadratic": {"title": "📊 منحنى الدالة التربيعية وجذور المعادلة", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"منحنى الدالة التربيعية\"><line x1=\"60\" y1=\"168\" x2=\"400\" y2=\"168\" stroke=\"#94a3b8\" stroke-width=\"2\"/><line x1=\"230\" y1=\"240\" x2=\"230\" y2=\"26\" stroke=\"#94a3b8\" stroke-width=\"2\"/><polygon points=\"406,168 396,163 396,173\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><polygon points=\"230,20 225,30 235,30\" fill=\"#94a3b8\" data-wb-pop=\"1\"/><line x1=\"255\" y1=\"36\" x2=\"255\" y2=\"232\" stroke=\"#fde047\" stroke-width=\"1.5\" stroke-dasharray=\"5 4\" opacity=\"0.8\"/><path d=\"M 145 48 Q 255 380 365 48\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><circle cx=\"190\" cy=\"168\" r=\"5\" fill=\"#34d399\" stroke=\"#ffffff\" stroke-width=\"1.3\" data-wb-pop=\"1\"/><circle cx=\"320\" cy=\"168\" r=\"5\" fill=\"#34d399\" stroke=\"#ffffff\" stroke-width=\"1.3\" data-wb-pop=\"1\"/><circle cx=\"255\" cy=\"214\" r=\"5\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.3\" data-wb-pop=\"1\"/><text x=\"412\" y=\"172\" text-anchor=\"start\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-main\">س</text><text x=\"230\" y=\"15\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-main\">ص</text><text x=\"180\" y=\"158\" text-anchor=\"end\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">الجذر س₁</text><text x=\"330\" y=\"158\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-good\">الجذر س₂</text><text x=\"264\" y=\"232\" text-anchor=\"start\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-hot\">رأس المنحنى</text><text x=\"262\" y=\"54\" text-anchor=\"start\" font-size=\"11\" font-weight=\"800\" class=\"wb-lbl-accent\">محور التماثل</text><text x=\"115\" y=\"76\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">ص = أس² + ب س + جـ</text></svg>"}, "magnet_field": {"title": "🧲 المجال المغناطيسي وخطوط الفيض", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"المجال المغناطيسي\"><path d=\"M 155 110 C 175 40, 285 40, 305 110\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2\"/><path d=\"M 142 110 C 160 12, 300 12, 318 110\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"1.8\" stroke-dasharray=\"6 3\"/><path d=\"M 155 150 C 175 220, 285 220, 305 150\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2\"/><path d=\"M 142 150 C 160 248, 300 248, 318 150\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"1.8\" stroke-dasharray=\"6 3\"/><polygon points=\"236,58 224,52 224,64\" fill=\"#fde047\" data-wb-pop=\"1\"/><polygon points=\"236,202 224,196 224,208\" fill=\"#fde047\" data-wb-pop=\"1\"/><rect x=\"135\" y=\"110\" width=\"95\" height=\"40\" rx=\"5\" fill=\"rgba(239,68,68,0.45)\" stroke=\"#ef4444\" stroke-width=\"2.5\"/><rect x=\"230\" y=\"110\" width=\"95\" height=\"40\" rx=\"5\" fill=\"rgba(59,130,246,0.45)\" stroke=\"#3b82f6\" stroke-width=\"2.5\"/><text x=\"182\" y=\"136\" text-anchor=\"middle\" font-size=\"16\" font-weight=\"900\" class=\"wb-lbl-main\">شمالي (N)</text><text x=\"278\" y=\"136\" text-anchor=\"middle\" font-size=\"16\" font-weight=\"900\" class=\"wb-lbl-main\">جنوبي (S)</text><text x=\"230\" y=\"34\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-accent\">تخرج الخطوط من القطب الشمالي إلى الجنوبي</text></svg>"}, "water_molecule": {"title": "🧪 جزيء الماء (H₂O) والرابطة التساهمية", "svg": "<svg viewBox=\"0 0 460 260\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"جزيء الماء\"><line x1=\"230\" y1=\"102\" x2=\"152\" y2=\"178\" stroke=\"#fde047\" stroke-width=\"5\" stroke-linecap=\"round\"/><line x1=\"230\" y1=\"102\" x2=\"308\" y2=\"178\" stroke=\"#fde047\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M 196 136 A 48 48 0 0 0 264 136\" fill=\"none\" stroke=\"#34d399\" stroke-width=\"2.2\" stroke-dasharray=\"4 3\"/><circle cx=\"230\" cy=\"102\" r=\"36\" fill=\"rgba(239,68,68,0.38)\" stroke=\"#ef4444\" stroke-width=\"3\" data-wb-pop=\"1\"/><circle cx=\"152\" cy=\"178\" r=\"24\" fill=\"rgba(56,189,248,0.34)\" stroke=\"#38bdf8\" stroke-width=\"2.6\" data-wb-pop=\"1\"/><circle cx=\"308\" cy=\"178\" r=\"24\" fill=\"rgba(56,189,248,0.34)\" stroke=\"#38bdf8\" stroke-width=\"2.6\" data-wb-pop=\"1\"/><text x=\"230\" y=\"109\" text-anchor=\"middle\" font-size=\"22\" font-weight=\"900\" class=\"wb-lbl-main\">O</text><text x=\"152\" y=\"185\" text-anchor=\"middle\" font-size=\"18\" font-weight=\"900\" class=\"wb-lbl-main\">H</text><text x=\"308\" y=\"185\" text-anchor=\"middle\" font-size=\"18\" font-weight=\"900\" class=\"wb-lbl-main\">H</text><text x=\"230\" y=\"54\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-hot\">ذرة أكسجين (δ⁻)</text><text x=\"122\" y=\"220\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">هيدروجين (δ⁺)</text><text x=\"338\" y=\"220\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-river\">هيدروجين (δ⁺)</text><text x=\"230\" y=\"166\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-good\">104.5°</text><text x=\"230\" y=\"242\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"900\" class=\"wb-lbl-accent\">رابطة تساهمية قطبية</text></svg>"}, "lens_convex": {"title": "🔎 انكسار الضوء عبر العدسة المحدبة (المجمعة)", "svg": "<svg viewBox=\"0 0 460 250\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"العدسة المحدبة\"><line x1=\"25\" y1=\"125\" x2=\"435\" y2=\"125\" stroke=\"#94a3b8\" stroke-width=\"1.6\" stroke-dasharray=\"6 4\"/><path d=\"M 220 42 Q 252 125 220 208 Q 188 125 220 42 Z\" fill=\"rgba(56,189,248,0.22)\" stroke=\"#38bdf8\" stroke-width=\"2.8\"/><path d=\"M 45 78 L 220 78 L 395 156\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.4\"/><path d=\"M 45 125 L 395 125\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.2\"/><path d=\"M 45 172 L 220 172 L 395 94\" fill=\"none\" stroke=\"#fde047\" stroke-width=\"2.4\"/><circle cx=\"330\" cy=\"125\" r=\"5\" fill=\"#ef4444\" stroke=\"#ffffff\" stroke-width=\"1.3\" data-wb-pop=\"1\"/><circle cx=\"110\" cy=\"125\" r=\"4\" fill=\"#34d399\" data-wb-pop=\"1\"/><text x=\"220\" y=\"28\" text-anchor=\"middle\" font-size=\"13\" font-weight=\"900\" class=\"wb-lbl-river\">عدسة محدبة (مجمعة)</text><text x=\"330\" y=\"152\" text-anchor=\"middle\" font-size=\"12.5\" font-weight=\"900\" class=\"wb-lbl-hot\">البؤرة (F)</text><text x=\"110\" y=\"150\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-good\">F′</text><text x=\"108\" y=\"68\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"900\" class=\"wb-lbl-accent\">أشعة متوازية</text><text x=\"275\" y=\"226\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" class=\"wb-lbl-muted\">البعد البؤري (f)</text></svg>"}};

        const WB_DIAGRAM_IDS = Object.keys(WB_PRECISION_DIAGRAMS);

        function normalizeArForDiagram(txt) {
            return String(txt || '')
                .toLowerCase()
                .replace(/[\u064B-\u065F\u0670]/g, '')
                .replace(/[أإآ]/g, 'ا')
                .replace(/ة/g, 'ه')
                .replace(/ى/g, 'ي')
                .replace(/\s+/g, ' ')
                .trim();
        }

        function detectWbDiagramId(topicText, extraText) {
            const t = normalizeArForDiagram(topicText);
            const all = normalizeArForDiagram((topicText || '') + ' ' + (extraText || ''));
            if (!all) return '';

            // 1. Geography (Sudan, Nile, Africa) — highest priority when requested
            if (/(خريطه\s*السودان|موقع\s*السودان|حدود\s*السودان|جغرافيه\s*السودان|مدن\s*السودان|ولايات\s*السودان|خارطه\s*السودان)/.test(all)) {
                return 'sudan_map';
            }
            if (/السودان/.test(t) && /(خريطه|خارطه|ارسم|رسم|حدود|موقع|تضاريس|جغرافي)/.test(all)) {
                return 'sudan_map';
            }
            if (/(نهر\s*النيل|حوض\s*النيل|النيل\s*الازرق|النيل\s*الابيض|المقرن|روافد\s*النيل|سد\s*مروي|نهر\s*عطبره)/.test(t)) {
                return 'nile_basin';
            }
            if (/(خريطه\s*افريقيا|قاره\s*افريقيا|موقع\s*افريقيا|خارطه\s*افريقيا)/.test(all)) {
                return 'africa_map';
            }

            // 2. Mathematics & Geometry
            if (/(فيثاغورس|مثلث\s*قائم|المثلث\s*القائم|النسب\s*المثلثيه|جيب\s*الزاويه|الوتر\s*والمقابل)/.test(all)) {
                return 'right_triangle';
            }
            if (/(عناصر\s*الدائره|محيط\s*الدائره|مساحه\s*الدائره|الوتر\s*والمماس|نصف\s*القطر)/.test(all)) {
                return 'circle_geometry';
            }
            if (/(المستوي\s*الديكارتي|المستوى\s*الديكارتي|محاور\s*الاحداثيات|المستوي\s*الاحداثي|الارباع\s*الاربعه)/.test(all)) {
                return 'coordinate_plane';
            }
            if (/(المعادله\s*التربيعيه|الداله\s*التربيعيه|القطع\s*المكافئ|القانون\s*العام)/.test(t)) {
                return 'parabola_quadratic';
            }

            // 3. Physics
            if (/(توالي\s*وتوازي|التوالي\s*والتوازي|توصيل\s*المقاومات)/.test(all)) {
                return 'series_parallel';
            }
            if (/(قانون\s*اوم|دائره\s*كهربائيه|الدائره\s*الكهربائيه|الاميتر|الفولتميتر|شده\s*التيار)/.test(all)) {
                return 'electric_circuit';
            }
            if (/(المستوي\s*المائل|السطح\s*المائل|تحليل\s*القوي|تحليل\s*القوى|قوانين\s*نيوتن|قوه\s*الاحتكاك)/.test(t)) {
                return 'inclined_plane';
            }
            if (/(المنشور\s*الزجاجي|تحلل\s*الضوء|الوان\s*الطيف)/.test(all)) {
                return 'prism_light';
            }
            if (/(العدسه\s*المحدبه|العدسات\s*المحدبه|انكسار\s*الضوء\s*في\s*العدس)/.test(all)) {
                return 'lens_convex';
            }
            if (/(المجال\s*المغناطيسي|خطوط\s*الفيض|اقطاب\s*المغناطيس|المغناطيس)/.test(t)) {
                return 'magnet_field';
            }

            // 4. Chemistry
            if (/(التركيب\s*الذري|تركيب\s*الذره|نموذج\s*بور|مستويات\s*الطاقه|البروتونات\s*والالكترونات)/.test(all)) {
                return 'atom_bohr';
            }
            if (/(جزيء\s*الماء|الرابطه\s*التساهميه|h2o)/.test(all)) {
                return 'water_molecule';
            }
            if (/(حالات\s*الماده|صلب\s*وسائل\s*وغاز|تحولات\s*الماده)/.test(all)) {
                return 'states_of_matter';
            }

            // 5. Biology & Earth Science
            if (/(الخليه\s*النباتيه)/.test(all)) return 'plant_cell';
            if (/(الخليه\s*الحيوانيه)/.test(all)) return 'animal_cell';
            if (/(البناء\s*الضوئي|التمثيل\s*الضوئي)/.test(all)) return 'photosynthesis';
            if (/(دوره\s*الماء|دوره\s*المياه|التبخر\s*والتكاثف)/.test(all)) return 'water_cycle';
            if (/(الدوره\s*الدمويه|حجرات\s*القلب|الاذين\s*والبطين|تركيب\s*القلب)/.test(all)) return 'heart_circulation';
            if (/(المجموعه\s*الشمسيه|النظام\s*الشمسي|كواكب\s*المجموعه)/.test(all)) return 'solar_system';

            return '';
        }

        function isLazyPlaceholderSvg(svgStr, topicText) {
            if (!svgStr) return false;
            try {
                const parser = new DOMParser();
                const doc = parser.parseFromString(svgStr, 'image/svg+xml');
                const svg = doc.querySelector('svg');
                if (!svg) return true;
                const paths = svg.querySelectorAll('path, polygon, polyline, line, rect').length;
                const circles = svg.querySelectorAll('circle, ellipse').length;
                const normTopic = normalizeArForDiagram(topicText);
                const expectsCircle = /(دائره|كره|حلقه|ذره|خليه|شمس|كوكب|قمر)/.test(normTopic);
                // If AI drew just 1-2 lonely circles/ellipses with zero paths/lines for a non-circle topic (like a map!)
                if (!expectsCircle && paths === 0 && circles <= 2) return true;
                // If AI tried to draw a map with fewer than 12 coordinate points in its path
                if (/(خريطه|خارطه|السودان|افريقيا|قاره|دوله)/.test(normTopic)) {
                    const dAll = Array.from(svg.querySelectorAll('path')).map(p => p.getAttribute('d') || '').join(' ');
                    const nums = dAll.match(/-?\d+(?:\.\d+)?/g) || [];
                    if (nums.length < 24) return true;
                }
                return false;
            } catch (e) {
                return false;
            }
        }

        function buildWhiteboardPrompt(topic, hasImage = false) {
            const grade = currentLoggedInUser?.grade || 'طالب مدرسة';
            const taskLine = hasImage
                ? `الطالب أرفق صورة لمسألة أو تمرين دراسي${topic ? ` مع الملاحظة: "${topic}"` : ''}.
اقرأ المسألة والأرقام والرموز من الصورة بدقة تامة أولاً، ثم اشرح الحل الكامل خطوة بخطوة على السبورة (الخطوة 1: نص المسألة والمعطيات والمطلوب -> الخطوة 2: القانون أو القاعدة المستخدمة -> الخطوات 3 و4: التعويض والحل الحسابي بالتفصيل -> الخطوة الأخيرة: الإجابة النهائية والتحقق ونصيحة للامتحان).`
                : `اشرح الموضوع التالي: "${topic}"`;
            return `أنت أستاذ سوداني متميز تشرح على سبورة الفصل لطالب في (${grade}).
${taskLine}

أرجع الإجابة بصيغة JSON صالحة فقط بدون أي نص خارج JSON، وفق هذا الهيكل الدقيق:
{
  "lessonTitle": "عنوان الدرس المختصر",
  "steps": [
    {
      "type": "title",
      "heading": "عنوان الخطوة",
      "boardText": "نص واضح ومختصر يُكتب على السبورة. للمعادلات استخدم صيغة LaTeX مثل $$V = I \\times R$$ أو $a^2 + b^2 = c^2$",
      "diagram": "",
      "svg": "",
      "diagramCaption": "",
      "speech": "الشرح الصوتي الودي والواضح بالعربية السهلة الذي سيقوله الأستاذ أثناء كتابة هذه الخطوة (بدون رموز رياضية إنجليزية، انطقها بالعربي)"
    }
  ]
}

قواعد مهمة جداً للرسم والشرح:
1. اجعل الدرس من 4 إلى 6 خطوات مرتبة: (title -> rule أو formula -> example -> summary).
2. اجعل boardText منظماً ومختصراً كما يُكتب على السبورة الحقيقية (سطور قصيرة وواضحة).
3. للرسم التوضيحي الدقيق (في خطوة واحدة فقط):
   أ) إذا كان الدرس يطابق أحد القوالب الهندسية/الجغرافية/العلمية الدقيقة المدمجة التالية، ضع اسمه الدقيق في حقل "diagram" واترك حقل "svg" فارغاً "":
      [${WB_DIAGRAM_IDS.join(', ')}]
      (مثلاً لخريطة السودان ضع "diagram": "sudan_map"، ولنهر النيل "nile_basin"، ولأفريقيا "africa_map"، ولمثلث فيثاغورس "right_triangle"، وللدائرة الكهربائية "electric_circuit").
   ب) إذا كان الدرس يحتاج رسماً آخر غير موجود في القائمة أعلاه (مثل شكل هندسي خاص أو مخطط أو تركيب علمي)، اترك "diagram": "" وضع في "svg" كود SVG دقيقاً ومتقناً بأبعاد viewBox="0 0 460 270" وبخطوط واضحة stroke-width="2.5" وألوان متباينة (#38bdf8، #fde047، #34d399، #f472b6) وتسميات عربية واضحة غير متداخلة، مع كتابة عنوان الرسم في "diagramCaption".
   ج) ممنوع منعاً باتاً رسم دائرة أو مربع عشوائي كبديل لخريطة أو عضو حيوي أو جهاز معقد؛ إذا لم يتوفر قالب أو رسم حقيقي دقيق اترك "diagram" و"svg" فارغين "".
4. اجعل "speech" طبيعياً وممتعاً وكأنك معلم حقيقي تكتب وترسم وتشرح أمام السبورة، وخاطب الطالب بعبارات عامة محفزة (مثل "يا بطل" أو "عزيزي الطالب") دون ذكر اسم شخص محدد.`;
        }

        function sanitizeSvgMarkup(rawSvg) {
            const str = String(rawSvg || '').trim();
            if (!str || !/<svg[\s>]/i.test(str)) return '';
            const m = str.match(/<svg[\s\S]*?<\/svg>/i);
            if (!m) return '';
            try {
                const parser = new DOMParser();
                const docSvg = parser.parseFromString(m[0], 'image/svg+xml');
                const svgEl = docSvg.querySelector('svg');
                if (!svgEl || docSvg.querySelector('parsererror')) return '';

                svgEl.querySelectorAll('script, foreignObject, iframe, object, embed, link, style').forEach(n => n.remove());

                const allEls = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
                allEls.forEach(el => {
                    Array.from(el.attributes || []).forEach(attr => {
                        const name = attr.name.toLowerCase();
                        const val = (attr.value || '').trim().toLowerCase();
                        if (name.startsWith('on') || val.startsWith('javascript:') || val.startsWith('data:text/html')) {
                            el.removeAttribute(attr.name);
                        }
                    });
                });

                // Ensure Arabic SVG text labels stay crisp and legible on iOS Safari & both board themes
                svgEl.querySelectorAll('text').forEach(tEl => {
                    if (!tEl.getAttribute('class')) {
                        const f = (tEl.getAttribute('fill') || '').toLowerCase();
                        if (!f || f === '#fff' || f === '#ffffff' || f === 'white' || f === '#000' || f === '#000000' || f === 'black') {
                            tEl.removeAttribute('fill');
                            tEl.setAttribute('class', 'wb-lbl-main');
                        }
                    }
                    if (!tEl.getAttribute('font-size')) tEl.setAttribute('font-size', '12.5');
                });

                if (!svgEl.getAttribute('viewBox')) {
                    const w = parseFloat(svgEl.getAttribute('width')) || 460;
                    const h = parseFloat(svgEl.getAttribute('height')) || 270;
                    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
                }
                svgEl.removeAttribute('width');
                svgEl.removeAttribute('height');
                return svgEl.outerHTML;
            } catch (e) {
                return '';
            }
        }

        function buildWbSvgBoxElement(step) {
            const svgBox = document.createElement('div');
            svgBox.className = 'wb-svg-box';
            const caption = step.diagramCaption || '';
            const capRow = document.createElement('div');
            capRow.className = 'wb-svg-caption-row';
            const capTitle = document.createElement('span');
            capTitle.textContent = caption || '🎨 رسم توضيحي على السبورة';
            const zoomBtn = document.createElement('button');
            zoomBtn.type = 'button';
            zoomBtn.className = 'wb-svg-zoom-btn';
            zoomBtn.textContent = '🔍 تكبير';
            zoomBtn.onclick = function() {
                const expanded = svgBox.classList.toggle('is-expanded');
                zoomBtn.textContent = expanded ? '↙️ تصغير' : '🔍 تكبير';
            };
            capRow.appendChild(capTitle);
            capRow.appendChild(zoomBtn);
            svgBox.appendChild(capRow);

            const svgHolder = document.createElement('div');
            svgHolder.style.width = '100%';
            svgHolder.style.display = 'flex';
            svgHolder.style.justifyContent = 'center';
            svgHolder.innerHTML = step.svg;
            svgBox.appendChild(svgHolder);
            return svgBox;
        }

        function parseWhiteboardLesson(rawReply, fallbackTopic) {
            const raw = String(rawReply || '').trim();

            const candidates = [];
            const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
            if (fenced && fenced[1]) candidates.push(fenced[1].trim());
            const firstBrace = raw.indexOf('{');
            const lastBrace = raw.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace > firstBrace) {
                candidates.push(raw.slice(firstBrace, lastBrace + 1));
            }
            candidates.push(raw);

            let parsedLesson = null;

            for (const cand of candidates) {
                try {
                    const obj = JSON.parse(cand);
                    if (obj && Array.isArray(obj.steps) && obj.steps.length > 0) {
                        const lessonTitle = String(obj.lessonTitle || fallbackTopic || 'درس على السبورة').trim();
                        const validSteps = obj.steps
                            .map((s, idx) => {
                                const diagKey = String(s.diagram || '').trim().toLowerCase();
                                const preset = WB_PRECISION_DIAGRAMS[diagKey] || null;
                                let cleanSvg = '';
                                let diagCaption = String(s.diagramCaption || '').trim();

                                if (preset) {
                                    cleanSvg = sanitizeSvgMarkup(preset.svg);
                                    if (!diagCaption) diagCaption = preset.title;
                                } else if (s.svg) {
                                    const candSvg = sanitizeSvgMarkup(s.svg);
                                    if (candSvg && !isLazyPlaceholderSvg(candSvg, (fallbackTopic || '') + ' ' + lessonTitle + ' ' + (s.heading || ''))) {
                                        cleanSvg = candSvg;
                                    }
                                }

                                return {
                                    type: ['title', 'rule', 'formula', 'example', 'svg', 'summary'].includes(s.type) ? s.type : (idx === 0 ? 'title' : 'rule'),
                                    heading: String(s.heading || `الخطوة ${idx + 1}`).trim(),
                                    boardText: String(s.boardText || s.text || '').trim(),
                                    diagram: preset ? diagKey : '',
                                    diagramCaption: diagCaption,
                                    svg: cleanSvg,
                                    speech: String(s.speech || s.boardText || s.heading || '').trim()
                                };
                            })
                            .filter(s => s.boardText || s.svg || s.heading);

                        if (validSteps.length > 0) {
                            parsedLesson = { lessonTitle, steps: validSteps };
                            break;
                        }
                    }
                } catch (e) {}
            }

            if (!parsedLesson) {
                const blocks = raw.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
                const steps = [];
                blocks.slice(0, 7).forEach((blk, idx) => {
                    const lines = blk.split('\n').map(l => l.trim()).filter(Boolean);
                    let heading = `الخطوة ${idx + 1}`;
                    let body = blk;
                    if (lines.length > 1 && (lines[0].startsWith('#') || lines[0].startsWith('**') || lines[0].length < 48)) {
                        heading = lines[0].replace(/^[#*\-\d.\s]+/, '').replace(/\*\*/g, '').trim() || heading;
                        body = lines.slice(1).join('\n');
                    }
                    const hasFormula = /\$|=|÷|×/.test(body);
                    steps.push({
                        type: idx === 0 ? 'title' : (hasFormula ? 'formula' : (idx === blocks.length - 1 ? 'summary' : 'rule')),
                        heading,
                        boardText: body,
                        diagram: '',
                        diagramCaption: '',
                        svg: '',
                        speech: `${heading}. ${body}`
                    });
                });

                if (steps.length === 0) {
                    steps.push({
                        type: 'title',
                        heading: fallbackTopic || 'شرح الدرس',
                        boardText: raw || 'لم يتم استلام شرح كافٍ، حاول صياغة السؤال مرة أخرى.',
                        diagram: '',
                        diagramCaption: '',
                        svg: '',
                        speech: raw || ''
                    });
                }

                parsedLesson = {
                    lessonTitle: String(fallbackTopic || 'درس على السبورة').slice(0, 55),
                    steps
                };
            }

            // Smart Precision Upgrade: if topic matches a built-in textbook diagram (e.g. Sudan map!), ensure it uses the high-precision vector template instead of any rough AI SVG or missing diagram
            const fullTopic = (fallbackTopic || '') + ' ' + (parsedLesson.lessonTitle || '');
            const detectedId = detectWbDiagramId(fullTopic, parsedLesson.steps.map(s => s.heading).join(' '));
            if (detectedId && WB_PRECISION_DIAGRAMS[detectedId]) {
                const preset = WB_PRECISION_DIAGRAMS[detectedId];
                const hasPresetAlready = parsedLesson.steps.some(s => s.diagram === detectedId);
                if (!hasPresetAlready) {
                    let targetIdx = parsedLesson.steps.findIndex(s => s.svg || s.type === 'svg');
                    if (targetIdx === -1) {
                        targetIdx = parsedLesson.steps.length > 1 ? 1 : 0;
                    }
                    parsedLesson.steps[targetIdx].diagram = detectedId;
                    parsedLesson.steps[targetIdx].diagramCaption = parsedLesson.steps[targetIdx].diagramCaption || preset.title;
                    parsedLesson.steps[targetIdx].svg = sanitizeSvgMarkup(preset.svg);
                }
            }

            return parsedLesson;
        }

        function updateWbControlsUI() {
            const ctrlBar = document.getElementById('wbControlsBar');
            const prevBtn = document.getElementById('wbPrevBtn');
            const nextBtn = document.getElementById('wbNextBtn');
            const playBtn = document.getElementById('wbPlayPauseBtn');
            const dotsWrap = document.getElementById('wbStepDots');
            const saveBtn = document.getElementById('wbSaveImgBtn');
            const regenBtn = document.getElementById('wbRegenBtn');

            if (!wbLesson || !wbLesson.steps.length) {
                if (ctrlBar) ctrlBar.classList.remove('visible');
                if (saveBtn) saveBtn.style.display = 'none';
                if (regenBtn) regenBtn.style.display = 'none';
                return;
            }

            if (ctrlBar) ctrlBar.classList.add('visible');
            if (saveBtn) saveBtn.style.display = 'inline-flex';
            if (regenBtn) regenBtn.style.display = (!wbLesson.sourceImageUrl && wbLesson.rawTopic) ? 'inline-flex' : 'none';
            if (prevBtn) prevBtn.disabled = wbCurrentStep <= 0;
            if (nextBtn) nextBtn.disabled = wbCurrentStep >= wbLesson.steps.length - 1;
            if (playBtn) playBtn.innerText = wbIsPlaying ? '⏸️ إيقاف' : '▶️ متابعة';

            if (dotsWrap) {
                dotsWrap.innerHTML = wbLesson.steps.map((_, idx) => {
                    const cls = idx === wbCurrentStep ? 'active' : (idx < wbCurrentStep ? 'done' : '');
                    return `<button type="button" class="wb-step-dot ${cls}" onclick="wbJumpToStep(${idx})" title="الخطوة ${idx + 1}">${idx + 1}</button>`;
                }).join('');
            }
        }

        // Tokenize boardText into atomic writable units: plain text chars, bold runs, inline code, display/inline math, and line breaks
        function tokenizeWbBoardText(rawText) {
            const tokens = [];
            const src = String(rawText || '').replace(/\r\n/g, '\n');
            const pattern = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\*\*([\s\S]+?)\*\*|`([^`]+)`/g;
            let lastIdx = 0;
            let match;

            const pushPlain = (str, style = 'text') => {
                for (const ch of Array.from(str)) {
                    if (ch === '\n') tokens.push({ kind: 'br' });
                    else tokens.push({ kind: 'char', ch, style });
                }
            };

            while ((match = pattern.exec(src)) !== null) {
                if (match.index > lastIdx) {
                    pushPlain(src.slice(lastIdx, match.index), 'text');
                }
                if (match[1] !== undefined) {
                    tokens.push({ kind: 'math', tex: match[1], display: true });
                } else if (match[2] !== undefined) {
                    tokens.push({ kind: 'math', tex: match[2], display: false });
                } else if (match[3] !== undefined) {
                    pushPlain(match[3], 'bold');
                } else if (match[4] !== undefined) {
                    tokens.push({ kind: 'code', text: match[4] });
                }
                lastIdx = pattern.lastIndex;
            }
            if (lastIdx < src.length) {
                pushPlain(src.slice(lastIdx), 'text');
            }
            return tokens;
        }

        // Animate SVG stroke-by-stroke with smooth pacing for detailed vector maps & diagrams
        function animateWbSvgSequentially(svgBox, myWbSession, onDone) {
            const svg = svgBox.querySelector('svg');
            if (!svg) {
                if (typeof onDone === 'function') onDone();
                return;
            }
            const allShapes = Array.from(svg.querySelectorAll('path, line, circle, rect, polyline, polygon, ellipse'));
            const strokeShapes = [];
            const popShapes = [];

            allShapes.forEach((el) => {
                if (el.getAttribute('data-wb-pop') === '1' || el.classList.contains('wb-fill-soft')) {
                    popShapes.push(el);
                } else {
                    strokeShapes.push(el);
                }
            });

            const labels = Array.from(svg.querySelectorAll('text, tspan'));
            labels.forEach(lbl => { lbl.style.opacity = '0'; });
            popShapes.forEach(el => { el.style.opacity = '0'; });

            // Keep total drawing crisp (2.2s - 3.8s) even for rich multi-path diagrams
            const maxStrokeBudget = Math.max(1.4, 2.8 / wbWriteSpeed);
            const stepDelay = strokeShapes.length > 1
                ? Math.min(0.24 / wbWriteSpeed, maxStrokeBudget / strokeShapes.length)
                : 0.2;
            const drawDur = Math.max(0.32, 0.62 / wbWriteSpeed);

            let delayAcc = 0;
            strokeShapes.forEach((el) => {
                const origDash = el.getAttribute('stroke-dasharray');
                if (origDash) {
                    el.style.opacity = '0';
                    el.style.animation = `wbSvgLabelFade ${drawDur.toFixed(2)}s ease ${delayAcc.toFixed(2)}s forwards`;
                } else {
                    let len = 360;
                    try {
                        if (typeof el.getTotalLength === 'function') {
                            len = Math.max(20, Math.ceil(el.getTotalLength()));
                        }
                    } catch (e) {}
                    el.style.strokeDasharray = String(len);
                    el.style.strokeDashoffset = String(len);
                    el.style.animation = `wbDrawStroke ${drawDur.toFixed(2)}s ease ${delayAcc.toFixed(2)}s forwards`;
                }
                delayAcc += stepDelay;
            });

            const popStart = Math.max(0.25, delayAcc + 0.12);
            const popStep = popShapes.length > 1 ? Math.min(0.06, 0.55 / popShapes.length) : 0.05;
            popShapes.forEach((el, idx) => {
                const d = popStart + idx * popStep;
                el.style.animation = `wbSvgLabelFade 0.28s ease ${d.toFixed(2)}s forwards`;
            });

            const labelStart = popStart + Math.min(0.45, popShapes.length * popStep) + 0.08;
            labels.forEach((lbl) => {
                lbl.style.animation = `wbSvgLabelFade 0.35s ease ${labelStart.toFixed(2)}s forwards`;
            });

            const totalDrawMs = Math.round((labelStart + 0.45) * 1000);
            wbTypeTimer = setTimeout(() => {
                if (myWbSession === wbSessionId && typeof onDone === 'function') onDone();
            }, totalDrawMs);
        }

        // Render a completed (past) step instantaneously
        function buildCompletedStepElement(step, idx) {
            const block = document.createElement('div');
            block.className = `wb-step-block type-${step.type || 'rule'}`;
            block.id = `wb-step-el-${idx}`;

            const head = document.createElement('div');
            head.className = 'wb-step-head';
            head.innerHTML = `<span>${escapeHtml(step.heading)}</span><span class="wb-step-num">${idx + 1} / ${wbLesson.steps.length}</span>`;
            block.appendChild(head);

            if (step.boardText) {
                const body = document.createElement('div');
                body.className = 'wb-step-body';
                body.innerHTML = formatAiInline(step.boardText);
                block.appendChild(body);
            }

            if (step.svg) {
                block.appendChild(buildWbSvgBoxElement(step));
            }

            return block;
        }

        // Write the active step LIVE on the whiteboard (Heading -> Body char-by-char & KaTeX -> SVG stroke-by-stroke)
        function writeActiveStepLive(surface, step, idx, myWbSession, onWriteComplete) {
            const block = document.createElement('div');
            block.className = `wb-step-block type-${step.type || 'rule'} is-current`;
            block.id = `wb-step-el-${idx}`;

            const head = document.createElement('div');
            head.className = 'wb-step-head';
            const headLeft = document.createElement('span');
            const headTextSpan = document.createElement('span');
            const writingPill = document.createElement('span');
            writingPill.className = 'wb-step-writing-pill';
            writingPill.innerText = '✍️ يكتب...';
            headLeft.appendChild(headTextSpan);
            headLeft.appendChild(writingPill);

            const stepNum = document.createElement('span');
            stepNum.className = 'wb-step-num';
            stepNum.innerText = `${idx + 1} / ${wbLesson.steps.length}`;
            head.appendChild(headLeft);
            head.appendChild(stepNum);
            block.appendChild(head);

            const body = document.createElement('div');
            body.className = 'wb-step-body';
            if (step.boardText) block.appendChild(body);

            surface.appendChild(block);
            surface.scrollTop = surface.scrollHeight;

            const penCursor = document.createElement('span');
            penCursor.className = 'wb-writing-cursor';
            penCursor.innerText = '✍️';

            const headingChars = Array.from(step.heading || '');
            const bodyTokens = tokenizeWbBoardText(step.boardText || '');

            // Calculate natural writing pace matched to teacher's speech length & speed setting
            const speechLen = (step.speech || step.boardText || '').length;
            const totalUnits = Math.max(1, headingChars.length + bodyTokens.reduce((acc, t) => acc + (t.kind === 'math' ? 14 : 1), 0));
            const desiredMs = Math.min(13500, Math.max(2600, speechLen * 66)) / wbWriteSpeed;
            const baseCharDelay = Math.min(72, Math.max(22, Math.round(desiredMs / totalUnits)));

            const finishAll = () => {
                if (myWbSession !== wbSessionId) return;
                penCursor.remove();
                writingPill.remove();
                if (typeof block.normalize === 'function') block.normalize();
                surface.scrollTop = surface.scrollHeight;
                if (typeof onWriteComplete === 'function') onWriteComplete();
            };

            const startSvgIfPresent = () => {
                if (myWbSession !== wbSessionId) return;
                if (!step.svg) {
                    finishAll();
                    return;
                }
                penCursor.remove();
                writingPill.innerText = '🎨 يرسم...';
                const svgBox = buildWbSvgBoxElement(step);
                block.appendChild(svgBox);
                surface.scrollTop = surface.scrollHeight;
                animateWbSvgSequentially(svgBox, myWbSession, finishAll);
            };

            // Phase 2: Write body tokens using single persistent TextNodes (prevents Arabic letter splitting on iOS Safari)
            let bIdx = 0;
            let activeBoldEl = null;
            let activeBoldTextNode = null;
            let activePlainTextNode = null;

            const writeNextBodyToken = () => {
                if (myWbSession !== wbSessionId) return;
                if (bIdx >= bodyTokens.length) {
                    startSvgIfPresent();
                    return;
                }

                const tok = bodyTokens[bIdx++];
                let nextDelay = baseCharDelay;

                if (tok.kind === 'br') {
                    activeBoldEl = null;
                    activeBoldTextNode = null;
                    activePlainTextNode = null;
                    body.insertBefore(document.createElement('br'), penCursor);
                    nextDelay = Math.round(baseCharDelay * 4.5);
                } else if (tok.kind === 'char') {
                    if (tok.style === 'bold') {
                        activePlainTextNode = null;
                        if (!activeBoldEl) {
                            activeBoldEl = document.createElement('strong');
                            activeBoldTextNode = document.createTextNode('');
                            activeBoldEl.appendChild(activeBoldTextNode);
                            body.insertBefore(activeBoldEl, penCursor);
                        }
                        activeBoldTextNode.appendData(tok.ch);
                    } else {
                        activeBoldEl = null;
                        activeBoldTextNode = null;
                        if (!activePlainTextNode) {
                            activePlainTextNode = document.createTextNode('');
                            body.insertBefore(activePlainTextNode, penCursor);
                        }
                        activePlainTextNode.appendData(tok.ch);
                    }
                    if ('،؛:.؟!'.includes(tok.ch)) nextDelay = Math.round(baseCharDelay * 3.5);
                    else if (tok.ch === ' ') nextDelay = Math.round(baseCharDelay * 0.7);
                } else if (tok.kind === 'code') {
                    activeBoldEl = null;
                    activeBoldTextNode = null;
                    activePlainTextNode = null;
                    const codeEl = document.createElement('code');
                    codeEl.textContent = tok.text;
                    body.insertBefore(codeEl, penCursor);
                    nextDelay = Math.round(baseCharDelay * 4);
                } else if (tok.kind === 'math') {
                    activeBoldEl = null;
                    activeBoldTextNode = null;
                    activePlainTextNode = null;
                    const mathWrap = document.createElement('span');
                    mathWrap.className = `wb-math-reveal${tok.display ? ' is-display' : ''}`;
                    mathWrap.innerHTML = renderKatexSafe(tok.tex, tok.display);
                    body.insertBefore(mathWrap, penCursor);
                    nextDelay = Math.max(420, Math.round(750 / wbWriteSpeed));
                }

                if (bIdx % 6 === 0 || tok.kind === 'br' || tok.kind === 'math') {
                    surface.scrollTop = surface.scrollHeight;
                }

                wbTypeTimer = setTimeout(writeNextBodyToken, nextDelay);
            };

            // Phase 1: Write heading using a single TextNode (keeps Arabic letters connected on iOS Safari)
            let hIdx = 0;
            const headTextNode = document.createTextNode('');
            headTextSpan.appendChild(headTextNode);
            headTextSpan.appendChild(penCursor);

            const writeNextHeadingChar = () => {
                if (myWbSession !== wbSessionId) return;
                if (hIdx >= headingChars.length) {
                    if (step.boardText) {
                        body.appendChild(penCursor);
                        wbTypeTimer = setTimeout(writeNextBodyToken, Math.max(180, Math.round(320 / wbWriteSpeed)));
                    } else {
                        startSvgIfPresent();
                    }
                    return;
                }
                const ch = headingChars[hIdx++];
                headTextNode.appendData(ch);
                wbTypeTimer = setTimeout(writeNextHeadingChar, Math.max(20, Math.round(baseCharDelay * 0.9)));
            };

            writeNextHeadingChar();
        }

        function playWhiteboardFromStep(stepIdx) {
            if (!wbLesson || !wbLesson.steps.length) return;
            clearWbTimers();
            stopAiSpeaking();

            wbSessionId++;
            const myWbSession = wbSessionId;
            wbCurrentStep = Math.max(0, Math.min(stepIdx, wbLesson.steps.length - 1));
            wbIsPlaying = true;

            const surface = document.getElementById('wbSurfaceScroll');
            const subBar = document.getElementById('wbSubtitleBar');
            const subText = document.getElementById('wbSubtitleText');
            const badge = document.getElementById('wbLessonBadge');

            if (badge) badge.innerText = `${wbLesson.fromCache ? '⚡ ' : '🧑‍🏫 '}${wbLesson.lessonTitle}`;
            if (surface) {
                surface.innerHTML = '';
                if (wbLesson.sourceImageUrl) {
                    const srcCard = document.createElement('div');
                    srcCard.className = 'wb-source-img-card';
                    srcCard.onclick = () => openAiImageLightbox(wbLesson.sourceImageUrl);
                    srcCard.innerHTML = `<img src="${wbLesson.sourceImageUrl}" alt="صورة المسألة"><div><div class="wb-source-img-label">📷 المسألة المصوّرة (اضغط للتكبير)</div><div class="wb-source-img-hint">قارن خطوات الحل بالسبورة مع صورتك الأصلية</div></div>`;
                    surface.appendChild(srcCard);
                }
                // Previous steps remain written on the board
                for (let i = 0; i < wbCurrentStep; i++) {
                    surface.appendChild(buildCompletedStepElement(wbLesson.steps[i], i));
                }
            }

            const step = wbLesson.steps[wbCurrentStep];
            if (step && subBar && subText) {
                subBar.classList.add('visible');
                subText.innerText = step.speech || step.boardText || step.heading;
            }
            updateWbControlsUI();

            // Synchronization barrier: advance only when BOTH live writing AND teacher's voice finish
            let writeDone = false;
            let audioDone = false;

            const tryAdvance = () => {
                if (myWbSession !== wbSessionId || !wbIsPlaying) return;
                if (!writeDone || !audioDone) return;

                if (wbCurrentStep < wbLesson.steps.length - 1) {
                    wbStepTimer = setTimeout(() => {
                        if (myWbSession === wbSessionId && wbIsPlaying) {
                            playWhiteboardFromStep(wbCurrentStep + 1);
                        }
                    }, 850);
                } else {
                    wbIsPlaying = false;
                    updateWbControlsUI();
                    showToast('✅ انتهى شرح الدرس على السبورة! يمكنك الرجوع لأي خطوة أو حفظ السبورة كصورة.', 'success');
                }
            };

            // 1. Start live chalk/marker writing immediately
            if (surface) {
                writeActiveStepLive(surface, step, wbCurrentStep, myWbSession, () => {
                    writeDone = true;
                    tryAdvance();
                });
            } else {
                writeDone = true;
            }

            // 2. Start teacher's voice explanation simultaneously
            const speechText = (step.speech || step.boardText || '').trim();
            if (aiSoundEnabled && speechText) {
                speakAiText(speechText, false, (spokeOk) => {
                    if (myWbSession !== wbSessionId || !wbIsPlaying) return;
                    if (spokeOk) {
                        audioDone = true;
                        tryAdvance();
                    } else {
                        // Audio blocked/unavailable -> wait briefly after writing finishes
                        wbStepTimer = setTimeout(() => {
                            audioDone = true;
                            tryAdvance();
                        }, 1200);
                    }
                });
            } else {
                // Muted mode -> pause slightly after writing completes so student can read comfortably
                audioDone = true;
            }
        }

        function wbPauseInternal() {
            wbSessionId++;
            clearWbTimers();
            stopAiSpeaking();
            wbIsPlaying = false;
            // Finish rendering current step cleanly if paused mid-write
            if (wbLesson && wbCurrentStep >= 0 && wbCurrentStep < wbLesson.steps.length) {
                const surface = document.getElementById('wbSurfaceScroll');
                if (surface) {
                    surface.innerHTML = '';
                    for (let i = 0; i <= wbCurrentStep; i++) {
                        const el = buildCompletedStepElement(wbLesson.steps[i], i);
                        if (i === wbCurrentStep) el.classList.add('is-current');
                        surface.appendChild(el);
                    }
                    surface.scrollTop = surface.scrollHeight;
                }
            }
            updateWbControlsUI();
        }

        window.wbTogglePlayPause = function() {
            if (!wbLesson) return;
            unlockAiAudioAndSpeech();
            if (wbIsPlaying) {
                wbPauseInternal();
            } else {
                const nextIdx = (wbCurrentStep >= wbLesson.steps.length - 1) ? 0 : wbCurrentStep;
                playWhiteboardFromStep(nextIdx);
            }
        };

        window.wbNextStep = function() {
            if (!wbLesson || wbCurrentStep >= wbLesson.steps.length - 1) return;
            unlockAiAudioAndSpeech();
            playWhiteboardFromStep(wbCurrentStep + 1);
        };

        window.wbPrevStep = function() {
            if (!wbLesson || wbCurrentStep <= 0) return;
            unlockAiAudioAndSpeech();
            playWhiteboardFromStep(wbCurrentStep - 1);
        };

        window.wbJumpToStep = function(idx) {
            if (!wbLesson) return;
            unlockAiAudioAndSpeech();
            playWhiteboardFromStep(idx);
        };

        window.wbReplayLesson = function() {
            if (!wbLesson) return;
            unlockAiAudioAndSpeech();
            playWhiteboardFromStep(0);
        };

        window.sendTextToWhiteboardDirect = function(rawText) {
            unlockAiAudioAndSpeech();
            switchAiMode('board');
            const parsed = parseWhiteboardLesson(rawText, 'شرح من المحادثة على السبورة');
            wbLesson = parsed;
            playWhiteboardFromStep(0);
        };

        // ===== V17: Firebase Cloud Whiteboard Lesson Cache (wb_cache) =====
        const WB_CACHE_VERSION = 1;
        const wbLocalLessonCache = new Map();

        function normalizeWbCacheTopic(rawTopic) {
            let s = String(rawTopic || '')
                .toLowerCase()
                .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
                .replace(/[أإآ]/g, 'ا')
                .replace(/ة/g, 'ه')
                .replace(/ى/g, 'ي')
                .replace(/[^\u0621-\u064Aa-z0-9\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

            const prefixRe = /^(?:من فضلك|لو سمحت|يا استاذ|استاذ|اريد|عايز|داير|ممكن|اشرح لي|اشرح|وضح لي|وضح|فهمني|علمني|ارسم لي|ارسم واشرح|اشرح وارسم|ارسم|اكتب لي|اكتب|لخص لي|لخص|ما هو|ما هي|ما معني|عرف لي|عرف|تحدث عن|درس عن|درس|موضوع|شرح)\s+/;
            let guard = 0;
            while (prefixRe.test(s) && guard < 4) {
                s = s.replace(prefixRe, '').trim();
                guard++;
            }
            return s;
        }

        function hashWbCacheString(str) {
            let h1 = 0x811c9dc5;
            let h2 = 0x9e3779b9;
            for (let i = 0; i < str.length; i++) {
                const c = str.charCodeAt(i);
                h1 ^= c;
                h1 = Math.imul(h1, 0x01000193) >>> 0;
                h2 ^= (c + i);
                h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
            }
            return h1.toString(36) + '_' + h2.toString(36);
        }

        function buildWbCacheKey(topic, gradeLabel) {
            const normTopic = normalizeWbCacheTopic(topic);
            if (!normTopic || normTopic.length < 2) return null;
            const gCode = (reverseGradeNames[gradeLabel] || gradeLabel || 'gen')
                .toString()
                .toLowerCase()
                .replace(/[^a-z0-9_]/g, '')
                .slice(0, 12) || 'gen';
            return {
                key: 'wb_' + gCode + '_' + hashWbCacheString(gCode + '|' + normTopic),
                normTopic: normTopic,
                gradeCode: gCode
            };
        }

        function hydrateCachedWbLesson(cachedData, rawTopic) {
            if (!cachedData || !Array.isArray(cachedData.steps) || cachedData.steps.length === 0) return null;
            const steps = cachedData.steps.map((s, idx) => {
                const diagKey = String(s.diagram || '').trim().toLowerCase();
                const preset = WB_PRECISION_DIAGRAMS[diagKey] || null;
                let cleanSvg = '';
                let diagCaption = String(s.diagramCaption || '').trim();
                if (preset) {
                    cleanSvg = sanitizeSvgMarkup(preset.svg);
                    if (!diagCaption) diagCaption = preset.title;
                } else if (s.svg) {
                    cleanSvg = sanitizeSvgMarkup(s.svg);
                }
                return {
                    type: ['title', 'rule', 'formula', 'example', 'svg', 'summary'].includes(s.type) ? s.type : (idx === 0 ? 'title' : 'rule'),
                    heading: String(s.heading || ('الخطوة ' + (idx + 1))).trim(),
                    boardText: String(s.boardText || '').trim(),
                    diagram: preset ? diagKey : '',
                    diagramCaption: diagCaption,
                    svg: cleanSvg,
                    speech: String(s.speech || s.boardText || s.heading || '').trim()
                };
            }).filter(s => s.boardText || s.svg || s.heading);

            if (!steps.length) return null;
            return {
                lessonTitle: String(cachedData.lessonTitle || rawTopic || 'درس على السبورة').trim(),
                steps: steps,
                rawTopic: rawTopic || '',
                fromCache: true
            };
        }

        async function fetchWbLessonFromCache(cacheMeta, rawTopic) {
            if (!cacheMeta || !cacheMeta.key) return null;
            if (wbLocalLessonCache.has(cacheMeta.key)) {
                return hydrateCachedWbLesson(wbLocalLessonCache.get(cacheMeta.key), rawTopic);
            }
            try {
                const snap = await Promise.race([
                    getDoc(doc(db, "wb_cache", cacheMeta.key)),
                    new Promise((resolve) => setTimeout(() => resolve(null), 2600))
                ]);
                if (snap && snap.exists && snap.exists()) {
                    const data = snap.data();
                    if (data && data.cacheVersion === WB_CACHE_VERSION && Array.isArray(data.steps) && data.steps.length > 0) {
                        wbLocalLessonCache.set(cacheMeta.key, data);
                        updateDoc(doc(db, "wb_cache", cacheMeta.key), {
                            hits: increment(1),
                            lastUsedAt: Date.now()
                        }).catch(() => {});
                        return hydrateCachedWbLesson(data, rawTopic);
                    }
                }
            } catch (e) {
                console.warn('wb_cache read skipped:', e);
            }
            return null;
        }

        function saveWbLessonToCache(cacheMeta, rawTopic, gradeLabel, lessonObj) {
            if (!cacheMeta || !cacheMeta.key || !lessonObj || !Array.isArray(lessonObj.steps) || lessonObj.steps.length < 2) return;
            const compactSteps = lessonObj.steps.map(s => ({
                type: s.type || 'rule',
                heading: String(s.heading || '').slice(0, 180),
                boardText: String(s.boardText || '').slice(0, 2200),
                diagram: s.diagram || '',
                diagramCaption: String(s.diagramCaption || '').slice(0, 180),
                svg: s.diagram ? '' : String(s.svg || '').slice(0, 12000),
                speech: String(s.speech || '').slice(0, 2200)
            }));
            const record = {
                cacheVersion: WB_CACHE_VERSION,
                key: cacheMeta.key,
                normTopic: cacheMeta.normTopic,
                rawTopic: String(rawTopic || '').slice(0, 240),
                gradeCode: cacheMeta.gradeCode,
                gradeLabel: String(gradeLabel || '').slice(0, 80),
                lessonTitle: String(lessonObj.lessonTitle || rawTopic || '').slice(0, 140),
                steps: compactSteps,
                hits: 1,
                updatedAt: Date.now()
            };
            wbLocalLessonCache.set(cacheMeta.key, record);
            setDoc(doc(db, "wb_cache", cacheMeta.key), record, { merge: true }).catch((e) => {
                console.warn('wb_cache write skipped:', e);
            });
        }

        window.wbRegenerateFreshLesson = function() {
            if (!wbLesson || !wbLesson.rawTopic || wbLesson.sourceImageUrl || aiIsLoading) return;
            unlockAiAudioAndSpeech();
            sendWhiteboardLesson(wbLesson.rawTopic, null, { forceFresh: true });
        };

        async function sendWhiteboardLesson(topic, attachedImg = null, options = {}) {
            if (aiIsLoading) return;
            const forceFresh = Boolean(options && options.forceFresh);
            const inp = document.getElementById('aiUserInput');
            const sendBtn = document.getElementById('aiSendBtn');
            const surface = document.getElementById('wbSurfaceScroll');

            wbPauseInternal();
            stopAiMic();
            if (inp) { inp.value = ''; inp.style.height = 'auto'; }
            if (attachedImg) clearAiAttachedImage();

            aiIsLoading = true;
            if (sendBtn) { sendBtn.disabled = true; sendBtn.innerHTML = '⏳'; }
            if (surface) {
                const imgLoadingHtml = attachedImg
                    ? `<img src="${attachedImg.dataUrl}" alt="صورة المسألة" style="width:110px; height:110px; object-fit:cover; border-radius:14px; margin:0 auto 12px; display:block; border:2px solid rgba(255,255,255,0.35);">`
                    : `<div style="font-size:42px; margin-bottom:10px;">✍️</div>`;
                const loadingHeadline = attachedImg
                    ? 'الأستاذ يقرأ المسألة من الصورة ويجهز الحل على السبورة...'
                    : (forceFresh ? 'الأستاذ يجهز شرحاً جديداً بأسلوب مختلف...' : 'الأستاذ يستعد للكتابة والشرح على السبورة...');
                const loadingSub = topic ? `"${escapeHtml(topic)}"` : 'جاري تحليل المعطيات وكتابة خطوات الحل...';
                surface.innerHTML = `
                    <div class="wb-loading-box">
                        ${imgLoadingHtml}
                        <div style="font-size:16px; font-weight:900; margin-bottom:6px;">${loadingHeadline}</div>
                        <div style="font-size:13px; opacity:0.8; font-weight:700;">${loadingSub}</div>
                        <div class="ai-typing-dots" style="margin-top:14px;"><span></span><span></span><span></span></div>
                    </div>`;
            }

            try {
                const gradeLabel = currentLoggedInUser?.grade || '';
                const cacheMeta = (!attachedImg && topic) ? buildWbCacheKey(topic, gradeLabel) : null;

                // 1. Check Firebase Cloud Cache first for text lessons (0 AI quota used!)
                if (cacheMeta && !forceFresh) {
                    const cachedLesson = await fetchWbLessonFromCache(cacheMeta, topic);
                    if (cachedLesson) {
                        wbLesson = cachedLesson;
                        showToast('⚡ تم فتح الدرس فوراً من الذاكرة السحابية (دون استهلاك الحصة)', 'success');
                        playWhiteboardFromStep(0);
                        return;
                    }
                }

                // 2. Call Gemini AI when not cached (or when user requested a fresh explanation / photo)
                const payload = {
                    message: buildWhiteboardPrompt(topic, Boolean(attachedImg)),
                    history: [],
                    studentName: attachedImg ? (currentLoggedInUser?.name || '') : '',
                    studentGrade: gradeLabel
                };
                if (attachedImg) {
                    payload.image = { data: attachedImg.base64, mimeType: attachedImg.mimeType };
                }

                const res = await fetch('/.netlify/functions/gemini', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    if (surface) {
                        const detailMsg = data.error ? `تعذر تجهيز درس السبورة (${res.status}): ${data.error}` : `تعذر تجهيز درس السبورة حالياً (${res.status})، حاول مرة أخرى.`;
                        surface.innerHTML = `<div class="wb-loading-box" style="color:#fca5a5;">⚠️ ${escapeHtml(detailMsg)}</div>`;
                    }
                    return;
                }

                const reply = data.reply || '';
                wbLesson = parseWhiteboardLesson(reply, topic || 'حل المسألة من الصورة');
                wbLesson.rawTopic = topic || '';
                wbLesson.fromCache = false;
                if (attachedImg) {
                    wbLesson.sourceImageUrl = attachedImg.dataUrl;
                } else if (cacheMeta) {
                    // Save clean lesson asynchronously to Firebase wb_cache for future students
                    saveWbLessonToCache(cacheMeta, topic, gradeLabel, wbLesson);
                }
                playWhiteboardFromStep(0);
            } catch (err) {
                if (surface) {
                    surface.innerHTML = `<div class="wb-loading-box" style="color:#fca5a5;">⚠️ حدث خطأ في الاتصال بالإنترنت أو الخادم. تأكد من اتصالك وحاول مجدداً.</div>`;
                }
            } finally {
                aiIsLoading = false;
                if (sendBtn) { sendBtn.disabled = false; sendBtn.innerHTML = AI_SEND_SVG; }
            }
        }

                // Offline Pure-Canvas Whiteboard Exporter (Saves high-res PNG summary to student device)
        window.exportWhiteboardImage = function() {
            if (!wbLesson || !wbLesson.steps.length) return showToast('لا يوجد درس على السبورة لحفظه بعد.', 'warning');
            try {
                const width = 1080;
                const pad = 54;
                const maxW = width - pad * 2;
                const tempCanvas = document.createElement('canvas');
                const tctx = tempCanvas.getContext('2d');

                const wrapLines = (ctx, text, font, limitW) => {
                    ctx.font = font;
                    const paragraphs = String(text || '').replace(/\$\$?/g, '').replace(/\*\*/g, '').split('\n');
                    const lines = [];
                    for (const p of paragraphs) {
                        const words = p.trim().split(/\s+/).filter(Boolean);
                        if (!words.length) continue;
                        let line = '';
                        for (const w of words) {
                            const test = line ? (line + ' ' + w) : w;
                            if (ctx.measureText(test).width > limitW && line) {
                                lines.push(line);
                                line = w;
                            } else {
                                line = test;
                            }
                        }
                        if (line) lines.push(line);
                    }
                    return lines;
                };

                // Measure total height
                const headFont = '900 28px Tajawal, sans-serif';
                const bodyFont = '700 24px Tajawal, sans-serif';
                const prepared = wbLesson.steps.map((s, i) => ({
                    heading: `${i + 1}. ${s.heading}`,
                    lines: wrapLines(tctx, s.boardText || '', bodyFont, maxW - 36)
                }));

                let totalH = 185;
                prepared.forEach(p => {
                    totalH += 56 + p.lines.length * 38 + 30;
                });
                totalH = Math.max(720, totalH + 60);

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = totalH;
                const ctx = canvas.getContext('2d');

                const isGreen = wbTheme === 'green';
                // Background & wooden/silver frame
                ctx.fillStyle = isGreen ? '#6b4423' : '#cbd5e1';
                ctx.fillRect(0, 0, width, totalH);
                ctx.fillStyle = isGreen ? '#0f3326' : '#ffffff';
                ctx.fillRect(16, 16, width - 32, totalH - 32);

                ctx.direction = 'rtl';
                ctx.textAlign = 'right';

                // Lesson Header
                ctx.fillStyle = isGreen ? '#fde047' : '#1d4ed8';
                ctx.font = '900 36px Tajawal, sans-serif';
                ctx.fillText(`🧑‍🏫 ${wbLesson.lessonTitle}`, width - pad, 86);

                ctx.fillStyle = isGreen ? 'rgba(255,255,255,0.65)' : '#64748b';
                ctx.font = '700 20px Tajawal, sans-serif';
                ctx.fillText('منصة نبراس المعرفة • ملخص سبورة الأستاذ الذكي', width - pad, 122);

                ctx.strokeStyle = isGreen ? 'rgba(255,255,255,0.22)' : '#e2e8f0';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(pad, 144);
                ctx.lineTo(width - pad, 144);
                ctx.stroke();

                let y = 186;
                prepared.forEach((p) => {
                    const boxH = 48 + p.lines.length * 38 + 18;
                    ctx.fillStyle = isGreen ? 'rgba(255,255,255,0.06)' : '#f8fafc';
                    ctx.fillRect(pad, y - 28, maxW, boxH);
                    ctx.fillStyle = isGreen ? '#fde047' : '#2563eb';
                    ctx.fillRect(width - pad - 6, y - 28, 6, boxH);

                    ctx.fillStyle = isGreen ? '#fde68a' : '#1d4ed8';
                    ctx.font = headFont;
                    ctx.fillText(p.heading, width - pad - 22, y + 6);

                    ctx.fillStyle = isGreen ? '#f8fafc' : '#0f172a';
                    ctx.font = bodyFont;
                    let ly = y + 48;
                    p.lines.forEach(line => {
                        ctx.fillText(line, width - pad - 22, ly);
                        ly += 38;
                    });
                    y += boxH + 22;
                });

                const link = document.createElement('a');
                link.download = `سبورة-نبراس-${Date.now()}.png`;
                link.href = canvas.toDataURL('image/png');
                link.click();
                showToast('📸 تم حفظ صورة السبورة في جهازك بنجاح!', 'success');
            } catch (e) {
                showToast('تعذر حفظ الصورة على هذا المتصفح.', 'warning');
            }
        };

        window.openAiTeacherModal = function(initialMode = null) {
            unlockAiAudioAndSpeech();
            const sub = document.getElementById('aiTeacherSubtitle');
            if (sub && currentLoggedInUser) {
                sub.innerText = `منهج: ${currentLoggedInUser.grade || 'جميع المراحل'} • متصل الآن`;
            }
            updateAiSoundBtnUI();
            setupAiSpeechRecognition();
            if (initialMode) {
                switchAiMode(initialMode);
            } else {
                switchAiMode(aiCurrentMode);
            }
            const modal = document.getElementById('aiTeacherModal');
            if (modal) {
                modal.style.display = 'flex';
                setTimeout(() => modal.classList.add('active'), 10);
                setTimeout(() => document.getElementById('aiUserInput')?.focus(), 250);
            }
        };

        window.closeAiTeacherModal = function() {
            setWhiteboardFullscreenState(false);
            stopAiMic();
            wbPauseInternal();
            stopAiSpeaking();
            const modal = document.getElementById('aiTeacherModal');
            if (modal) {
                modal.classList.remove('active');
                setTimeout(() => modal.style.display = 'none', 300);
            }
        };

        // ===== V25.3: Camera Problem Solver Engine (Auto-Compress -> Vision Chat & Whiteboard) =====
        let aiAttachedImage = null; // { base64, mimeType, dataUrl, sizeKb }

        window.toggleAiCamPopover = function(e) {
            if (e) e.stopPropagation();
            const pop = document.getElementById('aiCamPopover');
            if (!pop) return;
            pop.classList.toggle('open');
        };

        document.addEventListener('click', (e) => {
            const pop = document.getElementById('aiCamPopover');
            if (pop && pop.classList.contains('open') && !e.target.closest('#aiCamPopover') && !e.target.closest('#aiCamBtn')) {
                pop.classList.remove('open');
            }
        });

        window.triggerAiCameraCapture = function() {
            document.getElementById('aiCamPopover')?.classList.remove('open');
            const inp = document.getElementById('aiCameraInput');
            if (inp) { inp.value = ''; inp.click(); }
        };

        window.triggerAiGalleryPick = function() {
            document.getElementById('aiCamPopover')?.classList.remove('open');
            const inp = document.getElementById('aiGalleryInput');
            if (inp) { inp.value = ''; inp.click(); }
        };

        function compressImageFileForVision(file, maxDim = 1280, quality = 0.82) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () => reject(new Error('تعذر قراءة الصورة من الجهاز.'));
                reader.onload = () => {
                    const img = new Image();
                    img.onerror = () => reject(new Error('الملف المختار ليس صورة صالحة.'));
                    img.onload = () => {
                        let w = img.naturalWidth || img.width;
                        let h = img.naturalHeight || img.height;
                        if (w > maxDim || h > maxDim) {
                            const ratio = Math.min(maxDim / w, maxDim / h);
                            w = Math.max(1, Math.round(w * ratio));
                            h = Math.max(1, Math.round(h * ratio));
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, w, h);
                        ctx.drawImage(img, 0, 0, w, h);

                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        const base64 = dataUrl.split(',')[1] || '';
                        const sizeKb = Math.round((base64.length * 3) / 4 / 1024);
                        resolve({ base64, mimeType: 'image/jpeg', dataUrl, sizeKb });
                    };
                    img.src = reader.result;
                };
                reader.readAsDataURL(file);
            });
        }

        window.handleAiImagePicked = async function(inputEl) {
            const file = inputEl?.files?.[0];
            if (!file) return;
            if (!file.type || !file.type.startsWith('image/')) {
                showToast('يرجى اختيار ملف صورة صالح (JPG / PNG).', 'warning');
                return;
            }
            try {
                showToast('جاري تجهيز وضغط صورة المسألة...', 'success');
                const compressed = await compressImageFileForVision(file);
                aiAttachedImage = compressed;
                const bar = document.getElementById('aiImgPreviewBar');
                const thumb = document.getElementById('aiImgThumb');
                const sub = document.getElementById('aiImgMetaSub');
                const camBtn = document.getElementById('aiCamBtn');
                if (thumb) thumb.src = compressed.dataUrl;
                if (sub) sub.innerText = `تم تجهيز الصورة (${compressed.sizeKb} KB) • اضغط «حل على السبورة» أو إرسال`;
                if (bar) bar.classList.add('visible');
                if (camBtn) camBtn.classList.add('has-img');
                document.getElementById('aiUserInput')?.focus();
            } catch (err) {
                showToast(err.message || 'تعذر تجهيز الصورة.', 'error');
            }
        };

        window.clearAiAttachedImage = function() {
            aiAttachedImage = null;
            const bar = document.getElementById('aiImgPreviewBar');
            const thumb = document.getElementById('aiImgThumb');
            const camBtn = document.getElementById('aiCamBtn');
            const camInp = document.getElementById('aiCameraInput');
            const galInp = document.getElementById('aiGalleryInput');
            if (bar) bar.classList.remove('visible');
            if (thumb) thumb.src = '';
            if (camBtn) camBtn.classList.remove('has-img');
            if (camInp) camInp.value = '';
            if (galInp) galInp.value = '';
        };

        window.solveAttachedImageOnBoard = function() {
            if (!aiAttachedImage || aiIsLoading) return;
            unlockAiAudioAndSpeech();
            const imgToSolve = { ...aiAttachedImage };
            const note = (document.getElementById('aiUserInput')?.value || '').trim();
            switchAiMode('board');
            sendWhiteboardLesson(note, imgToSolve);
        };

        window.openAiImageLightbox = function(src) {
            if (!src) return;
            const box = document.getElementById('aiImgLightbox');
            const img = document.getElementById('aiImgLightboxSrc');
            if (img) img.src = src;
            if (box) box.classList.add('open');
        };

        window.closeAiImageLightbox = function() {
            const box = document.getElementById('aiImgLightbox');
            if (box) box.classList.remove('open');
        };

        // Allow pasting screenshots directly into AI input on desktop/tablet
        document.getElementById('aiUserInput')?.addEventListener('paste', async (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        e.preventDefault();
                        await handleAiImagePicked({ files: [file] });
                    }
                    break;
                }
            }
        });

        window.resetAiChat = function() {
            stopAiMic();
            wbPauseInternal();
            stopAiSpeaking();
            clearAiAttachedImage();
            if (aiCurrentMode === 'board') {
                wbLesson = null;
                wbCurrentStep = -1;
                renderWbEmptyState();
                showToast('تم مسح السبورة لبدء درس جديد ✨', 'success');
            } else {
                aiChatHistory = [];
                const area = document.getElementById('aiMessagesArea');
                if (area) area.innerHTML = '';
                initAiWelcomeIfEmpty();
                showToast('تم بدء محادثة جديدة مع المعلم الذكي ✨', 'success');
            }
        };

        window.handleAiKeyDown = function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendAiMessage();
            }
        };

        window.sendAiQuickPrompt = function(promptText) {
            unlockAiAudioAndSpeech();
            const inp = document.getElementById('aiUserInput');
            if (inp) {
                inp.value = promptText;
                autoResizeAiInput(inp);
            }
            sendAiMessage();
        };

        window.sendAiMessage = async function() {
            if (aiIsLoading) return;
            unlockAiAudioAndSpeech();
            const inp = document.getElementById('aiUserInput');
            const sendBtn = document.getElementById('aiSendBtn');
            const message = (inp?.value || '').trim();
            const attachedImg = aiAttachedImage ? { ...aiAttachedImage } : null;
            if (!message && !attachedImg) return;

            if (aiCurrentMode === 'board') {
                sendWhiteboardLesson(message, attachedImg);
                return;
            }

            stopAiMic();
            stopAiSpeaking();
            inp.value = '';
            inp.style.height = 'auto';
            if (attachedImg) clearAiAttachedImage();

            const displayUserText = message || '📷 حلّ هذه المسألة بالتفصيل خطوة بخطوة';
            const promptForApi = message || 'اقرأ المسألة أو السؤال الموجود في الصورة بدقة، ثم اشرح خطوات الحل كاملة مع القانون المستخدم والإجابة النهائية بشكل واضح ومبسط.';

            appendAiMessage('user', displayUserText, false, attachedImg ? attachedImg.dataUrl : '');
            aiIsLoading = true;
            if (sendBtn) { sendBtn.disabled = true; sendBtn.innerHTML = '⏳'; }
            showAiTyping();

            try {
                const payload = {
                    message: promptForApi,
                    history: aiChatHistory.slice(-10),
                    studentName: currentLoggedInUser?.name || '',
                    studentGrade: currentLoggedInUser?.grade || ''
                };
                if (attachedImg) {
                    payload.image = { data: attachedImg.base64, mimeType: attachedImg.mimeType };
                }

                const res = await fetch('/.netlify/functions/gemini', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const data = await res.json().catch(() => ({}));
                removeAiTyping();

                if (!res.ok) {
                    if (res.status === 404) {
                        appendAiMessage('bot', '⚠️ ملف الربط الآمن (`netlify/functions/gemini.js`) غير مرفوع على Netlify بعد. يرجى رفع المجلد عبر GitHub أو Netlify CLI لتفعيل المعلم الذكي.', true);
                    } else {
                        const errDetail = data.error ? `${data.error} (${res.status})` : `تعذر الاتصال بالمعلم الذكي حالياً (${res.status})، حاول مرة أخرى.`;
                        appendAiMessage('bot', `⚠️ ${errDetail}`, true);
                    }
                    return;
                }

                const reply = data.reply || 'عذراً، لم أستطع توليد إجابة واضحة الآن. حاول صياغة السؤال بشكل آخر.';
                appendAiMessage('bot', reply);
                aiChatHistory.push({ role: 'user', text: displayUserText });
                aiChatHistory.push({ role: 'model', text: reply });
                speakAiText(reply);
            } catch (err) {
                removeAiTyping();
                appendAiMessage('bot', '⚠️ حدث خطأ في الاتصال بالإنترنت أو الخادم. تأكد من اتصالك وحاول مجدداً.', true);
            } finally {
                aiIsLoading = false;
                if (sendBtn) { sendBtn.disabled = false; sendBtn.innerHTML = AI_SEND_SVG; }
                inp?.focus();
            }
        };

