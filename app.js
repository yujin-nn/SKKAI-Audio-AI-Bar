const DOM = {
  currTextOriginal: document.getElementById('currTextOriginal'),
  currTextTranslated: document.getElementById('currTextTranslated'),
  current: document.getElementById('current'),
  mainPanel: document.getElementById('mainPanel'),
  settingsOverlay: document.getElementById('settingsOverlay'),
  closeSettings: document.getElementById('closeSettings'),
  serverIndicatorMini: document.getElementById('serverIndicatorMini'),
  recordingIndicatorMini: document.getElementById('recordingIndicatorMini'),
  serverUrlInput: document.getElementById('serverUrlInput'),
  langSelect: document.getElementById('langSelect'),
  polishCheckbox: document.getElementById('polishCheckbox'),
  translateCheckbox: document.getElementById('translateCheckbox'),
  opacitySlider: document.getElementById('opacitySlider'),
  opacityValue: document.getElementById('opacityValue'),
  translationLog: document.getElementById('translationLog'),
  closeAppBtn: document.getElementById('closeAppBtn')
};

function getRuleEl() {
  return document.getElementById('ruleSeparator');
}
function setRuleError(on) {
  const el = getRuleEl();
  if (!el) return;
  el.classList.toggle('error-state', on);
}
function updateRuleColor() {
  const ok = state.isServerConnected && state.isRecording; // 둘 다 true면 파랑
  setRuleError(!ok); // 아니면 빨강
}
document.addEventListener('DOMContentLoaded', () => setRuleError(true));


const state = {
  ws: null,
  mediaRecorder: null,
  mediaStream: null,
  isRecording: false,
  isServerConnected: false,
  translationHistory: [],
  recordingEnabled: false,
  SERVER_URL: 'wss://edra-raspiest-eagerly.ngrok-free.dev/ws',
  currentOriginal: '',
  currentTranslated: '',
  isConnecting: false,
  isBlackFullscreen: false
};

function updateServerStatus(connected) {
  state.isServerConnected = connected;
  DOM.serverIndicatorMini.classList.toggle('connected', connected);
  console.log('🔌 서버 상태:', connected ? '연결됨' : '연결 끊김');
refreshRule();
}

function updateRecordingStatus(recording) {
  state.isRecording = recording;
  DOM.recordingIndicatorMini.classList.toggle('active', recording);
  console.log('🎤 녹음 상태:', recording ? '활성' : '비활성');
refreshRule();
}

function loadOpacity() {
  const saved = localStorage.getItem('panelOpacity');
  DOM.opacitySlider.value = saved || 100;
  updateOpacity(DOM.opacitySlider.value);
}

function updateOpacity(value) {
  const transparency = value / 100;
  const bgOpacity = 0.95 * (1 - transparency);
  DOM.mainPanel.style.background = `rgba(20,20,20,${bgOpacity})`;
  DOM.opacityValue.textContent = value + '%';
  localStorage.setItem('panelOpacity', value);
}

function showResult(original, translated) {
  const orig = (original ?? '').trim();
  const trans = (translated ?? '').trim();
  
  if (!orig && !trans) return;
  
  DOM.current.classList.add('typing');
  DOM.currTextOriginal.textContent = orig;
  DOM.currTextTranslated.textContent = trans;
  
  state.currentOriginal = orig;
  state.currentTranslated = trans;
  
  const logText = orig + (trans ? '\n' + trans : '');
  addToLog(logText);
}

function addToLog(text) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString('ko-KR', { 
    hour: '2-digit', 
    minute: '2-digit', 
    second: '2-digit' 
  });
  
  state.translationHistory.unshift({ time: timeStr, text });
  if (state.translationHistory.length > 50) {
    state.translationHistory.pop();
  }
  
  updateLogDisplay();
}

function updateLogDisplay() {
  if (state.translationHistory.length === 0) {
    DOM.translationLog.innerHTML = '<div class="log-empty">아직 번역 기록이 없습니다</div>';
    return;
  }
  
  DOM.translationLog.innerHTML = state.translationHistory.map(entry => `
    <div class="log-entry">
      <div class="log-time">${entry.time}</div>
      <div class="log-text">${entry.text.replace(/\n/g, '<br>')}</div>
    </div>
  `).join('');
}

function toggleSettings() {
  const wasOpen = DOM.settingsOverlay.classList.contains('show');
  DOM.settingsOverlay.classList.toggle('show');
  DOM.settingsOverlay.setAttribute('aria-hidden', wasOpen ? 'true' : 'false');

}

async function connectWebSocket() {
  if (state.isConnecting) {
    console.log('⚠️ 이미 연결 시도 중');
    return;
  }

  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    console.log('✅ 이미 연결되어 있음');
    return;
  }

  if (state.ws && state.ws.readyState === WebSocket.CONNECTING) {
    console.log('⚠️ 연결 중...');
    return;
  }

  state.isConnecting = true;

  try {
    console.log('🔌 WS 연결 시도:', state.SERVER_URL);
    state.ws = new WebSocket(state.SERVER_URL);
    state.ws.binaryType = 'arraybuffer';

    state.ws.onopen = () => {
      console.log('✅ WS 연결 성공');
      state.isConnecting = false;
      updateServerStatus(true);
      
      const startMsg = {
        type: 'start',
        lang: DOM.langSelect.value,
        polish: DOM.polishCheckbox.checked,
        translate: DOM.translateCheckbox.checked
      };
      console.log('📤 start 메시지 전송:', startMsg);
      state.ws.send(JSON.stringify(startMsg));
    };

    state.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const t = data.type;
        
        console.log('📥 서버 메시지:', t, data);
        
        if (t === 'hello') {
          console.log('👋', data.message);
        } else if (t === 'ready') {
          console.log('✅ 서버 준비 완료', data);
        } else if (t === 'partial_cumulative') {
          const original = data.polished || data.original || '';
          if (original) {
            console.log('🟡 부분 결과:', original);
            showResult(original, '');
          }
        } else if (t === 'final') {
          const original = data.polished || data.original || '';
          let translated = '';
          
          if (data.ko && data.en) {
            if (data.language === 'ko' || data.language === 'Korean') {
              translated = data.en;
            } else {
              translated = data.ko;
            }
          } else if (data.ko) {
            translated = data.ko;
          } else if (data.en) {
            translated = data.en;
          }
          
          if (original) {
            console.log('🟢 최종 결과:', original);
            console.log('   번역:', translated);
            showResult(original, translated);
          }
        } else if (t === 'error') {
          console.error('❗ 서버 오류:', data.message);
        } else if (t === 'status') {
          console.log('📊 상태:', data.message);
        }
      } catch (e) {
        console.error('❌ 메시지 파싱 오류:', e, event.data);
      }
    };

    state.ws.onerror = (error) => {
      console.error('❌ WS 오류:', error);
      state.isConnecting = false;
      updateServerStatus(false);
    };

    state.ws.onclose = (event) => {
      console.log('🔌 WS 연결 종료', event.code, event.reason);
      state.isConnecting = false;
      updateServerStatus(false);
      state.ws = null;
    };

  } catch (error) {
    console.error('❌ 연결 실패:', error);
    state.isConnecting = false;
    updateServerStatus(false);
  }
}

async function initAudioStream() {
  if (state.mediaStream) {
    console.log('✅ 오디오 스트림 재사용');
    return;
  }
  
  try {
    console.log('🎤 마이크 권한 요청 중...');
    state.mediaStream = await navigator.mediaDevices.getUserMedia({ 
      audio: {
        channelCount: 1,
        sampleRate: 48000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      } 
    });
    console.log('✅ 마이크 접근 허용');
  } catch (error) {
    console.error('❌ 마이크 접근 거부:', error);
    alert('마이크 접근이 거부되었습니다.\n브라우저 설정에서 마이크 권한을 허용해주세요.');
    throw error;
  }
}

async function startRecording() {
  if (state.isRecording) {
    console.log('⚠️ 이미 녹음 중');
    return;
  }
  
  try {
    // WebSocket 연결 확인 및 재연결
    await connectWebSocket();
    
    // WebSocket이 열릴 때까지 대기
    let retries = 0;
    while ((!state.ws || state.ws.readyState !== WebSocket.OPEN) && retries < 10) {
      console.log(`⏳ WebSocket 연결 대기 중... (${retries + 1}/10)`);
      await new Promise(resolve => setTimeout(resolve, 300));
      retries++;
    }
    
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
      console.error('❌ WebSocket 연결 타임아웃');
      alert('서버 연결에 실패했습니다. 서버 URL을 확인해주세요.');
      return;
    }

    await initAudioStream();

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    state.mediaRecorder = new MediaRecorder(state.mediaStream, { 
      mimeType,
      audioBitsPerSecond: 128000
    });

    state.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        if (state.ws && state.ws.readyState === WebSocket.OPEN) {
          state.ws.send(event.data);
          console.log('📤 오디오 청크 전송:', event.data.size, 'bytes');
        }
      }
    };

    state.mediaRecorder.onstop = () => {
      console.log('⏸️ MediaRecorder 중지됨');
      updateRecordingStatus(false);
    };

    state.mediaRecorder.start(500);
    state.isRecording = true;
    updateRecordingStatus(true);
    console.log('🎙️ 녹음 시작');

  } catch(error){
    console.error('❌ 녹음 시작 에러:', error);
    state.isRecording = false;
    updateRecordingStatus(false);
  }
}

function stopRecording() {
  console.log('⏹️ 녹음 중지 요청');
  state.isRecording = false;  // 녹음 중단         
  if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
    state.mediaRecorder.stop();
    console.log('✅ MediaRecorder 중지 신호 전송');
  }
  
  state.isRecording = false;
  updateRecordingStatus(false);
}

function cleanupRecording() {
  console.log('🧹 리소스 정리 시작');
  
  if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
    state.mediaRecorder.stop();
  }

  if (state.mediaStream) {
    state.mediaStream.getTracks().forEach(track => {
      track.stop();
      console.log('🛑 오디오 트랙 중지:', track.label);
    });
    state.mediaStream = null;
  }

  if (state.ws) {
    if (state.ws.readyState === WebSocket.OPEN) {
      try {
        state.ws.send(JSON.stringify({ type: 'stop' }));
      } catch (e) {
        console.error('⚠️ 종료 신호 전송 실패:', e);
      }
    }
    state.ws.close();
    state.ws = null;
  }

  state.mediaRecorder = null;
  state.isRecording = false;
  state.recordingEnabled = false;
  console.log('✅ 리소스 정리 완료');
}

function loadSettings() {
  const savedUrl = localStorage.getItem('serverUrl');
  if (savedUrl) {
    state.SERVER_URL = savedUrl;
    DOM.serverUrlInput.value = savedUrl;
    console.log('📂 서버 URL 불러옴:', savedUrl);
  }

  const savedLang = localStorage.getItem('langPreference');
  if (savedLang) {
    DOM.langSelect.value = savedLang;
    console.log('📂 언어 설정 불러옴:', savedLang);
  }

  const savedPolish = localStorage.getItem('polishEnabled');
  if (savedPolish !== null) {
    DOM.polishCheckbox.checked = savedPolish === 'true';
    console.log('📂 다듬기 설정 불러옴:', savedPolish);
  }

  const savedTranslate = localStorage.getItem('translateEnabled');
  if (savedTranslate !== null) {
    DOM.translateCheckbox.checked = savedTranslate === 'true';
    console.log('📂 번역 설정 불러옴:', savedTranslate);
  }
}
function updateWindowHeight() {
  if (!window.require) return;
  
  try {
    const { ipcRenderer } = window.require('electron');
    let newHeight;
    
    // 현재 설정창이 열려있는지 확인
    const isSettingsOpen = DOM.settingsOverlay.classList.contains('show');

    if (isSettingsOpen) {
      // 1. 설정창이 열려 있을 때
      //    scrollHeight 계산의 불안정성(레이스 컨디션)을 피하기 위해
      //    main.js에 설정된 최대 높이(800px)로 즉시 설정합니다.
      //    CSS가 내부 스크롤을 처리합니다.
      newHeight = 800;
      
    } else {
      // 2. 설정창이 닫혀 있을 때 (기존 로직)
      //    자막창 높이 + 상하 여백(100px)
      newHeight = DOM.mainPanel.offsetHeight + 100;
    }
    
    // 계산된 높이로 Electron 창 크기 조절을 요청합니다.
    ipcRenderer.send('resize-window', newHeight);

  } catch(e) {
    console.log('Electron 환경이 아닙니다', e);
  }
}

function setupEventListeners() {
  DOM.closeSettings.addEventListener('click', toggleSettings);

  DOM.settingsOverlay.addEventListener('click', (e) => {
    if (e.target === DOM.settingsOverlay) toggleSettings();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DOM.settingsOverlay.classList.contains('show')) {
      toggleSettings();
    }
  });

  DOM.closeAppBtn.addEventListener('click', () => { 
    console.log('👋 앱 종료 요청');
    cleanupRecording();
    try { window.close(); } catch(_) {} 
  });

  DOM.opacitySlider.addEventListener('input', (e) => updateOpacity(e.target.value));

  DOM.serverUrlInput.addEventListener('change', (e) => {
    state.SERVER_URL = e.target.value.trim();
    localStorage.setItem('serverUrl', state.SERVER_URL);
    console.log('💾 서버 URL 저장:', state.SERVER_URL);
  });

  DOM.langSelect.addEventListener('change', (e) => {
    localStorage.setItem('langPreference', e.target.value);
    console.log('💾 언어 설정 저장:', e.target.value);
  });

  DOM.polishCheckbox.addEventListener('change', (e) => {
    localStorage.setItem('polishEnabled', e.target.checked);
    console.log('💾 다듬기 설정 저장:', e.target.checked);
  });

  DOM.translateCheckbox.addEventListener('change', (e) => {
    localStorage.setItem('translateEnabled', e.target.checked);
    console.log('💾 번역 설정 저장:', e.target.checked);
  });

  // Space 키를 토글 방식으로 변경
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.target.matches('input, select')) {
      e.preventDefault();
      
      // 이미 눌린 상태면 무시 (연속 입력 방지)
      if (e.repeat) return;
      
      console.log('⌨️ Space 키 누름 - 토글');
      
      if (state.isRecording) {
        // 녹음 중이면 중지
        console.log('⏸️ 녹음 중지');
        stopRecording();
      } else {
        // 녹음 중이 아니면 시작
        console.log('▶️ 녹음 시작');
        startRecording();
      }
    }
  });
}

function setupElectronIntegration() {
  if (!window.require) return;

  try {
    const { ipcRenderer } = window.require('electron');
    let isOverInteractive = false;
    let dragTimer = null;
    let mouseDownPos = null;
    let isDraggingMode = false;
    const LONG_PRESS_DURATION = 300;

    document.addEventListener('mousemove', (e) => {
      if (mouseDownPos) {
        if (isDraggingMode) {
          const deltaX = e.screenX - mouseDownPos.screenX;
          const deltaY = e.screenY - mouseDownPos.screenY;
          ipcRenderer.send('move-window', deltaX, deltaY);
          mouseDownPos.screenX = e.screenX;
          mouseDownPos.screenY = e.screenY;
          return;
        }
        if (!isOverInteractive) {
          isOverInteractive = true;
          ipcRenderer.send('set-ignore-mouse-events', false);
        }
        return;
      }
      const target = e.target;
      const isOverPanel = DOM.mainPanel.contains(target) ||
        (DOM.settingsOverlay.classList.contains('show') && 
         document.querySelector('.settings-panel')?.contains(target));
      if (isOverPanel !== isOverInteractive) {
        isOverInteractive = isOverPanel;
        ipcRenderer.send('set-ignore-mouse-events', !isOverInteractive, { forward: true });
      }
    });

    DOM.mainPanel.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      mouseDownPos = { screenX: e.screenX, screenY: e.screenY }; 
      isDraggingMode = false;
      if (!isOverInteractive) {
        isOverInteractive = true;
        ipcRenderer.send('set-ignore-mouse-events', false);
      }
      dragTimer = setTimeout(() => {
        if (mouseDownPos) {
          console.log('드래그 모드 시작');
          isDraggingMode = true;
          DOM.mainPanel.style.cursor = 'grabbing';
        }
        dragTimer = null;
      }, LONG_PRESS_DURATION);
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button !== 0 || !mouseDownPos) return;
      const wasDragging = isDraggingMode;
      mouseDownPos = null;
      isDraggingMode = false;
      DOM.mainPanel.style.cursor = 'pointer';

      if (dragTimer) {
        clearTimeout(dragTimer);
        dragTimer = null;
        
        console.log('짧은 클릭 -> 설정 열기');
        toggleSettings();

      } else if (wasDragging) {
        console.log('드래그 종료');
      }
      
      setTimeout(() => {
        if (DOM.settingsOverlay.classList.contains('show')) {
          ipcRenderer.send('set-ignore-mouse-events', false);
          isOverInteractive = true;
          return;
        }

        const currentTarget = document.elementFromPoint(e.clientX, e.clientY);
        const isOverPanelNow = DOM.mainPanel.contains(currentTarget);
        ipcRenderer.send('set-ignore-mouse-events', !isOverPanelNow, { forward: true });
        isOverInteractive = isOverPanelNow;
      }, 10);
    });

    const originalToggle = toggleSettings;
    toggleSettings = function () {
      originalToggle();
      
      const opened = DOM.settingsOverlay.classList.contains('show');
      ipcRenderer.send('set-ignore-mouse-events', !opened, { forward: true });
      isOverInteractive = opened;

      setTimeout(updateWindowHeight, 50);
    };

  } catch(e) {
    console.log('Electron IPC 사용 불가', e);
  }
}

async function init() {
  console.log('🚀 앱 초기화 시작');
  loadOpacity();
  loadSettings();
  updateServerStatus(false);
  updateRecordingStatus(false);
  setupEventListeners();
  setupElectronIntegration();
  
  // 앱 시작 시 자동으로 녹음 시작
  console.log('🎬 자동 녹음 시작...');
  await startRecording();
  
  console.log('✅ 초기화 완료 - Space 키로 녹음 시작/중지를 토글하세요');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}



// 파란줄/빨간줄 갱신
function refreshRule() {
  const bar = document.getElementById('ruleSeparator');
  if (!bar) return;
  const ok = state.isServerConnected && state.isRecording; // 둘 다 true면 정상(파랑)
  bar.classList.toggle('error-state', !ok);                // 아니면 빨강
}

// 처음 화면 뜰 때도 빨강 한 번 적용
document.addEventListener('DOMContentLoaded', refreshRule);

// === Settings 패널 드래그 이동 ===
(function makeSettingsDraggable() {
  const panel  = document.getElementById('settingsPanel');
  const handle = document.getElementById('settingsHeader') || panel; 
  if (!panel || !handle) {
    console.warn('[drag] settingsPanel/settingsHeader를 찾지 못했습니다.');
    return;
  }

  handle.style.cursor = 'move';

  let sx = 0, sy = 0;  
  let px = 0, py = 0;   
  let dragging = false;

  handle.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return; // 좌클릭만
    e.stopPropagation();        // 오버레이 클릭 닫힘 방지
    e.preventDefault();

    const rect = panel.getBoundingClientRect();

    panel.style.position  = 'fixed';
    panel.style.left      = rect.left + 'px';
    panel.style.top       = rect.top  + 'px';
    panel.style.right     = 'auto';
    panel.style.bottom    = 'auto';
    panel.style.transform = 'none';

    dragging = true;
    sx = e.clientX;
    sy = e.clientY;
    px = rect.left;
    py = rect.top;

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp, { once: true });
  });

  function onMove(e) {
    if (!dragging) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;

    // 화면 밖으로 못 나가게 경계 처리
    const maxLeft = Math.max(0, window.innerWidth  - panel.offsetWidth);
    const maxTop  = Math.max(0, window.innerHeight - panel.offsetHeight);
    const nextL = Math.max(0, Math.min(px + dx, maxLeft));
    const nextT = Math.max(0, Math.min(py + dy, maxTop));

    panel.style.left = nextL + 'px';
    panel.style.top  = nextT + 'px';
  }

  function onUp() {
    dragging = false;
    document.removeEventListener('mousemove', onMove);
  }

})();
