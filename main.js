const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow = null;

function createWindow() {
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
  
  // 창을 화면 하단 중앙에 배치 (하단에서 200px 위)
  const windowWidth = 1000;
  const windowHeight = 275;
  const x = Math.floor((screenWidth - windowWidth) / 2);
  const y = screenHeight - windowHeight - 200; // 하단에서 200px 위
  
  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: x,
    y: y,
    transparent: true,        
    frame: false, 
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    backgroundColor: '#00000000',  
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: true
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  
  // 개발자 도구 (필요시 주석 해제)
  // mainWindow.webContents.openDevTools();

  // 창이 닫힐 때
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC 리스너 설정
function setupIpcListeners() {
  // 'resize-window' 메시지를 받으면 창 크기를 조절
  ipcMain.on('resize-window', (event, height) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const [width, oldHeight] = mainWindow.getSize(); // ◀◀ 이전 높이 가져오기
      const [x, oldY] = mainWindow.getPosition();     // ◀◀ 이전 Y 위치 가져오기
      
      // 요청한 높이로 창 크기를 조절 (최소 높이 100px)
      const newHeight = Math.max(100, Math.min(height, 800)); // 최대 800px로 제한
      
      // ◀◀ (핵심) 창이 위로 커지도록 새 Y 위치 계산
      const newY = oldY - (newHeight - oldHeight);
      
      // ◀◀ setSize 대신 setBounds로 X, Y, Width, Height 동시 설정
      mainWindow.setBounds({ x: x, y: newY, width: width, height: newHeight }, false);
    }
  });

  // 'set-ignore-mouse-events' 메시지를 받으면 마우스 클릭 통과 설정
  ipcMain.on('set-ignore-mouse-events', (event, ignore, options) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setIgnoreMouseEvents(ignore, options);
    }
  });

  // 'move-window' 메시지를 받으면 창 위치 이동
  ipcMain.on('move-window', (event, deltaX, deltaY) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const [currentX, currentY] = mainWindow.getPosition();
      mainWindow.setPosition(currentX + deltaX, currentY + deltaY, false);
    }
  });

  // 'toggle-fullscreen-mode' 메시지를 받으면 전체 화면 모드 토글
  let originalBounds = null; // 원래 창 크기/위치 저장용
  
  ipcMain.on('toggle-fullscreen-mode', (event, isFullscreen) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (isFullscreen) {
        // 원래 위치/크기 저장
        originalBounds = mainWindow.getBounds();
        
        // 투명도 해제하고 검정 배경 적용
        mainWindow.setBackgroundColor('#000000');
        
        // 전체 화면으로
        const { screen } = require('electron');
        const primaryDisplay = screen.getPrimaryDisplay();
        const { width, height } = primaryDisplay.bounds;
        
        mainWindow.setBounds({
          x: 0,
          y: 0,
          width: width,
          height: height
        }, true);
      } else {
        // 투명 배경 복원
        mainWindow.setBackgroundColor('#00000000');
        
        // 원래 크기로 복원
        if (originalBounds) {
          setTimeout(() => {
            mainWindow.setBounds(originalBounds, true);
          }, 50);
        } else {
          // 기본 위치로
          const { screen } = require('electron');
          const primaryDisplay = screen.getPrimaryDisplay();
          const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
          
          const windowWidth = 1000;
          const windowHeight = 275;
          const x = Math.floor((screenWidth - windowWidth) / 2);
          const y = screenHeight - windowHeight - 200;
          
          setTimeout(() => {
            mainWindow.setBounds({
              x: x,
              y: y,
              width: windowWidth,
              height: windowHeight
            }, true);
          }, 50);
        }
      }
    }
  });
}

// 앱 준비 완료
app.whenReady().then(() => {
  createWindow();
  setupIpcListeners();
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 모든 창이 닫힐 때
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 앱이 종료되기 전에 IPC 리스너 정리
app.on('will-quit', () => {
  ipcMain.removeAllListeners('resize-window');
  ipcMain.removeAllListeners('set-ignore-mouse-events');
  ipcMain.removeAllListeners('move-window');
  ipcMain.removeAllListeners('toggle-fullscreen-mode');
});
