// Nibras Al-Maarefah — Main Application Entrypoint (ES Modules)
import {
    ensureDefaultData,
    loginUserSession,
    registerPwaServiceWorker,
    startRealtimeListeners
} from './core.js';
import './ai-teacher.js';
import './onboarding.js';
import { initNetworkStatusMonitor } from './teacher-live.js';
import './certificates.js';
import './medicine.js';
import './study-planner.js';
import './quiz-battle.js';
import './assignments.js';
import './mistake-notebook.js';
import './parent-portal.js';
import './ai-study-gen.js';
import './course-bundles.js';
import './university-depts.js';
import './mock-exam.js';
import './analytics.js';

let __nibrasStarted = false;
        async function bootNibrasApp() {
            if (__nibrasStarted) return;
            __nibrasStarted = true;
            document.querySelectorAll('.user-drawer').forEach(drawer => document.body.appendChild(drawer));

            if (localStorage.getItem('nibras_dark_mode') === 'enabled') { document.body.classList.add('dark-mode'); }
            initNetworkStatusMonitor();
            registerPwaServiceWorker();
            startRealtimeListeners();
            ensureDefaultData().catch((e) => console.warn('ensureDefaultData:', e));
            const urlParams = new URLSearchParams(window.location.search);
            const refParam = (urlParams.get('ref') || '').trim();
            const parentParam = (urlParams.get('parent') || '').trim();
            const parentPinParam = (urlParams.get('pin') || '').trim();

            if (refParam) {
                localStorage.setItem('nibras_pending_ref', refParam);
            }

            if (parentParam && typeof window.openParentPortal === 'function') {
                window.openParentPortal(parentParam, parentPinParam, true);
                return;
            }

            const savedSession = sessionStorage.getItem('nibrasActiveUser');
            if (savedSession) {
                try { const parsedUser = JSON.parse(savedSession); loginUserSession(parsedUser); } catch (e) { sessionStorage.removeItem('nibrasActiveUser'); }
            } else if (refParam && !localStorage.getItem('nibras_ref_claimed_device')) {
                showRegister();
            }
        }




        if (document.readyState === 'loading') {
            window.addEventListener('DOMContentLoaded', bootNibrasApp);
        } else {
            bootNibrasApp();
        }
