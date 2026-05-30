/* ==========================================================================
   FIXIT PWA APPLICATION PROTOTYPE ENGINE
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize PWA state and navigation
  initPWAApp();
  updateStatusBarClock();
  setInterval(updateStatusBarClock, 60000); // Update every minute
  
  // Register Service Worker for PWA compliance
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('FixIt Service Worker Registered successfully:', reg.scope))
      .catch(err => console.log('FixIt Service Worker registration failed:', err));
  }
});


/* ==========================================================================
   2. PWA NAVIGATION & ROUTING SYSTEM
   ========================================================================== */
let currentPWAScreen = 'home';
let partnerDashboardMode = false;

function initPWAApp() {
  // Selector buttons event listeners for emergency options
  document.querySelectorAll('.emergency-pick-grid .pick-card').forEach(btn => {
    btn.addEventListener('click', (e) => {
      // Deactivate siblings
      document.querySelectorAll('.emergency-pick-grid .pick-card').forEach(c => c.classList.remove('active'));
      
      const card = e.currentTarget;
      card.classList.add('active');
      
      const emergencyType = card.dataset.emergency;
      setEmergencyType(emergencyType);
    });
  });

  // Initial jobs history build
  renderJobHistoryList();
}

function updateStatusBarClock() {
  const now = new Date();
  const hours = now.getHours().toString().padStart(2, '0');
  const minutes = now.getMinutes().toString().padStart(2, '0');
  const timeStr = `${hours}:${minutes}`;
  
  const el = document.getElementById('statusBarTime');
  if (el) el.textContent = timeStr;
}

function switchPWAScreen(screenId) {
  // Hide all screens
  document.querySelectorAll('.pwa-screen').forEach(screen => {
    screen.classList.remove('active');
  });

  // Reset tab active states
  document.querySelectorAll('.pwa-nav-bar .nav-tab').forEach(tab => {
    tab.classList.remove('active');
  });

  // Load target screen
  let screenElement;
  let activeTabId = screenId;

  if (screenId === 'home') {
    screenElement = document.getElementById('screenHome');
  } else if (screenId === 'sos') {
    screenElement = document.getElementById('screenSOS');
  } else if (screenId === 'escalation') {
    screenElement = document.getElementById('screenEscalation');
    activeTabId = 'sos';
  } else if (screenId === 'reliability') {
    screenElement = document.getElementById('screenReliability');
    activeTabId = 'sos';
  } else if (screenId === 'tracking') {
    screenElement = document.getElementById('screenTracking');
    activeTabId = 'sos';
  } else if (screenId === 'jobs') {
    screenElement = document.getElementById('screenJobs');
  } else if (screenId === 'profile') {
    screenElement = document.getElementById('screenProfile');
  } else if (screenId === 'partner') {
    screenElement = document.getElementById('screenPartner');
    activeTabId = 'profile';
  }

  if (screenElement) {
    screenElement.classList.add('active');
  }

  // Select matching active bottom navigation bar tab
  const activeTab = document.querySelector(`.pwa-nav-bar .nav-tab[data-tab="${activeTabId}"]`);
  if (activeTab) {
    activeTab.classList.add('active');
  }

  // Update dynamic app header settings
  const header = document.getElementById('appHeader');
  const badge = document.getElementById('appModeBadge');
  
  header.classList.remove('emergency-active');
  badge.textContent = screenId.toUpperCase();
  badge.style.display = 'inline-block';

  if (screenId === 'sos' || screenId === 'escalation') {
    header.classList.add('emergency-active');
    badge.textContent = 'SOS MODE';
  } else if (screenId === 'partner') {
    badge.textContent = 'PRO SaaS';
  } else if (screenId === 'tracking') {
    badge.textContent = 'ACTIVE TRACK';
  }

  currentPWAScreen = screenId;
}

function navigateTab(tabId) {
  // If partner dashboard mode is active, override profile tab redirects to exit dashboard!
  if (tabId === 'profile' && partnerDashboardMode) {
    switchPWAScreen('partner');
    return;
  }
  
  // Interrupt tabs if in emergency escalation/tracking flow to avoid accidental navigations!
  if (currentPWAScreen === 'escalation' || currentPWAScreen === 'tracking') {
    const leave = confirm('Active emergency dispatch running. Abandon flow?');
    if (!leave) return;
    
    // Stop timers if leaving
    stopEmergencyTimers();
  }
  
  switchPWAScreen(tabId);
}

function setEmergencyType(type) {
  document.getElementById('currentEmergencyName').textContent = type;
  document.getElementById('selectedEmergencyDisplay').style.backgroundColor = 'rgba(239, 68, 68, 0.15)';
  setTimeout(() => {
    document.getElementById('selectedEmergencyDisplay').style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
  }, 300);
}

function startEmergencyFlow(emergencyType) {
  switchPWAScreen('sos');
  setEmergencyType(emergencyType);
  
  // Auto-activate matching pick-grid card
  document.querySelectorAll('.emergency-pick-grid .pick-card').forEach(btn => {
    btn.classList.remove('active');
    if (btn.dataset.emergency === emergencyType) {
      btn.classList.add('active');
    }
  });
}

function togglePartnerMode() {
  partnerDashboardMode = !partnerDashboardMode;
  if (partnerDashboardMode) {
    switchPWAScreen('partner');
  } else {
    switchPWAScreen('profile');
  }
}


/* ==========================================================================
   3. EMERGENCY FLOW STATE SIMULATION ENGINE (AUTO-ESCALATION)
   ========================================================================== */
let escInterval = null;
let escSecondsElapsed = 0;
let slaMinutesRemaining = 20;
let slaSecondsRemaining = 0;

function triggerSOS() {
  switchPWAScreen('escalation');
  
  // Reset simulation states
  escSecondsElapsed = 0;
  slaMinutesRemaining = 20;
  slaSecondsRemaining = 0;
  
  document.getElementById('escTimer').textContent = '00:00 elapsed';
  document.getElementById('slaTimeRemaining').textContent = '20:00 remaining';
  document.getElementById('slaProgressFill').style.width = '100%';
  document.getElementById('slaPercentageText').textContent = 'SLA window: 0% elapsed';

  // Set default Tiers display
  const t1 = document.getElementById('tier1');
  const t2 = document.getElementById('tier2');
  const t3 = document.getElementById('tier3');
  
  t1.className = 'tier-item active';
  t1.querySelector('.tier-indicator').textContent = '✓';
  t1.querySelector('.tier-status').textContent = 'Notified (0:00)';
  
  t2.className = 'tier-item standby';
  t2.querySelector('.tier-indicator').textContent = '⏳';
  document.getElementById('tier2Status').textContent = 'On Standby (auto-notify in 30s)';
  
  t3.className = 'tier-item standby';
  t3.querySelector('.tier-indicator').textContent = '○';

  // Run escalation intervals
  escInterval = setInterval(() => {
    escSecondsElapsed++;
    
    // SLA Counter updates (20 minutes counts down)
    decrementSLATimer();
    
    // Update active timers text
    const m = Math.floor(escSecondsElapsed / 60);
    const s = escSecondsElapsed % 60;
    document.getElementById('escTimer').textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')} elapsed`;

    // Flow State Milestones:
    if (escSecondsElapsed === 8) {
      // Tier 1 times out, notify Tier 2!
      t1.className = 'tier-item notified-fail';
      t1.querySelector('.tier-indicator').textContent = '✕';
      t1.querySelector('.tier-status').textContent = 'No response (0:08 elapsed)';
      
      t2.className = 'tier-item active';
      t2.querySelector('.tier-indicator').textContent = '✓';
      document.getElementById('tier2Status').textContent = 'Notified (0:08)';
    } 
    else if (escSecondsElapsed === 16) {
      // Tier 2 times out, escalate to Tier 3!
      t2.className = 'tier-item notified-fail';
      t2.querySelector('.tier-indicator').textContent = '✕';
      document.getElementById('tier2Status').textContent = 'No response (0:16 elapsed)';
      
      t3.className = 'tier-item active';
      t3.querySelector('.tier-indicator').textContent = '✓';
      t3.querySelector('.tier-status').textContent = 'Notified (0:16)';
    }
    else if (escSecondsElapsed === 24) {
      // Simulation resolve: Nimal Perera (Tier 1 pro) realizes he has a slot and accepts!
      clearInterval(escInterval);
      proceedToReliabilityPanel();
    }
  }, 1000);
}

function decrementSLATimer() {
  if (slaSecondsRemaining === 0) {
    if (slaMinutesRemaining > 0) {
      slaMinutesRemaining--;
      slaSecondsRemaining = 59;
    }
  } else {
    slaSecondsRemaining--;
  }

  // Format SLA clock text
  const clkStr = `${slaMinutesRemaining.toString().padStart(2, '0')}:${slaSecondsRemaining.toString().padStart(2, '0')} remaining`;
  document.getElementById('slaTimeRemaining').textContent = clkStr;

  // Shrink progress meter
  const totalSecsLeft = (slaMinutesRemaining * 60) + slaSecondsRemaining;
  const originalSecs = 1200; // 20 mins
  const pctUsed = ((originalSecs - totalSecsLeft) / originalSecs) * 100;
  
  document.getElementById('slaProgressFill').style.width = `${100 - pctUsed}%`;
  document.getElementById('slaPercentageText').textContent = `SLA window: ${Math.floor(pctUsed)}% elapsed`;
}

// Triggered via "Trigger Tier 2 Now" demo button
function forceEscalateToTier2() {
  if (escSecondsElapsed < 8) {
    escSecondsElapsed = 7; // Fast-forward to 1s before Tier 2 notifications
  } else if (escSecondsElapsed >= 8 && escSecondsElapsed < 16) {
    escSecondsElapsed = 15; // Fast-forward to Tier 3
  }
}

// Triggered via "Simulate Pro Accept" demo button
function forceEscalationAccept() {
  clearInterval(escInterval);
  proceedToReliabilityPanel();
}

function cancelEmergencySOS() {
  stopEmergencyTimers();
  switchPWAScreen('sos');
}

function stopEmergencyTimers() {
  if (escInterval) {
    clearInterval(escInterval);
    escInterval = null;
  }
}

function proceedToReliabilityPanel() {
  stopEmergencyTimers();
  switchPWAScreen('reliability');
  
  // Re-animate reliability bars
  setTimeout(() => {
    document.querySelectorAll('.reliability-metrics-card .metric-bar-fill').forEach(bar => {
      const origWidth = bar.style.width;
      bar.style.width = '0%';
      setTimeout(() => {
        bar.style.width = origWidth;
      }, 100);
    });
  }, 100);
}


/* ==========================================================================
   4. DISPATCH TRACK & SVG STREET MAP ANIMATION
   ========================================================================== */
let mapTransitTimer = null;
let mapEta = 18;
let logInterval = null;

function dispatchPro() {
  switchPWAScreen('tracking');
  
  const plumberVan = document.getElementById('plumberMapMarker');
  const floatingEta = document.getElementById('mapFloatingETA');
  const consoleLogs = document.getElementById('dispatchLogs');
  
  // Reset tracking map positioning (Start location: Colombo 03 intersection)
  plumberVan.style.left = '75px';
  plumberVan.style.top = '135px';
  
  floatingEta.textContent = 'ETA: 18 mins';
  
  consoleLogs.innerHTML = `
    <div class="log-line active">Nimal Perera accepted dispatch (0:01)</div>
    <div class="log-line">Emergency fixed LKR 3,200 locked (0:04)</div>
  `;

  // Start smooth map travel paths
  setTimeout(() => {
    // Stage 1: Van travels along horizontal street 2
    plumberVan.style.left = '235px';
    plumberVan.style.top = '135px';
    addMapConsoleLog('Pro in transit along Galle Road (0:06)');
  }, 1500);

  setTimeout(() => {
    // Stage 2: Van turns vertical at intersection towards home
    plumberVan.style.top = '75px';
    addMapConsoleLog('Arrived near customer street block (0:12)');
    floatingEta.textContent = 'ETA: 1 min';
    floatingEta.style.backgroundColor = 'var(--success-green)';
  }, 5000);

  // Fast-forward ticking simulated ETA clock down rapidly
  mapEta = 18;
  mapTransitTimer = setInterval(() => {
    if (mapEta > 1) {
      mapEta--;
      floatingEta.textContent = `ETA: ${mapEta} mins`;
    } else {
      clearInterval(mapTransitTimer);
    }
  }, 500);
}

function addMapConsoleLog(text) {
  const container = document.getElementById('dispatchLogs');
  const line = document.createElement('div');
  line.className = 'log-line active';
  line.textContent = text;
  
  // Deactivate old active line
  document.querySelectorAll('#dispatchLogs .log-line').forEach(l => l.classList.remove('active'));
  
  container.appendChild(line);
  container.scrollTop = container.scrollHeight;
}

function triggerJobCompletionPrompt() {
  if (mapTransitTimer) clearInterval(mapTransitTimer);
  
  // Directly slide in rating sheet overlay!
  const overlay = document.getElementById('completionOverlay');
  overlay.style.display = 'flex';
  
  // Load stars clicking listeners inside modal
  document.querySelectorAll('.stars-selector .star-rating').forEach(star => {
    star.addEventListener('click', (e) => {
      const rating = parseInt(e.currentTarget.dataset.val);
      document.querySelectorAll('.stars-selector .star-rating').forEach((s, idx) => {
        if (idx < rating) {
          s.classList.add('active');
        } else {
          s.classList.remove('active');
        }
      });
      // Store dynamic rating key in element properties
      document.getElementById('completionOverlay').dataset.selectedStars = rating;
    });
  });
}

function submitJobReview() {
  const overlay = document.getElementById('completionOverlay');
  const rating = parseInt(overlay.dataset.selectedStars || 5);
  const review = document.getElementById('proReviewText').value || 'Prompt emergency SLA arrived in 12 mins. Excellent!';
  const emergencyType = document.getElementById('currentEmergencyName').textContent;
  
  // Save Job Record in Local History
  const jobRecord = {
    id: `JOB-${Math.floor(1000 + Math.random() * 9000)}`,
    emergency: emergencyType,
    pro: 'Nimal Perera',
    date: 'Today',
    price: 'LKR 3,200',
    stars: rating,
    review: review,
    status: 'Completed (SLA MET)'
  };
  
  // Push into local array and cache in LocalStorage
  jobHistory.unshift(jobRecord);
  localStorage.setItem('fixit_history', JSON.stringify(jobHistory));
  
  // Clean rating text input
  document.getElementById('proReviewText').value = '';
  overlay.style.display = 'none';
  
  // Re-build jobs listing
  renderJobHistoryList();
  
  // Direct back to home
  switchPWAScreen('home');
  alert('Job payment settled & feedback logged! Thank you for testing FixIt.');
}


/* ==========================================================================
   5. LOCALSTORAGE PERSISTENT JOBS LISTING
   ========================================================================== */
let jobHistory = JSON.parse(localStorage.getItem('fixit_history')) || [
  // Seed two default mock completed records to show early traction
  {
    id: 'JOB-7241',
    emergency: 'Burst Pipe',
    pro: 'Nimal Perera',
    date: 'May 28, 2026',
    price: 'LKR 3,200',
    stars: 5,
    review: 'Burst tap flooded the dining room. Plumber was here in 14 minutes!',
    status: 'Completed (SLA MET)'
  },
  {
    id: 'JOB-6102',
    emergency: 'Power Cut',
    pro: 'Ajantha K.',
    date: 'May 20, 2026',
    price: 'LKR 2,400',
    stars: 4,
    review: 'Fixed our distribution board trip switch quickly.',
    status: 'Completed'
  }
];

function renderJobHistoryList() {
  const container = document.getElementById('historyList');
  if (!container) return;
  
  container.innerHTML = '';
  
  if (jobHistory.length === 0) {
    container.innerHTML = `
      <div class="empty-history-state">
        <span class="empty-emoji">📂</span>
        <p>No jobs completed yet. Run through the simulated SOS flow on your dashboard!</p>
      </div>
    `;
    return;
  }

  // Update tab navigation badging count if any items
  const tabBadge = document.getElementById('jobsTabBadge');
  if (tabBadge) {
    tabBadge.innerHTML = `📂<span style="font-size:0.6rem; background:var(--emergency-red); color:#fff; border-radius:50%; width:14px; height:14px; display:inline-block; text-align:center; line-height:14px; margin-left:3px;">${jobHistory.length}</span>`;
  }

  jobHistory.forEach(job => {
    const card = document.createElement('div');
    card.className = 'history-item-card';
    
    // Generate stars string
    let starsStr = '';
    for(let i = 0; i < job.stars; i++) starsStr += '★';
    
    card.innerHTML = `
      <div class="history-item-details">
        <h4>${job.emergency}</h4>
        <p>Pro: ${job.pro} | ${job.date}</p>
        <span>${job.status}</span>
      </div>
      <div class="history-item-right">
        <div class="history-item-price">${job.price}</div>
        <span class="history-item-stars">${starsStr}</span>
      </div>
    `;
    
    container.appendChild(card);
  });
}


/* ==========================================================================
   6. PRESENTATION SLIDES Q&A INTERACTIVE SHORTCUTS
   ========================================================================== */
function demoTrigger(action) {
  if (action === 'pro-subscription') {
    partnerDashboardMode = true;
    switchPWAScreen('partner');
    
    // Glow the subscription card
    setTimeout(() => {
      const saasCard = document.querySelector('.saas-subscription-card');
      if (saasCard) {
        saasCard.style.boxShadow = '0 0 25px rgba(139, 92, 246, 0.4)';
        saasCard.style.borderColor = 'var(--accent-purple)';
      }
    }, 400);
  }
  else if (action === 'reliability-dashboard') {
    switchPWAScreen('reliability');
  }
  else if (action === 'non-emergency') {
    switchPWAScreen('home');
    
    // Glow standard services list grid
    setTimeout(() => {
      const grid = document.querySelector('.services-grid');
      if (grid) {
        grid.style.boxShadow = '0 0 20px rgba(59, 130, 246, 0.25)';
      }
    }, 400);
  }
  else if (action === 'emergency-reset') {
    switchPWAScreen('sos');
  }
}

// Mocking PWA install trigger prompts
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

function triggerPWAInstall() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        alert('FixIt PWA successfully added to your home screen!');
      }
      deferredPrompt = null;
    });
  } else {
    alert('This prototype is built fully as a PWA! When hosted on HTTPS (like GitHub Pages), you will see the "+" or "Add to Home Screen" install icon directly inside your browser address bar!');
  }
}
