// 主遊戲類
class FishingGame {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        
        // 直接檢查GAME_CONFIG是否存在
        if (typeof GAME_CONFIG === 'undefined') {
            console.error('GAME_CONFIG 未定義，無法初始化遊戲');
            this.showConfigError();
            return;
        }
        
        // 詳細檢查配置結構
        console.log('GAME_CONFIG 詳細檢查:', {
            exists: typeof GAME_CONFIG !== 'undefined',
            hasItems: !!(GAME_CONFIG && GAME_CONFIG.ITEMS),
            hasSkills: !!(GAME_CONFIG && GAME_CONFIG.SPECIAL_SKILLS),
            itemsKeys: GAME_CONFIG?.ITEMS ? Object.keys(GAME_CONFIG.ITEMS) : '無',
            skillsKeys: GAME_CONFIG?.SPECIAL_SKILLS ? Object.keys(GAME_CONFIG.SPECIAL_SKILLS) : '無',
            doubleScoreConfig: GAME_CONFIG?.ITEMS?.DOUBLE_SCORE,
            freezeConfig: GAME_CONFIG?.SPECIAL_SKILLS?.FREEZE
        });
        
        console.log('GAME_CONFIG 檢查通過，開始初始化遊戲');
        if (typeof GameAssets !== 'undefined') {
            GameAssets.load();
        }
        
        // 遊戲狀態
        this.gameState = 'loading'; // loading, playing, paused, gameOver
        this.score = GAME_CONFIG.INITIAL_SCORE || 10000;
        this.isRunning = false;
        this.isPaused = false;
        
        // 賭注系統
        this.coins = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.INITIAL_COINS : 1000;
        this.currentBet = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.DEFAULT_BET : 5;
        this.totalBetAmount = 0;  // 總下注金額
        this.totalWinAmount = 0;  // 總獲勝金額
        
        // 遊戲系統
        this.fishManager = null;
        this.cannon = null;
        this.bullets = [];
        this.particles = [];
        
        // 輸入處理
        this.mouse = { x: 0, y: 0, isDown: false };
        this.keys = {};
        
        // 自動射擊系統
        this.autoShoot = true;
        this.autoShootInterval = 120; // 自動雷射間隔(毫秒)
        this.lastAutoShoot = 0;
        this.autoLaserTarget = null;
        
        // 性能監控
        this.fps = 60;
        this.frameCount = 0;
        this.lastTime = 0;
        this.deltaTime = 0;
        
        // 特效管理
        this.effects = [];
        this.autoShoot = true;
        this.autoLaserTarget = null;
        
        // 音效和設置
        this.soundEnabled = true;
        this.effectsEnabled = true;
        
        // 遊戲統計
        this.gameStats = {
            startTime: Date.now(),
            totalShots: 0,
            totalHits: 0,
            accuracy: 0,
            highestCombo: 0,
            currentCombo: 0
        };
        
        // 初始化特殊技能系統
        this.skills = {
            freeze: { 
                cooldown: 0, 
                active: false, 
                duration: 0,
                maxCooldown: GAME_CONFIG.SPECIAL_SKILLS.FREEZE.cooldown
            },
            bomb: { 
                cooldown: 0,
                maxCooldown: GAME_CONFIG.SPECIAL_SKILLS.BOMB.cooldown
            },
            laser: { 
                cooldown: 0, 
                active: false, 
                duration: 0,
                maxCooldown: GAME_CONFIG.SPECIAL_SKILLS.LASER.cooldown
            },
            net: { 
                cooldown: 0,
                maxCooldown: GAME_CONFIG.SPECIAL_SKILLS.NET.cooldown
            }
        };
        
        // 初始化道具系統
        this.items = {
            doubleScore: { active: false, duration: 0 },
            luckyShot: { active: false, uses: 0 },
            rapidFire: { active: false, duration: 0 }
        };
        
        // 初始化BOSS系統
        this.bossSystem = {
            nextSpawnTime: this.getNextBossSpawnTime(),
            activeBoss: null,
            bossHealth: 0,
            maxBossHealth: 0
        };
        
        // 初始化彩金系統
        this.jackpot = {
            amount: GAME_CONFIG.JACKPOT_SYSTEM.BASE_AMOUNT,
            lastWin: 0
        };
        
        // 初始化統計數據
        this.stats = {
            fishCaught: 0,
            totalShots: 0,
            combo: 0,
            maxCombo: 0,
            bossesKilled: 0
        };
        
        // 連擊系統
        this.comboTimer = 0;
        this.comboTimeLimit = 3000; // 3秒內要連續捕魚才算連擊
        
        // 魚潮
        this.tide = { next: Date.now() + 75000, phase: null, start: 0, sceneIndex: 0 };

        if (typeof FX !== 'undefined') FX.attach(this);

        // 直接初始化
        this.init();
    }

    init() {
        console.log('開始初始化遊戲組件...');
        
        // 添加錯誤處理
        try {
            this.setupEventListeners();
            console.log('事件監聽器設置完成');
            
            this.initializeGame();
            console.log('遊戲系統初始化完成');
            
            this.initializeUI();
            console.log('UI初始化完成');
            
            this.showLoading();
            console.log('載入畫面顯示');
            
        } catch (error) {
            console.error('遊戲初始化過程中發生錯誤:', error);
            console.error('錯誤堆疊:', error.stack);
        }
    }

    // 顯示配置加載錯誤
    showConfigError() {
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(255, 0, 0, 0.9);
            color: white;
            padding: 20px;
            border-radius: 10px;
            font-size: 16px;
            text-align: center;
            z-index: 10000;
            max-width: 400px;
        `;
        errorDiv.innerHTML = `
            <h3>遊戲初始化錯誤</h3>
            <p>遊戲配置未正確加載，請檢查網絡連接並重新載入頁面</p>
            <button onclick="location.reload()" style="
                background: white;
                color: red;
                border: none;
                padding: 10px 20px;
                border-radius: 5px;
                cursor: pointer;
                margin-top: 10px;
            ">重新載入頁面</button>
        `;
        document.body.appendChild(errorDiv);
    }



    initializeGame() {
        // 初始化遊戲系統
        this.fishManager = new FishManager(this.canvas);
        this.cannon = new Cannon(this.canvas.width / 2, this.canvas.height - 58);
        this.bullets = [];
        this.particles = [];
        this.effects = [];
        
        // 連續電擊系統
        this.autoLightningTimer = 0;
        this.lightningTargets = [];
        this.activeChainCount = 0;
        this.continuousTargets = new Map(); // 存儲正在被連續電擊的目標
        this.activeLightningEffects = new Set(); // 追蹤活躍的閃電效果
        
        // 重置遊戲數據
        this.score = GAME_CONFIG.INITIAL_SCORE || 10000;
        this.coins = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.INITIAL_COINS : 1000;
        this.currentBet = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.DEFAULT_BET : 5;
        this.totalBetAmount = 0;
        this.totalWinAmount = 0;
        this.gameStats = {
            startTime: Date.now(),
            totalShots: 0,
            totalHits: 0,
            accuracy: 0,
            highestCombo: 0,
            currentCombo: 0
        };

        if (this.bossSystem) {
            this.bossSystem.activeBoss = null;
            this.bossSystem.bossHealth = 0;
            this.bossSystem.maxBossHealth = 0;
            this.scheduleNextBossSpawn();
        }
        
        // 設置閃電攻擊事件監聽器
        if (GAME_CONFIG.AUTO_LIGHTNING_MODE) {
            this.setupLightningEventListeners();
        }
        
        this.updateUI();
    }

    setupEventListeners() {
        // 滑鼠事件
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        
        // 觸控事件（移動設備）
        this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e));
        this.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e));
        this.canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e));
        
        // 鍵盤事件
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        // UI按鈕事件
        document.getElementById('autoShootBtn').addEventListener('click', () => { SFX.play('click'); this.toggleAutoShoot(); });
        this.setupMenu();
        
        // 防止右鍵菜單
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // 新增：設置閃電攻擊事件監聽器
    setupLightningEventListeners() {
        document.addEventListener('lightningFired', (e) => {
            this.handleLightningAttack(e.detail);
        });
    }

    showLoading() {
        this.gameState = 'loading';
        const progress = document.getElementById('progress');
        const text = document.getElementById('loadingText');
        const startBtn = document.getElementById('startBtn');
        GameAssets.load(p => {
            progress.style.width = Math.round(p * 100) + '%';
        }).then(() => {
            progress.style.width = '100%';
            text.textContent = '點擊開始，祝您滿載而歸！';
            startBtn.classList.remove('hidden');
            this.setupHallPick();
            let started = false;
            const begin = () => {
                if (started) return;
                if (!this.enterHall()) return;
                started = true;
                SFX.unlock();
                SFX.startMusic();
                SFX.play('chips', 0.6);
                document.getElementById('loading').classList.add('hidden');
                this.startGame();
                if (typeof Meta !== 'undefined') Meta.start(this);
            };
            startBtn.addEventListener('click', begin);
            this.setupMultiplayerLobby(begin);
        });
    }

    // 一般廳 / 至尊廳：決定押注範圍
    savedCoins() {
        try {
            const c = JSON.parse(localStorage.getItem('fishMeta') || '{}').coins;
            return typeof c === 'number' ? c : this.coins;
        } catch (e) { return this.coins; }
    }

    setupHallPick() {
        const box = document.getElementById('hallPick');
        if (!box) return;
        box.classList.remove('hidden');
        this.hall = localStorage.getItem('fishHall') === 'supreme' && this.savedCoins() >= GAME_CONFIG.BET_SYSTEM.HALLS.supreme.need ? 'supreme' : 'normal';
        const sync = () => box.querySelectorAll('.hall-card').forEach(b => b.classList.toggle('on', b.dataset.hall === this.hall));
        box.querySelectorAll('.hall-card').forEach(btn => btn.addEventListener('click', () => {
            SFX.play('click');
            const hall = GAME_CONFIG.BET_SYSTEM.HALLS[btn.dataset.hall];
            const status = document.getElementById('loadingText');
            if (this.savedCoins() < hall.need) {
                status.textContent = `金幣要有 ${Utils.formatNumber(hall.need)} 才能進入${hall.name}`;
                return;
            }
            this.hall = btn.dataset.hall;
            status.textContent = `已選擇${hall.name}，點擊開始，祝您滿載而歸！`;
            sync();
        }));
        sync();
    }

    // 套用所選遊戲廳的押注範圍；金幣不夠進至尊廳時回到一般廳
    enterHall() {
        const halls = GAME_CONFIG.BET_SYSTEM.HALLS;
        let key = this.hall || 'normal';
        if (this.savedCoins() < halls[key].need) key = 'normal';
        const hall = halls[key];
        this.hall = key;
        localStorage.setItem('fishHall', key);
        GAME_CONFIG.BET_SYSTEM.MIN_BET = hall.min;
        GAME_CONFIG.BET_SYSTEM.MAX_BET = hall.max;
        GAME_CONFIG.BET_SYSTEM.DEFAULT_BET = hall.def;
        this.currentBet = hall.def;
        const input = document.getElementById('currentBet');
        if (input) { input.min = hall.min; input.max = hall.max; input.value = hall.def; }
        document.getElementById('gameArea')?.classList.toggle('hall-supreme', key === 'supreme');
        setTimeout(() => this.showMessage(`歡迎來到${hall.name}`, 1800), 600);
        return true;
    }

    // 載入畫面的多人大廳：建立 / 加入房間
    setupMultiplayerLobby(begin) {
        const box = document.getElementById('multiplayer');
        if (!box || typeof Net === 'undefined') return;
        box.classList.remove('hidden');
        const status = document.getElementById('mpStatus');
        const input = document.getElementById('roomInput');
        const buttons = [document.getElementById('hostBtn'), document.getElementById('joinBtn'), document.getElementById('startBtn')];
        const busy = (on, text) => {
            buttons.forEach(b => { b.disabled = on; });
            status.textContent = text || '';
        };
        const invited = new URLSearchParams(location.search).get('room');
        if (invited) {
            input.value = invited.toUpperCase().slice(0, 5);
            status.textContent = '收到邀請，按「加入房間」開始';
        }
        input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
        document.getElementById('hostBtn').addEventListener('click', async () => {
            busy(true, '正在建立房間…');
            try {
                const code = await Net.host(this);
                begin();
                this.showMessage(`房間代碼 ${code}，把代碼或邀請連結給朋友`, 4000);
            } catch (err) {
                busy(false, err.message);
            }
        });
        const join = async () => {
            busy(true, '正在連線…');
            try {
                await Net.join(this, input.value);
                begin();
                this.showMessage('加入成功！開始搶魚', 2200);
            } catch (err) {
                busy(false, err.message);
            }
        };
        document.getElementById('joinBtn').addEventListener('click', join);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
        document.getElementById('roomBadge').addEventListener('click', () => {
            const link = Net.inviteLink();
            const done = () => this.showMessage('已複製邀請連結', 1400);
            if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, () => this.showMessage(link, 4000));
            else this.showMessage(link, 4000);
        });
    }

    startGame() {
        this.gameState = 'playing';
        this.isRunning = true;
        this.gameLoop();
    }

    gameLoop() {
        if (!this.isRunning) return;
        
        const currentTime = performance.now();
        this.deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;
        
        // 更新FPS
        this.frameCount++;
        if (this.frameCount % 60 === 0) {
            this.fps = Math.round(1000 / (this.deltaTime || 16));
        }
        
        // 如果幀率太低，跳過某些更新以保持流暢度
        const isLowFrameRate = this.deltaTime > 33; // 低於30FPS
        
        if (!this.isPaused && this.gameState === 'playing') {
            this.update(isLowFrameRate);
        }
        
        this.render();
        
        requestAnimationFrame(() => this.gameLoop());
    }

    update(isLowFrameRate = false) {
        const currentTime = Date.now();
        
        // 更新炮台傷害為當前賭注
        if (this.cannon) {
            this.cannon.setPower(this.currentBet);
        }

        // 更新魚類管理器
        this.fishManager.update();
        const isGuest = typeof Net !== 'undefined' && Net.isGuest();
        if (!isGuest) this.updateFishTide();
        if (typeof FX !== 'undefined') FX.update();

        if (this.autoShoot) {
            this.updateAutoLaserMode(currentTime);
        }

        // 更新炮台
        this.cannon.update();
        
        // 自動閃電攻擊系統
        if (GAME_CONFIG.AUTO_LIGHTNING_MODE) {
            this.updateAutoLightning();
        }
        
        // 更新技能冷卻時間
        this.updateSkillCooldowns();
        
        // 更新道具持續時間
        this.updateItemDurations();
        
        // 更新連擊計時器
        this.updateComboTimer();
        
        // 檢查BOSS生成（多人模式由主機負責）
        if (!isGuest) this.checkBossSpawn();
        
        // 更新子彈
        this.updateBullets();
        
        // 在低幀率時跳過粒子和特效更新
        if (!isLowFrameRate) {
            // 更新粒子效果
            this.updateParticles();
            
            // 更新特效
            this.updateEffects();
        } else {
            // 低幀率時，清理部分粒子和特效
            if (this.particles.length > 20) {
                this.particles = this.particles.slice(-10);
            }
            if (this.effects.length > 10) {
                this.effects = this.effects.slice(-5);
            }
        }
        
        // 碰撞檢測
        this.handleCollisions();
        
        // 更新螢幕震動
        // this.updateScreenShake();
        
        // 檢查遊戲結束條件
        this.checkGameOver();
        
        // 更新UI
        this.updateUI();
    }

    updateBullets() {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            bullet.update();
            
            // 處理分裂子彈
            if (bullet.canSplit && !bullet.hasSplit && bullet.life < bullet.maxLife * 0.5) {
                const splitBullets = bullet.createSplitBullets();
                if (splitBullets) {
                    this.bullets.push(...splitBullets);
                }
            }
            
            // 移除過期的子彈
            if (bullet.shouldBeRemoved()) {
                this.bullets.splice(i, 1);
            }
        }
    }

    updateParticles() {
        // 限制粒子數量，避免性能問題
        if (this.particles.length > 100) {
            this.particles = this.particles.slice(-50); // 只保留最新的50個粒子
        }
        
        Utils.updateParticles(this.particles);
    }

    updateEffects() {
        // 限制特效數量
        if (this.effects.length > 50) {
            this.effects = this.effects.slice(-25); // 只保留最新的25個特效
        }
        
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const effect = this.effects[i];
            effect.update();
            
            if (effect.shouldRemove) {
                this.effects.splice(i, 1);
            }
        }
    }

    // 新增：更新技能冷卻時間
    updateSkillCooldowns() {
        const deltaTime = 16; // 假設60FPS，每幀約16ms
        
        Object.keys(this.skills).forEach(skillName => {
            const skill = this.skills[skillName];
            if (skill.cooldown > 0) {
                skill.cooldown = Math.max(0, skill.cooldown - deltaTime);
            }
            
            // 更新技能持續時間
            if (skill.active && skill.duration > 0) {
                skill.duration = Math.max(0, skill.duration - deltaTime);
                if (skill.duration === 0) {
                    skill.active = false;
                    // 結束特殊技能效果
                    if (skillName === 'freeze') {
                        this.fishManager.unfreezeAllFish();
                    }
                }
            }
        });
    }

    // 新增：更新道具持續時間
    updateItemDurations() {
        const deltaTime = 16; // 假設60FPS，每幀約16ms
        
        Object.keys(this.items).forEach(itemName => {
            const item = this.items[itemName];
            if (item.active && item.duration > 0) {
                item.duration = Math.max(0, item.duration - deltaTime);
                if (item.duration === 0) {
                    item.active = false;
                    // 重置道具效果
                    if (itemName === 'rapidFire') {
                        this.cannon.setRapidFire(false);
                        this.autoShootInterval = 120;
                    }
                }
            }
        });
    }

    // 新增：更新連擊計時器
    updateFishTide() {
        const tide = this.tide;
        if (!tide) return;
        const now = Date.now();
        if (!tide.phase) {
            if (now >= tide.next && !this.fishManager.hasActiveBoss()) this.startFishTide();
            return;
        }
        const elapsed = now - tide.start;
        if (tide.phase === 'warn' && elapsed > 1800) {
            tide.phase = 'sweep';
            tide.start = now;
            GameAssets.nextScene = SCENES[(tide.sceneIndex + 1) % SCENES.length];
            GameAssets.sweepX = this.canvas.width + 160;
            this.fishManager.fishes.forEach(f => { if (!f.isBoss) f.fleeing = true; });
            if (this.autoLaserTarget?.fleeing) this.autoLaserTarget = null;
            SFX.play('freeze', 0.5);
        } else if (tide.phase === 'sweep') {
            const p = Math.min(1, elapsed / 2600);
            GameAssets.sweepX = this.canvas.width + 160 - p * (this.canvas.width + 320);
            if (p >= 1) {
                tide.sceneIndex = (tide.sceneIndex + 1) % SCENES.length;
                GameAssets.setScene(SCENES[tide.sceneIndex]);
                GameAssets.nextScene = null;
                GameAssets.sweepX = null;
                tide.phase = 'school';
                tide.start = now;
                this.spawnTideFormation();
            }
        } else if (tide.phase === 'school' && elapsed > 22000) {
            tide.phase = null;
            tide.next = now + Utils.randomInt(80000, 110000);
            this.fishManager.spawnInterval = this.savedSpawnInterval || 70;
            this.fishManager.suspendBoss = false;
        }
    }

    startFishTide() {
        this.tide.phase = 'warn';
        this.tide.start = Date.now();
        this.savedSpawnInterval = this.fishManager.spawnInterval;
        this.fishManager.suspendBoss = true;
        this.fishManager.spawnInterval = 99999;
        FX.banner('tideBanner', 2000);
        SFX.play('boss', 0.4);
    }

    spawnTideFormation() {
        const W = this.canvas.width;
        const H = this.canvas.height;
        const add = (type, x, y, vx, vy = 0) => {
            const fish = new Fish(x, y, type);
            fish.tideFish = true;
            fish.vx = vx;
            fish.vy = vy;
            fish.angle = Utils.getAngle(0, 0, vx, vy);
            fish.animationTime = Math.random() * 6;
            this.fishManager.fishes.push(fish);
        };
        const pattern = Utils.randomInt(0, 1);
        if (pattern === 0) {
            // 三列魚陣由右往左，中間一列大魚
            for (let i = 0; i < 14; i++) {
                add(0, W + 60 + i * 70, H * 0.2, -1.6);
                add(1, W + 60 + i * 70, H * 0.68, -1.6);
            }
            for (let i = 0; i < 6; i++) add(i % 2 ? 3 : 7, W + 120 + i * 190, H * 0.44, -1.25);
        } else {
            // 兩個魚環包圍特殊魚，由左右兩側交錯游入
            const ring = (cx, cy, vx, centerType, ringType) => {
                add(centerType, cx, cy, vx);
                for (let i = 0; i < 12; i++) {
                    const a = i / 12 * Math.PI * 2;
                    add(ringType, cx + Math.cos(a) * 110, cy + Math.sin(a) * 110, vx);
                }
            };
            ring(W + 180, H * 0.3, -1.3, 8, 2);
            ring(-180, H * 0.66, 1.3, 9, 1);
        }
    }

    updateComboTimer() {
        if (this.comboTimer > 0) {
            this.comboTimer -= 16; // 假設60FPS
            if (this.comboTimer <= 0) {
                this.stats.combo = 0;
            }
        }
    }

    // 新增：檢查BOSS生成
    checkBossSpawn() {
        const now = Date.now();
        if (this.bossSystem.activeBoss && !this.fishManager.fishes.includes(this.bossSystem.activeBoss)) {
            this.bossSystem.activeBoss = null;
        }

        if (this.tide && this.tide.phase) return;
        if (now >= this.bossSystem.nextSpawnTime && !this.fishManager.hasActiveBoss()) {
            if (Math.random() > (GAME_CONFIG.BOSS_SYSTEM.SPAWN_CHANCE || 0.65)) {
                this.scheduleNextBossSpawn(12000);
                return;
            }
            this.spawnBoss();
        }
    }

    getNextBossSpawnTime(extraDelay = 0) {
        const config = GAME_CONFIG.BOSS_SYSTEM;
        const minDelay = config.MIN_SPAWN_INTERVAL || 30000;
        const maxDelay = config.MAX_SPAWN_INTERVAL || 90000;
        return Date.now() + extraDelay + Utils.randomInt(minDelay, maxDelay);
    }

    scheduleNextBossSpawn(extraDelay = 0) {
        this.bossSystem.nextSpawnTime = this.getNextBossSpawnTime(extraDelay);
    }

    handleCollisions() {
        const collisions = this.fishManager.checkBulletCollisions(this.bullets);
        
        collisions.forEach(({ bullet, fish }) => {
            const damage = bullet.getDamage();
            
            // 檢查幸運一擊道具
            let guaranteedKill = false;
            if (this.items.luckyShot.active && this.items.luckyShot.uses > 0) {
                guaranteedKill = true;
                this.items.luckyShot.uses--;
                if (this.items.luckyShot.uses <= 0) {
                    this.items.luckyShot.active = false;
                }
            }
            
            const hitResult = this.fishManager.hitFish(fish, damage, false, this.currentBet, guaranteedKill ? 3 : 1);
            
            if (hitResult.score > 0) {
                this.addScore(hitResult.score);
                this.gameStats.totalHits++;
                this.gameStats.currentCombo++;
                
                if (this.gameStats.currentCombo > this.gameStats.highestCombo) {
                    this.gameStats.highestCombo = this.gameStats.currentCombo;
                }
                
                // 如果魚類死亡，給予金幣獎勵
                if (hitResult.killed && hitResult.coins > 0) {
                    this.coins += hitResult.coins;
                    this.totalWinAmount += hitResult.coins;
                    this.showCoinReward(fish.x, fish.y, hitResult.coins);
                    this.handleFishCaught(fish, hitResult.score, hitResult.coins, {
                        alreadyRemoved: true,
                        scoreAlreadyAdded: true,
                        coinsAlreadyAdded: true
                    });
                }
                
                // 連擊獎勵
                if (this.gameStats.currentCombo > 5) {
                    const comboBonus = Math.floor(this.gameStats.currentCombo / 5) * 10;
                    this.addScore(comboBonus);
                    this.showComboEffect(fish.x, fish.y, this.gameStats.currentCombo);
                }
                
                // 創建粒子效果
                const hitParticles = Utils.createParticles(fish.x, fish.y, 10, fish.color);
                this.particles.push(...hitParticles);
                
                // 螢幕震動
                // this.addScreenShake(5);
                
                // *** 範圍傷害系統 ***
                this.handleAreaDamage(bullet, fish, damage);
                
                // *** 新增：觸發連鎖反應 ***
                if (hitResult.killed) {
                    this.triggerChainReaction(fish, damage);
                }
                
            } else {
                // 未能擊殺，重置連擊
                this.gameStats.currentCombo = 0;
            }
        });
    }

    // 新增：處理範圍傷害
    handleAreaDamage(bullet, primaryTarget, primaryDamage) {
        // 根據炮台等級決定範圍傷害半徑 - 大幅增加範圍
        const aoeDamageRadius = 80 + bullet.cannonLevel * 25; // 基礎80像素，每級+25像素
        const aoeDamageMultiplier = 0.7 + bullet.cannonLevel * 0.15; // 範圍傷害為主傷害的70%起，每級+15%
        
        // 獲取範圍內的魚類
        const nearbyFishes = this.fishManager.getFishesInRange(
            primaryTarget.x, 
            primaryTarget.y, 
            aoeDamageRadius
        );
        
        // 對範圍內的其他魚類造成傷害
        let totalAoeScore = 0;
        let totalAoeCoins = 0;
        let aoeKillCount = 0;
        
        nearbyFishes.forEach(fish => {
            // 跳過主要目標（已經處理過了）
            if (fish === primaryTarget) return;
            
            // 計算距離衰減
            const distance = Utils.getDistance(primaryTarget.x, primaryTarget.y, fish.x, fish.y);
            const distanceRatio = 1 - (distance / aoeDamageRadius); // 距離越近傷害越高
            const aoeDamage = Math.max(1, Math.floor(primaryDamage * aoeDamageMultiplier * distanceRatio));
            
            // 對魚類造成範圍傷害
            const aoeResult = this.fishManager.hitFish(fish, aoeDamage);
            
            if (aoeResult.score > 0) {
                totalAoeScore += aoeResult.score;
                this.gameStats.totalHits++;
                
                // 如果魚類死亡，給予金幣獎勵
                if (aoeResult.killed && aoeResult.coins > 0) {
                    totalAoeCoins += aoeResult.coins;
                    aoeKillCount++;
                    this.showCoinReward(fish.x, fish.y, aoeResult.coins);
                }
                
                // 創建範圍傷害粒子效果
                const aoeParticles = Utils.createParticles(fish.x, fish.y, 5, '#FFD700');
                this.particles.push(...aoeParticles);
                
                // 顯示範圍傷害數字
                this.showAreaDamage(fish.x, fish.y, aoeDamage);
            }
        });
        
        // 添加範圍傷害的分數和金幣
        if (totalAoeScore > 0) {
            this.addScore(totalAoeScore);
            this.coins += totalAoeCoins;
        }
        
        // 創建範圍傷害視覺效果
        if (nearbyFishes.length > 1) { // 至少影響到1個其他魚類
            this.createAreaDamageEffect(primaryTarget.x, primaryTarget.y, aoeDamageRadius);
            
            // 根據影響的魚類數量增加震動
            // this.addScreenShake(Math.min(nearbyFishes.length * 2, 15));
        }
    }

    // 新增：顯示範圍傷害數字
    showAreaDamage(x, y, damage) {
        const damageEffect = {
            x: x + Utils.random(-10, 10),
            y: y + Utils.random(-10, 10),
            damage: damage,
            life: 1,
            decay: 0.02,
            vx: Utils.random(-1, 1),
            vy: -2,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                this.x += this.vx;
                this.y += this.vy;
                this.vy *= 0.98; // 減速
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                ctx.save();
                ctx.globalAlpha = this.life;
                ctx.fillStyle = '#FFD700'; // 金色表示範圍傷害
                ctx.strokeStyle = '#FF8C00';
                ctx.lineWidth = 2;
                ctx.font = 'bold 14px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                
                const text = `-${damage}`;
                ctx.strokeText(text, this.x, this.y);
                ctx.fillText(text, this.x, this.y);
                
                ctx.restore();
            }
        };
        
        this.effects.push(damageEffect);
    }

    // 新增：創建範圍傷害視覺效果
    createAreaDamageEffect(x, y, radius) {
        const aoeEffect = {
            x: x,
            y: y,
            radius: 0,
            maxRadius: radius,
            life: 1,
            decay: 0.05,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                this.radius = this.maxRadius * (1 - this.life);
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                ctx.save();
                ctx.globalAlpha = this.life * 0.3;
                ctx.strokeStyle = '#FFD700';
                ctx.lineWidth = 3;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.stroke();
                
                // 內圈效果
                ctx.globalAlpha = this.life * 0.1;
                ctx.fillStyle = '#FFD700';
                ctx.fill();
                
                ctx.restore();
            }
        };
        
        this.effects.push(aoeEffect);
    }

    // 新增：處理雷電範圍傷害
    handleLightningAreaDamage(primaryTarget, primaryDamage) {
        // 雷電範圍傷害比普通子彈更大更強 - 大幅增加範圍
        const lightningRadius = 120 + this.cannon.level * 30; // 基礎120像素，每級+30像素
        const lightningDamageMultiplier = 0.8 + this.cannon.level * 0.2; // 範圍傷害為主傷害的80%起，每級+20%
        
        // 獲取範圍內的魚類
        const nearbyFishes = this.fishManager.getFishesInRange(
            primaryTarget.x, 
            primaryTarget.y, 
            lightningRadius
        );
        
        // 對範圍內的其他魚類造成雷電傷害
        let totalLightningScore = 0;
        let totalLightningCoins = 0;
        let lightningKillCount = 0;
        
        nearbyFishes.forEach(fish => {
            // 跳過主要目標（已經處理過了）
            if (fish === primaryTarget) return;
            
            // 計算距離衰減
            const distance = Utils.getDistance(primaryTarget.x, primaryTarget.y, fish.x, fish.y);
            const distanceRatio = Math.max(0.3, 1 - (distance / lightningRadius)); // 最低30%傷害
            const lightningDamage = Math.max(1, Math.floor(primaryDamage * lightningDamageMultiplier * distanceRatio));
            
            // 對魚類造成雷電範圍傷害
            const lightningResult = this.fishManager.hitFish(fish, lightningDamage);
            
            if (lightningResult.score > 0) {
                totalLightningScore += lightningResult.score;
                this.gameStats.totalHits++;
                
                // 如果魚類死亡，給予金幣獎勵
                if (lightningResult.killed && lightningResult.coins > 0) {
                    totalLightningCoins += lightningResult.coins;
                    lightningKillCount++;
                    this.showCoinReward(fish.x, fish.y, lightningResult.coins);
                }
                
                // 創建雷電傷害粒子效果
                const lightningParticles = Utils.createParticles(fish.x, fish.y, 8, '#87CEEB');
                this.particles.push(...lightningParticles);
                
                // 顯示雷電範圍傷害數字
                this.showLightningAreaDamage(fish.x, fish.y, lightningDamage);
                
                // 創建小型雷電效果
                this.createMiniLightningEffect(fish.x, fish.y);
            }
        });
        
        // 添加雷電範圍傷害的分數和金幣
        if (totalLightningScore > 0) {
            this.addScore(totalLightningScore);
            this.coins += totalLightningCoins;
            this.totalWinAmount += totalLightningCoins;
        }
        
        // 創建雷電範圍傷害視覺效果
        if (nearbyFishes.length > 1) { // 至少影響到1個其他魚類
            this.createLightningAreaEffect(primaryTarget.x, primaryTarget.y, lightningRadius);
            
            // 根據影響的魚類數量增加震動
            // this.addScreenShake(Math.min(nearbyFishes.length * 3, 20));
        }
    }

    // 新增：顯示雷電範圍傷害數字
    showLightningAreaDamage(x, y, damage) {
        const damageEffect = {
            x: x + Utils.random(-15, 15),
            y: y + Utils.random(-15, 15),
            damage: damage,
            life: 1,
            decay: 0.02,
            vx: Utils.random(-1.5, 1.5),
            vy: -2.5,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                this.x += this.vx;
                this.y += this.vy;
                this.vy *= 0.98; // 減速
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                ctx.save();
                ctx.globalAlpha = this.life;
                ctx.fillStyle = '#87CEEB'; // 淺藍色表示雷電範圍傷害
                ctx.strokeStyle = '#00BFFF';
                ctx.lineWidth = 2;
                ctx.font = 'bold 16px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                
                const text = `⚡${damage}`;
                ctx.strokeText(text, this.x, this.y);
                ctx.fillText(text, this.x, this.y);
                
                ctx.restore();
            }
        };
        
        this.effects.push(damageEffect);
    }

    // 新增：創建雷電範圍效果
    createLightningAreaEffect(x, y, radius) {
        const lightningAreaEffect = {
            x: x,
            y: y,
            radius: 0,
            maxRadius: radius,
            life: 1,
            decay: 0.04,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                this.radius = this.maxRadius * (1 - this.life);
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                ctx.save();
                
                // 外圈雷電效果
                ctx.globalAlpha = this.life * 0.4;
                ctx.strokeStyle = '#00FFFF';
                ctx.lineWidth = 4;
                ctx.setLineDash([8, 4]);
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.stroke();
                
                // 內圈閃電效果
                ctx.globalAlpha = this.life * 0.2;
                ctx.fillStyle = '#87CEEB';
                ctx.fill();
                
                // 雷電閃爍效果
                if (Math.random() < 0.3) {
                    ctx.globalAlpha = this.life * 0.6;
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([]);
                    
                    // 繪製隨機雷電線條
                    for (let i = 0; i < 5; i++) {
                        const angle = Math.random() * Math.PI * 2;
                        const startRadius = this.radius * 0.3;
                        const endRadius = this.radius * 0.9;
                        
                        const startX = this.x + Math.cos(angle) * startRadius;
                        const startY = this.y + Math.sin(angle) * startRadius;
                        const endX = this.x + Math.cos(angle) * endRadius;
                        const endY = this.y + Math.sin(angle) * endRadius;
                        
                        ctx.beginPath();
                        ctx.moveTo(startX, startY);
                        ctx.lineTo(endX, endY);
                        ctx.stroke();
                    }
                }
                
                ctx.restore();
            }
        };
        
        this.effects.push(lightningAreaEffect);
    }

    // 新增：創建小型雷電效果
    createMiniLightningEffect(x, y) {
        const miniLightning = {
            x: x,
            y: y,
            life: 1,
            decay: 0.08,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                if (Math.random() < 0.5) return; // 閃爍效果
                
                ctx.save();
                ctx.globalAlpha = this.life;
                ctx.strokeStyle = '#00FFFF';
                ctx.lineWidth = 3;
                ctx.lineCap = 'round';
                
                // 繪製小型雷電
                ctx.beginPath();
                ctx.moveTo(this.x - 10, this.y - 10);
                ctx.lineTo(this.x + 5, this.y);
                ctx.lineTo(this.x - 5, this.y + 5);
                ctx.lineTo(this.x + 10, this.y + 10);
                ctx.stroke();
                
                ctx.restore();
            }
        };
        
        this.effects.push(miniLightning);
    }

    // 新增：觸發連鎖反應的方法
    triggerChainReaction(originFish, originalDamage) {
        // 檢查是否有太多連鎖正在進行，避免性能問題
        if (this.activeChainCount > 5) return;
        
        // 根據炮台等級決定是否觸發連鎖 - 降低觸發率減少卡頓
        const chainChance = Math.min(0.2 + this.cannon.level * 0.15, 0.7); // 20%起始，每級+15%，最高70%
        
        if (Math.random() > chainChance) return; // 機率觸發
        
        this.activeChainCount = (this.activeChainCount || 0) + 1;
        
        // 延遲觸發連鎖，讓主要擊殺動畫先播放
        setTimeout(() => {
            const chainTargets = originFish.triggerChainReaction(
                originalDamage, 
                0, 
                [], 
                this.fishManager.fishes
            );
            
            // 處理連鎖目標
            let totalChainScore = 0;
            chainTargets.forEach(({ fish, damage, chainCount }) => {
                const chainScore = fish.score * Math.pow(0.5, chainCount); // 連鎖分數遞減
                totalChainScore += chainScore;
                
                // 顯示連鎖分數
                setTimeout(() => {
                    Utils.createScoreFloat(fish.x, fish.y, Math.floor(chainScore));
                    this.showChainEffect(fish.x, fish.y, chainCount + 1);
                }, chainCount * 100);
            });
            
            if (totalChainScore > 0) {
                this.addScore(Math.floor(totalChainScore));
                this.gameStats.totalHits += chainTargets.length;
                
                // 連鎖獎勵額外震動
                // this.addScreenShake(chainTargets.length * 2);
                
                // 高級連鎖時觸發全螢幕閃電效果
                if (chainTargets.length >= 8) {
                    this.createScreenLightning();
                }
                
                // 播放連鎖音效
                Utils.playSound('chainReaction');
            }
            
            // 連鎖完成，減少活躍計數
            setTimeout(() => {
                this.activeChainCount = Math.max(0, (this.activeChainCount || 0) - 1);
            }, 1000);
        }, 200);
    }

    // 新增：顯示連鎖效果
    showChainEffect(x, y, chainLevel) {
        const effect = {
            x: x,
            y: y,
            chainLevel: chainLevel,
            life: 1,
            decay: 0.03,
            scale: 0,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                this.scale = Math.sin(this.life * Math.PI) * (1 + this.chainLevel * 0.3);
                this.y -= 0.5;
                if (this.life <= 0) {
                    this.shouldRemove = true;
                }
            },
            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.scale(this.scale, this.scale);
                ctx.globalAlpha = this.life;
                
                // 連鎖等級顏色 - 更多顏色層次
                const colors = ['#00FFFF', '#FF00FF', '#FFFF00', '#FF6600', '#FF0066', '#00FF00', '#FFFFFF', '#FFD700'];
                ctx.fillStyle = colors[Math.min(this.chainLevel - 1, colors.length - 1)] || '#00FFFF';
                
                ctx.font = 'bold 16px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                
                // 繪製連鎖標識
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 3;
                ctx.strokeText(`⚡x${this.chainLevel}`, 0, 0);
                ctx.fillText(`⚡x${this.chainLevel}`, 0, 0);
                
                ctx.restore();
            }
        };
        
        this.effects.push(effect);
    }

    // 新增：更新自動閃電攻擊
    updateAutoLightning() {
        this.autoLightningTimer++;
        
        if (GAME_CONFIG.CONTINUOUS_LIGHTNING) {
            // 連續電擊模式
            this.updateContinuousLightning();
        } else {
            // 原始間隔攻擊模式
            if (this.autoLightningTimer >= GAME_CONFIG.LIGHTNING_FIRE_RATE) {
                this.autoLightningTimer = 0;
                this.executeAutoLightningAttack();
            }
        }
    }

    // 新增：連續電擊更新邏輯
    updateContinuousLightning() {
        // 每隔幾幀執行一次連續電擊
        if (this.autoLightningTimer >= GAME_CONFIG.LIGHTNING_FIRE_RATE) {
            this.autoLightningTimer = 0;
            this.executeContinuousLightning();
        }
        
        // 更新正在進行的連續電擊
        this.updateActiveContinuousTargets();
    }

    // 新增：執行連續電擊
    executeContinuousLightning() {
        // 檢查是否有足夠金幣進行攻擊
        if (this.coins < this.currentBet) {
            // 金幣不足，清除所有連續電擊目標
            this.continuousTargets.forEach((lightningData, targetId) => {
                if (lightningData.indicator) {
                    Utils.removeElement(lightningData.indicator);
                }
            });
            this.continuousTargets.clear();
            return;
        }
        
        const fishes = this.fishManager.fishes.filter(fish => !fish.isDead);
        if (fishes.length === 0) return;
        
        // 鎖定目標模式：只有在沒有目標或當前目標死亡時才選擇新目標
        if (GAME_CONFIG.LOCK_TARGET_UNTIL_DEAD) {
            // 如果沒有任何目標，選擇一個新目標
            if (this.continuousTargets.size === 0) {
                // 優先選擇高分魚類
                const target = fishes.sort((a, b) => b.score - a.score)[0];
                this.startContinuousLightning(target);
            }
        } else {
            // 原來的邏輯：可以同時攻擊多個目標
            if (this.continuousTargets.size < GAME_CONFIG.MAX_CONTINUOUS_TARGETS) {
                const availableFishes = fishes.filter(fish => !this.continuousTargets.has(fish.id));
                
                if (availableFishes.length > 0) {
                    const target = availableFishes.sort((a, b) => b.score - a.score)[0];
                    this.startContinuousLightning(target);
                }
            }
        }
    }

    // 新增：開始對目標進行連續電擊
    startContinuousLightning(target) {
        if (this.continuousTargets.has(target.id)) return;
        
        const lightningData = {
            target: target,
            startTime: Date.now(),
            lastStrike: 0,
            strikeCount: 0,
            indicator: null
        };
        
        // 創建目標指示器
        lightningData.indicator = this.createTargetIndicator(target);
        
        this.continuousTargets.set(target.id, lightningData);
        console.log(`開始連續電擊目標: ${target.type} (ID: ${target.id})`);
    }

    // 新增：創建目標指示器
    createTargetIndicator(target) {
        const indicator = Utils.createElement('div', 'continuous-target-indicator');
        indicator.style.left = (target.x - 20) + 'px';
        indicator.style.top = (target.y - 20) + 'px';
        document.getElementById('gameArea').appendChild(indicator);
        return indicator;
    }

    // 新增：更新活躍的連續電擊目標
    updateActiveContinuousTargets() {
        const currentTime = Date.now();
        const toRemove = [];
        
        this.continuousTargets.forEach((lightningData, targetId) => {
            const target = lightningData.target;
            
            // 如果目標已死亡，停止電擊
            if (target.isDead) {
                toRemove.push(targetId);
                return;
            }
            
            // 更新指示器位置
            if (lightningData.indicator) {
                lightningData.indicator.style.left = (target.x - 20) + 'px';
                lightningData.indicator.style.top = (target.y - 20) + 'px';
            }
            
            // 檢查是否應該發出下一次電擊 - 更頻繁的電擊
            if (currentTime - lightningData.lastStrike >= GAME_CONFIG.LIGHTNING_DURATION) {
                this.strikeContinuousTarget(lightningData);
                lightningData.lastStrike = currentTime;
                lightningData.strikeCount++;
            }
            
            // 如果電擊持續太久，停止電擊（防止無限電擊）
            if (currentTime - lightningData.startTime > 10000) { // 10秒後停止
                toRemove.push(targetId);
            }
        });
        
        // 移除已完成的電擊目標
        toRemove.forEach(targetId => {
            const lightningData = this.continuousTargets.get(targetId);
            if (lightningData && lightningData.indicator) {
                Utils.removeElement(lightningData.indicator);
            }
            this.continuousTargets.delete(targetId);
        });
    }

    // 新增：對連續電擊目標發出電擊
    strikeContinuousTarget(lightningData) {
        const target = lightningData.target;
        const cannonX = this.cannon.x;
        const cannonY = this.cannon.y;
        
        // 檢查是否有足夠金幣進行攻擊
        if (this.coins < this.currentBet) {
            // 金幣不足，停止攻擊
            this.showInsufficientCoins();
            return;
        }
        
        // 消耗賭注（金幣）
        this.coins -= this.currentBet;
        this.totalBetAmount += this.currentBet;
        
        // 創建連續閃電效果
        const lightningEffect = Utils.createChainLightning(cannonX, cannonY, target.x, target.y, 0.8, 0, true);
        this.activeLightningEffects.add(lightningEffect);
        
        // 延遲移除效果引用
        setTimeout(() => {
            this.activeLightningEffects.delete(lightningEffect);
        }, GAME_CONFIG.LIGHTNING_DURATION);
        
        // 造成持續傷害 - 使用賭注的一部分作為傷害值
        setTimeout(() => {
            if (!target.isDead) {
                const damage = Math.max(1, this.currentBet); // 連續閃電傷害等於賭注
                const hitResult = this.fishManager.hitFish(target, damage);
                
                if (hitResult.score > 0) {
                    this.addScore(hitResult.score);
                    this.gameStats.totalHits++;
                    this.gameStats.currentCombo++;
                    
                    // 如果魚類死亡，給予金幣獎勵
                    if (hitResult.killed && hitResult.coins > 0) {
                        this.coins += hitResult.coins;
                        this.totalWinAmount += hitResult.coins;
                        this.showCoinReward(target.x, target.y - 20, hitResult.coins);
                    }
                    
                    // *** 雷電範圍傷害效果 ***
                    this.handleLightningAreaDamage(target, damage);
                    
                    // 創建持續電擊粒子效果
                    const hitParticles = Utils.createParticles(target.x, target.y, 8, '#00FFFF');
                    this.particles.push(...hitParticles);
                    
                    // 顯示電擊傷害數字
                    this.showLightningDamage(target.x, target.y, Math.floor(damage));
                    
                    // 增強震動效果
                    // this.addScreenShake(6);
                    
                    // 如果目標死亡，立即停止對其電擊並清理指示器
                    if (target.isDead) {
                        const lightningData = this.continuousTargets.get(target.id);
                        if (lightningData && lightningData.indicator) {
                            Utils.removeElement(lightningData.indicator);
                        }
                        this.continuousTargets.delete(target.id);
                    }
                }
            }
        }, 10); // 極短延遲讓電擊幾乎即時
    }

    // 新增：執行自動閃電攻擊
    executeAutoLightningAttack() {
        const fishes = this.fishManager.fishes;
        if (fishes.length === 0) return;
        
        // 選擇多個目標
        const targets = this.selectLightningTargets(fishes, GAME_CONFIG.LIGHTNING_TARGET_COUNT);
        
        targets.forEach((target, index) => {
            setTimeout(() => {
                this.fireLightningAtTarget(target);
            }, index * 100); // 錯開攻擊時間
        });
    }

    // 新增：選擇閃電攻擊目標
    selectLightningTargets(fishes, count) {
        // 優先攻擊高分魚類，但排除螢幕外的魚
        const sortedFishes = fishes.filter(fish => !fish.isDead && !this.fishManager.isFishOutOfScreen(fish))
            .sort((a, b) => b.score - a.score);
        
        return sortedFishes.slice(0, count);
    }

    // 新增：對目標發射閃電
    fireLightningAtTarget(target) {
        if (target.isDead) return;
        
        const cannonX = this.cannon.x;
        const cannonY = this.cannon.y;
        
        // 創建直擊閃電
        Utils.createChainLightning(cannonX, cannonY, target.x, target.y, 1, 0);
        
        // 直接造成傷害
        setTimeout(() => {
            if (!target.isDead) {
                const damage = Math.max(1, this.currentBet); // 閃電傷害等於賭注
                const hitResult = this.fishManager.hitFish(target, damage);
                
                if (hitResult.score > 0) {
                    this.addScore(hitResult.score);
                    this.gameStats.totalHits++;
                    this.gameStats.currentCombo++;
                    
                    // 如果魚類死亡，給予金幣獎勵
                    if (hitResult.killed && hitResult.coins > 0) {
                        this.coins += hitResult.coins;
                        this.showCoinReward(target.x, target.y, hitResult.coins);
                    }
                    
                    // *** 雷電範圍傷害效果 ***
                    this.handleLightningAreaDamage(target, damage);
                    
                    // 觸發連鎖反應
                    if (hitResult.killed) {
                        this.triggerChainReaction(target, damage);
                    }
                    
                    // 創建強化的雷電爆炸效果
                    const hitParticles = Utils.createParticles(target.x, target.y, 20, '#00FFFF');
                    this.particles.push(...hitParticles);
                    
                    // 顯示雷電傷害數字
                    this.showLightningDamage(target.x, target.y, Math.floor(damage));
                    
                    // 增強螢幕震動
                    // this.addScreenShake(12);
                }
            }
        }, 150); // 延遲造成傷害，讓閃電特效先顯示
    }

    // 新增：處理閃電攻擊事件
    handleLightningAttack(detail) {
        // 這個方法處理手動觸發的閃電攻擊
        const targetX = detail.targetX;
        const targetY = detail.targetY;
        
        // 找到最近的魚作為目標
        const closestFish = this.fishManager.getClosestFish(targetX, targetY);
        
        if (closestFish) {
            this.fireLightningAtTarget(closestFish);
        }
    }

    // 新增：創建全螢幕閃電效果
    createScreenLightning() {
        const lightning = Utils.createElement('div', 'screen-lightning');
        lightning.style.position = 'absolute';
        lightning.style.top = '0';
        lightning.style.left = '0';
        lightning.style.width = '100%';
        lightning.style.height = '100%';
        lightning.style.background = `
            linear-gradient(45deg, transparent 45%, rgba(0,255,255,0.3) 50%, transparent 55%),
            linear-gradient(-45deg, transparent 45%, rgba(255,255,255,0.2) 50%, transparent 55%),
            radial-gradient(circle at 50% 50%, rgba(0,255,255,0.1) 0%, transparent 70%)
        `;
        lightning.style.pointerEvents = 'none';
        lightning.style.zIndex = '90';
        lightning.style.mixBlendMode = 'screen';
        
        document.getElementById('gameArea').appendChild(lightning);
        
        // 閃爍效果
        let flashes = 0;
        const flashInterval = setInterval(() => {
            lightning.style.opacity = lightning.style.opacity === '0' ? '1' : '0';
            flashes++;
            if (flashes >= 6) {
                clearInterval(flashInterval);
                Utils.removeElement(lightning);
            }
        }, 50);
    }

    updateScreenShake() {
        // 視野晃動效果已停用
        // if (this.shakeIntensity > 0) {
        //     this.shakeIntensity *= this.shakeDecay;
        //     if (this.shakeIntensity < 0.1) {
        //         this.shakeIntensity = 0;
        //     }
        // }
    }

    checkGameOver() {
        if (this.coins < GAME_CONFIG.BET_SYSTEM.MIN_BET && this.bullets.length === 0) {
            this.gameOver();
        }
    }

    render() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.save();
        if (typeof FX !== 'undefined' && FX.shake > 0.5) {
            ctx.translate((Math.random() - 0.5) * FX.shake, (Math.random() - 0.5) * FX.shake);
        }

        this.drawOceanBackground();
        this.fishManager.draw(ctx);
        if (typeof FX !== 'undefined') {
            FX.drawDying(ctx);
            if (this.autoShoot && this.isLaserTargetValid(this.autoLaserTarget) && this.fishManager.fishes.includes(this.autoLaserTarget)) FX.drawLock(ctx, this.autoLaserTarget);
        }
        this.bullets.forEach(bullet => bullet.draw(ctx));
        Utils.drawParticles(ctx, this.particles);
        this.effects.forEach(effect => effect.draw(ctx));
        if (typeof Net !== 'undefined') Net.drawPeers(ctx);
        this.cannon.draw(ctx);
        ctx.restore();

        if (typeof FX !== 'undefined') FX.drawOverlay(ctx);

        if (this.keys['KeyI']) {
            this.drawDebugInfo();
        }
    }

    drawOceanBackground() {
        if (typeof GameAssets !== 'undefined' && GameAssets.drawBackground(this.ctx, this.canvas)) return;
        this.ctx.fillStyle = '#05305f';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    drawBubbles() {
        const time = Date.now() * 0.001;
        for (let i = 0; i < 20; i++) {
            const x = (i * 50 + Math.sin(time + i) * 20) % this.canvas.width;
            const y = (this.canvas.height - i * 30 + Math.sin(time * 2 + i) * 10) % this.canvas.height;
            const size = 2 + Math.sin(time * 3 + i) * 2;
            
            this.ctx.save();
            this.ctx.globalAlpha = 0.3;
            this.ctx.fillStyle = '#87CEEB';
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        }
    }

    drawSeaweedAndCoral() {
        this.ctx.lineCap = 'round';
        const time = Date.now() * 0.001;
        
        for (let i = 0; i < 9; i++) {
            const x = 45 + i * 112;
            const height = 42 + (i % 4) * 15;
            const waveOffset = time + i * 0.7;
            
            this.ctx.strokeStyle = i % 3 === 0 ? '#19B36A' : '#0F8E70';
            this.ctx.lineWidth = 3 + (i % 2);
            this.ctx.beginPath();
            this.ctx.moveTo(x, this.canvas.height);
            
            for (let j = 0; j < height; j += 5) {
                const waveX = x + Math.sin(waveOffset + j * 0.08) * (j * 0.08);
                const y = this.canvas.height - j;
                this.ctx.lineTo(waveX, y);
            }
            
            this.ctx.stroke();
        }

        const coralClusters = [
            { x: 120, color: '#FF6F91' },
            { x: 850, color: '#FFB347' },
            { x: 930, color: '#B388FF' }
        ];

        coralClusters.forEach((coral, index) => {
            this.ctx.strokeStyle = coral.color;
            this.ctx.lineWidth = 4;
            const baseY = this.canvas.height - 14;
            for (let branch = 0; branch < 4; branch++) {
                const offset = branch * 9 - 14;
                this.ctx.beginPath();
                this.ctx.moveTo(coral.x + offset, baseY);
                this.ctx.quadraticCurveTo(coral.x + offset + 8, baseY - 18 - branch * 4, coral.x + offset + 2, baseY - 34 - branch * 5);
                this.ctx.stroke();
            }
            this.ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            this.ctx.beginPath();
            this.ctx.arc(coral.x + 26, baseY - 12 - index * 4, 9, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }

    drawUIOverlay() {
    }

    drawDebugInfo() {
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        this.ctx.fillRect(10, 10, 200, 150);
        
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '12px monospace';
        this.ctx.textAlign = 'left';
        
        const stats = this.fishManager.getStats();
        const debugInfo = [
            `FPS: ${this.fps}`,
            `魚類數量: ${stats.aliveFishCount}`,
            `子彈數量: ${this.bullets.length}`,
            `粒子數量: ${this.particles.length}`,
            `難度等級: ${stats.difficultyLevel}`,
            `總生成魚: ${stats.totalFishSpawned}`,
            `總擊殺: ${stats.totalFishKilled}`,
            `準確率: ${this.gameStats.accuracy.toFixed(1)}%`,
            `最高連擊: ${this.gameStats.highestCombo}`,
            `當前連擊: ${this.gameStats.currentCombo}`
        ];
        
        debugInfo.forEach((info, index) => {
            this.ctx.fillText(info, 15, 25 + index * 15);
        });
    }

    // 事件處理
    toCanvasPoint(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (clientX - rect.left) * (this.canvas.width / rect.width),
            y: (clientY - rect.top) * (this.canvas.height / rect.height)
        };
    }

    handleMouseMove(e) {
        const point = this.toCanvasPoint(e.clientX, e.clientY);
        this.mouse.x = point.x;
        this.mouse.y = point.y;
        
        if (this.gameState === 'playing') {
            this.cannon.setTarget(this.mouse.x, this.mouse.y);
        }
    }

    handleMouseDown(e) {
        this.mouse.isDown = true;
    }

    handleMouseUp(e) {
        this.mouse.isDown = false;
    }

    handleClick(e) {
        if (this.gameState === 'playing' && !this.isPaused) {
            this.fire();
        }
    }

    handleTouchStart(e) {
        e.preventDefault();
        const touch = e.touches[0];
        const point = this.toCanvasPoint(touch.clientX, touch.clientY);
        this.mouse.x = point.x;
        this.mouse.y = point.y;
        this.mouse.isDown = true;
        
        if (this.gameState === 'playing' && !this.isPaused) {
            this.cannon.setTarget(this.mouse.x, this.mouse.y);
            this.fire();
        }
    }

    handleTouchMove(e) {
        e.preventDefault();
        const touch = e.touches[0];
        const point = this.toCanvasPoint(touch.clientX, touch.clientY);
        this.mouse.x = point.x;
        this.mouse.y = point.y;
        
        if (this.gameState === 'playing') {
            this.cannon.setTarget(this.mouse.x, this.mouse.y);
        }
    }

    handleTouchEnd(e) {
        e.preventDefault();
        this.mouse.isDown = false;
    }

    handleKeyDown(e) {
        this.keys[e.code] = true;
        
        switch (e.code) {
            case 'Space':
                e.preventDefault();
                if (this.gameState === 'playing' && !this.isPaused) {
                    this.fire();
                }
                break;
            case 'KeyP':
                this.togglePause();
                break;
            case 'KeyR':
                if (this.gameState === 'gameOver') {
                    this.restart();
                }
                break;
            case 'KeyU':
                this.upgradeCannon();
                break;
            case 'KeyA':
                this.toggleAutoAim();
                break;
        }
    }

    handleKeyUp(e) {
        this.keys[e.code] = false;
    }

    // 遊戲操作
    fire(options = {}) {
        if (this.cannon.canFire()) {
            const target = options.target || this.acquireLaserTarget(options.auto ? 'auto' : 'manual');
            if (!this.isLaserTargetValid(target)) {
                if (options.target === this.autoLaserTarget) {
                    this.autoLaserTarget = null;
                }
                if (!options.silentNoTarget) {
                    this.showMessage('沒有可鎖定目標', 900);
                }
                return false;
            }

            // 檢查是否有足夠金幣
            if (this.coins < this.currentBet) {
                this.showInsufficientCoins();
                return false;
            }
            
            // 扣除賭注金額
            this.coins -= this.currentBet;
            this.totalBetAmount += this.currentBet;
            this.jackpot.amount += Math.max(1, Math.floor(this.currentBet * GAME_CONFIG.JACKPOT_SYSTEM.ACCUMULATION_RATE));
            console.log(`射擊扣除 ${this.currentBet} 金幣，剩餘 ${this.coins} 金幣`);
            
            const muzzle = this.cannon.fireLaser(target.x, target.y);
            if (muzzle) {
                this.gameStats.totalShots++;
                this.fireLockOnLaser(muzzle, target, options.auto ? 'auto' : 'manual');
                this.gameStats.accuracy = (this.gameStats.totalHits / this.gameStats.totalShots) * 100;
            }
            return !!muzzle;
        }
        return false;
    }

    updateAutoLaserMode(currentTime) {
        if (this.coins < this.currentBet) {
            this.autoShoot = false;
            this.autoLaserTarget = null;
            this.updateAutoShootButton();
            this.showInsufficientCoins();
            return;
        }

        if (!this.isLaserTargetValid(this.autoLaserTarget)) {
            this.autoLaserTarget = this.acquireLaserTarget('auto');
        }

        const target = this.autoLaserTarget;
        if (!target) {
            return;
        }

        const predicted = this.getPredictedFishPoint(target, 14);
        this.cannon.setTarget(predicted.x, predicted.y);

        if (currentTime - this.lastAutoShoot >= this.autoShootInterval && this.cannon.canFire()) {
            const fired = this.fire({
                target,
                auto: true,
                silentNoTarget: true
            });
            if (fired) {
                this.lastAutoShoot = currentTime;
            }
        }
    }

    getPredictedFishPoint(fish, frames = 10) {
        const padding = this.getLaserTargetPadding(fish);
        return {
            x: Utils.clamp(fish.x + fish.vx * frames, padding, this.canvas.width - padding),
            y: Utils.clamp(fish.y + fish.vy * frames, padding, this.canvas.height - padding)
        };
    }

    getLaserTargetPadding(fish) {
        const radius = fish?.radius || 0;
        if (fish?.isBoss) {
            return Math.ceil(Math.min(90, Math.max(44, radius * 0.38)));
        }
        const spriteScale = fish?.type >= 8 ? 1.65 : fish?.type >= 3 ? 1.5 : 1.42;
        return Math.ceil(radius * spriteScale + 10);
    }

    isFishInsideLaserView(fish) {
        if (!fish || fish.isDead) return false;
        const padding = this.getLaserTargetPadding(fish);
        return (
            fish.x - padding >= 0 &&
            fish.x + padding <= this.canvas.width &&
            fish.y - padding >= 0 &&
            fish.y + padding <= this.canvas.height
        );
    }

    isLaserTargetValid(fish) {
        return !!fish && !fish.isDead && !fish.fleeing && this.isFishInsideLaserView(fish);
    }

    acquireLaserTarget(mode = 'manual') {
        const fishes = this.fishManager.fishes.filter(fish => (
            this.isLaserTargetValid(fish)
        ));
        if (fishes.length === 0) return null;

        const aimX = mode === 'auto' ? this.cannon.x : (this.mouse.x || this.cannon.targetX || this.cannon.x);
        const aimY = mode === 'auto' ? this.cannon.y : (this.mouse.y || this.cannon.targetY || this.cannon.y);

        return fishes
            .map(fish => {
                const aimDistance = Utils.getDistance(aimX, aimY, fish.x, fish.y);
                const cannonDistance = Utils.getDistance(this.cannon.x, this.cannon.y, fish.x, fish.y);
                const valueBias = Math.min(fish.score * 0.6, 160);
                const centerBias = mode === 'auto'
                    ? Utils.getDistance(this.canvas.width * 0.5, this.canvas.height * 0.45, fish.x, fish.y) * 0.12
                    : 0;
                return {
                    fish,
                    score: aimDistance * 0.5 + cannonDistance * 0.22 + centerBias - valueBias
                };
            })
            .sort((a, b) => a.score - b.score)[0].fish;
    }

    getLaserDamage(mode = 'manual') {
        const balance = GAME_CONFIG.LASER_BALANCE || {};
        const scale = mode === 'auto'
            ? (balance.AUTO_DAMAGE_SCALE || 0.22)
            : (balance.MANUAL_DAMAGE_SCALE || 0.35);

        return Math.max(balance.MIN_DAMAGE || 1, this.currentBet * scale);
    }

    fireLockOnLaser(muzzle, target, mode = 'manual') {
        const damage = this.getLaserDamage(mode);
        // 幸運一擊：這一發的捕獲機率變 3 倍
        let luck = 1;
        if (this.items.luckyShot.active && this.items.luckyShot.uses > 0) {
            luck = 3;
            this.items.luckyShot.uses--;
            if (this.items.luckyShot.uses <= 0) {
                this.items.luckyShot.active = false;
            }
        }
        this.sustainLaserBeam('me', () => this.cannon, target);
        if (typeof Net !== 'undefined') Net.localShot(target.x, target.y);

        const hitResult = this.fishManager.hitFish(target, damage, false, this.currentBet, luck);
        // 雙倍得分道具：捕到的金幣翻倍
        if (hitResult.killed && this.items.doubleScore.active) hitResult.coins *= 2;
        if (hitResult.score > 0) {
            this.addScore(hitResult.score);
            this.gameStats.totalHits++;
            this.gameStats.currentCombo++;

            if (this.gameStats.currentCombo > this.gameStats.highestCombo) {
                this.gameStats.highestCombo = this.gameStats.currentCombo;
            }

            if (hitResult.killed && hitResult.coins > 0) {
                this.coins += hitResult.coins;
                this.totalWinAmount += hitResult.coins;
                this.showCoinReward(target.x, target.y, hitResult.coins);
                if (target === this.autoLaserTarget) {
                    this.autoLaserTarget = null;
                }
                this.handleFishCaught(target, hitResult.score, hitResult.coins, {
                    alreadyRemoved: true,
                    scoreAlreadyAdded: true,
                    coinsAlreadyAdded: true
                });
            }

            this.showLightningDamage(target.x, target.y, Math.ceil(damage));
            this.particles.push(...Utils.createParticles(target.x, target.y, 14, '#FF8AE0'));

            if (hitResult.killed) {
                this.triggerChainReaction(target, damage);
            }
        } else {
            this.gameStats.currentCombo = 0;
            this.stats.combo = 0;
        }
    }

    // 持續雷射：射擊期間光束一直連在炮口和目標之間，停火後才淡出
    sustainLaserBeam(key, getCannon, target) {
        this.laserBeams = this.laserBeams || {};
        let beam = this.laserBeams[key];
        if (!beam || beam.shouldRemove) {
            beam = {
                getCannon,
                endX: target.x,
                endY: target.y,
                target,
                lastHit: 0,
                alpha: 0,
                t: 0,
                shouldRemove: false,
                update() {
                    this.t++;
                    if (this.target && !this.target.isDead) {
                        this.endX = this.target.x;
                        this.endY = this.target.y;
                    }
                    const firing = performance.now() - this.lastHit < 420;
                    this.alpha = firing ? Math.min(1, this.alpha + 0.35) : this.alpha - 0.08;
                    if (this.alpha <= 0) this.shouldRemove = true;
                },
                draw(ctx) {
                    const c = this.getCannon();
                    if (!c) return;
                    const angle = Math.atan2(this.endY - c.y, this.endX - c.x);
                    const sx = c.x + Math.cos(angle) * 88;
                    const sy = c.y + Math.sin(angle) * 88;
                    const a = Math.max(0, this.alpha);
                    const wobble = 1 + Math.sin(this.t * 0.6) * 0.12;
                    const line = (style, width, dash) => {
                        ctx.strokeStyle = style;
                        ctx.lineWidth = width * wobble;
                        ctx.setLineDash(dash || []);
                        if (dash) ctx.lineDashOffset = -this.t * 9;
                        ctx.beginPath();
                        ctx.moveTo(sx, sy);
                        ctx.lineTo(this.endX, this.endY);
                        ctx.stroke();
                    };
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.lineCap = 'round';
                    line(`rgba(255, 40, 160, ${0.22 * a})`, 30);
                    line(`rgba(255, 70, 200, ${0.5 * a})`, 15);
                    line(`rgba(255, 200, 245, ${0.55 * a})`, 9, [26, 34]);   // 流動的能量
                    line(`rgba(255, 170, 235, ${0.85 * a})`, 6);
                    line(`rgba(255, 255, 255, ${a})`, 2.5);
                    ctx.setLineDash([]);
                    [[sx, sy, 22], [this.endX, this.endY, 34]].forEach(([x, y, r0]) => {
                        const r = r0 * (1 + Math.sin(this.t * 0.9) * 0.15);
                        const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
                        glow.addColorStop(0, `rgba(255, 255, 255, ${a})`);
                        glow.addColorStop(0.35, `rgba(255, 110, 220, ${0.8 * a})`);
                        glow.addColorStop(1, 'rgba(255, 40, 160, 0)');
                        ctx.fillStyle = glow;
                        ctx.beginPath();
                        ctx.arc(x, y, r, 0, Math.PI * 2);
                        ctx.fill();
                    });
                    ctx.restore();
                }
            };
            this.laserBeams[key] = beam;
        }
        beam.target = target;
        if (!target.isDead) {
            beam.endX = target.x;
            beam.endY = target.y;
        }
        beam.lastHit = performance.now();
        if (!this.effects.includes(beam)) this.effects.push(beam);
    }

    // 直線雷射光束（炮口 → 目標）
    createLockOnLaserEffect(startX, startY, target, width = 1) {
        const effect = {
            startX,
            startY,
            target,
            width,
            life: 1,
            decay: 0.1,
            shouldRemove: false,
            update() {
                this.life -= this.decay;
                if (this.life <= 0) this.shouldRemove = true;
            },
            draw(ctx) {
                const endX = this.target.x;
                const endY = this.target.y;
                const a = Math.max(0, this.life);
                const w = this.width * (0.45 + 0.55 * a);
                const line = (style, lineWidth) => {
                    ctx.strokeStyle = style;
                    ctx.lineWidth = lineWidth * w;
                    ctx.beginPath();
                    ctx.moveTo(this.startX, this.startY);
                    ctx.lineTo(endX, endY);
                    ctx.stroke();
                };
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.lineCap = 'round';
                line(`rgba(255, 40, 160, ${0.22 * a})`, 30);
                line(`rgba(255, 70, 200, ${0.55 * a})`, 15);
                line(`rgba(255, 170, 235, ${0.9 * a})`, 7);
                line(`rgba(255, 255, 255, ${a})`, 2.5);

                // 命中點光暈
                const r = 30 * this.width;
                const glow = ctx.createRadialGradient(endX, endY, 0, endX, endY, r);
                glow.addColorStop(0, `rgba(255, 255, 255, ${a})`);
                glow.addColorStop(0.35, `rgba(255, 110, 220, ${0.8 * a})`);
                glow.addColorStop(1, 'rgba(255, 40, 160, 0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(endX, endY, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        };

        this.effects.push(effect);
    }

    toggleAutoShoot() {
        this.autoShoot = !this.autoShoot;
        this.lastAutoShoot = 0;
        this.updateAutoShootButton();
        this.showMessage(this.autoShoot ? '雷射自動鎖定已開啟' : '雷射自動鎖定已關閉');
    }

    updateAutoShootButton() {
        const btn = document.getElementById('autoShootBtn');
        if (!btn) return;
        btn.classList.toggle('active', this.autoShoot);
        const state = btn.querySelector('.state');
        if (state) state.textContent = this.autoShoot ? '開' : '關';
    }

    togglePause() {
        if (typeof Net !== 'undefined' && Net.isOnline()) {
            this.showMessage('多人模式無法暫停', 1400);
            return;
        }
        if (this.gameState === 'playing') {
            this.isPaused = !this.isPaused;
            const label = document.querySelector('#pauseBtn span');
            if (label) label.textContent = this.isPaused ? '繼續' : '暫停';
            document.getElementById('gameArea').classList.toggle('paused', this.isPaused);
        }
    }

    toggleAutoAim() {
        if (this.cannon.autoAim) {
            this.cannon.disableAutoAim();
        } else {
            const closestFish = this.fishManager.getClosestFish(this.cannon.x, this.cannon.y);
            if (closestFish) {
                this.cannon.setAutoAim(closestFish);
            }
        }
    }

    addScore(points) {
        let finalPoints = points;
        
        // 檢查雙倍得分道具
        if (this.items.doubleScore.active) {
            finalPoints *= 2;
            console.log(`雙倍得分生效！原始分數: ${points}, 最終分數: ${finalPoints}`);
        }
        
        this.score += finalPoints;
        this.score = Math.max(0, this.score);
    }

    upgradeCannon() {
        if (!this.cannon) return false;

        const upgradeCost = this.cannon.getUpgradeCost();
        if (upgradeCost <= 0) {
            this.showMessage('炮台已達最高等級');
            return false;
        }

        if (this.coins < upgradeCost) {
            this.showMessage(`升級需要 ${Utils.formatNumber(upgradeCost)} 金幣`);
            return false;
        }

        if (this.cannon.upgrade()) {
            this.coins -= upgradeCost;
            this.showMessage(`炮台升級到 ${this.cannon.level + 1} 級`);
            this.updateUI();
            return true;
        }

        return false;
    }

    addScreenShake(intensity) {
        // this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    showComboEffect(x, y, combo) {
        return;
    }

    // 新增：顯示電擊傷害數字
    showLightningDamage(x, y, damage) {
        SFX.play('hit', 0.25);
    }

    // 新增：顯示金幣獎勵
    showCoinReward(x, y, coins) {
        if (typeof FX !== 'undefined') FX.reward(x, y, coins);
    }

    // 新增：顯示金幣不足提示
    showInsufficientCoins() {
        if (this._lastNoCoinMsg && Date.now() - this._lastNoCoinMsg < 1500) return;
        this._lastNoCoinMsg = Date.now();
        this.showMessage('金幣不足！請降低押注', 1500);
    }

    // 新增：設置賭注
    setBet(betAmount) {
        const minBet = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.MIN_BET : 1;
        const maxBet = (GAME_CONFIG && GAME_CONFIG.BET_SYSTEM) ? GAME_CONFIG.BET_SYSTEM.MAX_BET : 1000;
        const normalizedBet = Math.floor(Number(betAmount));
        if (!Number.isFinite(normalizedBet)) return;

        this.currentBet = Utils.clamp(normalizedBet, minBet, maxBet);
        this.updateUI();
    }

    // 新增：增加賭注
    increaseBet() {
        const opts = GAME_CONFIG.BET_SYSTEM.BET_OPTIONS;
        this.setBet(opts.find(v => v > this.currentBet) ?? this.currentBet + 1);
    }

    // 新增：減少賭注
    decreaseBet() {
        const opts = GAME_CONFIG.BET_SYSTEM.BET_OPTIONS;
        this.setBet([...opts].reverse().find(v => v < this.currentBet) ?? this.currentBet - 1);
    }

    // 舊的updateUI方法已移除，使用下面的新版本

    gameOver() {
        this.gameState = 'gameOver';
        this.isPaused = false;
        
        document.getElementById('finalScore').textContent = Utils.formatNumber(this.score);
        document.getElementById('finalFishCount').textContent = this.stats.fishCaught;
        document.getElementById('finalCombo').textContent = Math.max(this.stats.maxCombo, this.gameStats.highestCombo);
        document.getElementById('gameOver').classList.remove('hidden');
        
        Utils.playSound('gameOver');
    }

    restart() {
        document.getElementById('gameOver').classList.add('hidden');
        this.initializeGame();
        this.displayCoins = this.coins;
        this.tide = { next: Date.now() + 75000, phase: null, start: 0, sceneIndex: 0 };
        GameAssets.setScene(SCENES[0]);
        GameAssets.nextScene = null;
        GameAssets.sweepX = null;
        this.gameState = 'playing';
        this.isPaused = false;
        
        const pauseLabel = document.querySelector('#pauseBtn span');
        if (pauseLabel) pauseLabel.textContent = '暫停';
        document.getElementById('gameArea').classList.remove('paused');
    }

    // 公開方法
    pause() {
        if (this.gameState === 'playing') {
            this.isPaused = true;
        }
    }

    resume() {
        if (this.gameState === 'playing') {
            this.isPaused = false;
        }
    }

    destroy() {
        this.isRunning = false;
        // 清理事件監聽器
        // 這裡可以添加更多清理邏輯
    }

    // 新增：初始化UI
    initializeUI() {
        // 創建技能按鈕
        this.createSkillButtons();
        
        // 創建道具按鈕
        this.createItemButtons();
        
        // 更新所有UI
        this.updateUI();
    }
    
    setupMenu() {
        const menu = document.getElementById('menuPanel');
        const closeMenu = () => menu.classList.add('hidden');
        document.getElementById('menuBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            SFX.play('click');
            menu.classList.toggle('hidden');
        });
        document.addEventListener('click', (e) => {
            if (!menu.contains(e.target)) closeMenu();
        });
        document.getElementById('pauseBtn').addEventListener('click', () => { this.togglePause(); closeMenu(); });
        document.getElementById('restartBtn').addEventListener('click', () => { this.restart(); closeMenu(); });
        const soundBtn = document.getElementById('soundBtn');
        soundBtn.addEventListener('click', () => {
            SFX.enabled = !SFX.enabled;
            soundBtn.querySelector('span').textContent = SFX.enabled ? '音效：開' : '音效：關';
            soundBtn.querySelector('img').src = `assets/images/art/${SFX.enabled ? 'mi_sound' : 'mi_sound_off'}.png`;
        });
        const volumeSlider = document.getElementById('volumeSlider');
        volumeSlider.value = Math.round(SFX.volume * 100);
        volumeSlider.addEventListener('input', () => SFX.setVolume(volumeSlider.value / 100));
        volumeSlider.addEventListener('change', () => SFX.play('click'));
        const musicBtn = document.getElementById('musicBtn');
        musicBtn.addEventListener('click', () => {
            SFX.setMusic(!SFX.musicEnabled);
            musicBtn.querySelector('span').textContent = SFX.musicEnabled ? '音樂：開' : '音樂：關';
            musicBtn.querySelector('img').style.opacity = SFX.musicEnabled ? '1' : '.4';
        });
        const paytable = document.getElementById('paytable');
        document.getElementById('paytableBtn').addEventListener('click', () => {
            closeMenu();
            this.renderPaytable();
            paytable.classList.remove('hidden');
        });
        document.getElementById('paytableClose').addEventListener('click', () => paytable.classList.add('hidden'));
    }

    renderPaytable() {
        const grid = document.getElementById('paytableGrid');
        if (!grid || grid.childElementCount) return;
        const specialText = { explosion: '擊殺時爆炸，波及周圍', freeze: '擊殺時冰凍全場', multiplier: '擊殺後得分加倍', boss: '大型魚', jackpot: '有機會觸發彩金' };
        const thumb = (sprite, gold, ice) => {
            const strip = GameAssets.sprites[sprite]?.R;
            const frames = GameAssets.sprites[sprite]?.frames || 24;
            const ratio = strip ? strip.fw / strip.fh : 2;
            const w = Math.min(130, 70 * ratio);
            const h = w / ratio;
            return `<div class="pay-img"><div class="pay-sprite${gold ? ' gold' : ''}${ice ? ' ice' : ''}" style="width:${w}px;height:${h}px;background-image:url('assets/images/fish2d/${sprite}.png');background-size:${frames * 100}% 100%;animation-timing-function:steps(${frames})"></div></div>`;
        };
        GameAssets.paytableRows().forEach(row => {
            const card = document.createElement('div');
            card.className = 'pay-card' + (row.gold ? ' gold' : '');
            card.innerHTML = `
                ${thumb(row.sprite, row.gold, row.ice)}
                <div class="pay-name">${row.name}</div>
                <div class="pay-value">${row.value} 倍</div>
                ${row.special ? `<div class="pay-note">${specialText[row.special] || ''}</div>` : ''}`;
            grid.appendChild(card);
        });
        const bosses = [['招財錦鯉王', 'luckykoi', false], ['機甲戰艦', 'mecha', false], ['雷霆機甲', 'thunder', false]];
        bosses.forEach(([name, sprite, gold]) => {
            const card = document.createElement('div');
            card.className = 'pay-card boss';
            card.innerHTML = `${thumb(sprite, gold, false)}
                <div class="pay-name">${name}</div><div class="pay-value">BOSS · ${GAME_CONFIG.PAYOUT_SYSTEM.BOSS_ODDS} 倍</div>`;
            grid.appendChild(card);
        });
    }

    createSkillButtons() {
        const column = document.getElementById('skillColumn');
        const skills = [
            ['freeze', 'FREEZE', '冰凍', 'ic_freeze'],
            ['bomb', 'BOMB', '炸彈', 'ic_bomb'],
            ['laser', 'LASER', '雷射砲', 'ic_laser'],
            ['net', 'NET', '捕魚網', 'ic_net']
        ];
        skills.forEach(([key, cfgKey, label, icon]) => {
            const cost = GAME_CONFIG.SPECIAL_SKILLS[cfgKey]?.cost || 0;
            const btn = document.createElement('button');
            btn.id = `${key}Btn`;
            btn.className = 'skill-btn';
            btn.dataset.skill = key;
            btn.title = GAME_CONFIG.SPECIAL_SKILLS[cfgKey]?.description || label;
            btn.innerHTML = `<img src="assets/images/art/${icon}.png" alt=""><span class="lbl">${label}</span><span class="cost">${cost}</span><i class="cd"></i>`;
            btn.addEventListener('click', () => { SFX.play('click'); this.useSkill(key); });
            column.appendChild(btn);
        });
    }
    
    createItemButtons() {
        const column = document.getElementById('itemColumn');
        const items = [
            ['doubleScore', 'DOUBLE_SCORE', '雙倍', 'ic_double'],
            ['luckyShot', 'LUCKY_SHOT', '幸運', 'ic_lucky'],
            ['rapidFire', 'RAPID_FIRE', '連發', 'ic_rapid']
        ];
        items.forEach(([key, cfgKey, label, icon]) => {
            const cost = GAME_CONFIG.ITEMS[cfgKey]?.cost || 0;
            const btn = document.createElement('button');
            btn.id = `${key}Btn`;
            btn.className = 'item-btn';
            btn.dataset.item = key;
            btn.title = GAME_CONFIG.ITEMS[cfgKey]?.description || label;
            btn.innerHTML = `<img src="assets/images/art/${icon}.png" alt=""><span class="lbl">${label}</span><span class="cost">${cost}</span><i class="cd"></i>`;
            btn.addEventListener('click', () => { SFX.play('click'); this.useItem(key); });
            column.appendChild(btn);
        });
    }
    
    // 新增：使用技能
    useSkill(skillName) {
        const skill = this.skills[skillName];
        
        // 檢查GAME_CONFIG是否存在
        if (!GAME_CONFIG || !GAME_CONFIG.SPECIAL_SKILLS) {
            console.error('GAME_CONFIG.SPECIAL_SKILLS 未定義');
            return;
        }
        
        const config = GAME_CONFIG.SPECIAL_SKILLS[skillName.toUpperCase()];
        
        if (!config) {
            console.error(`技能配置不存在: ${skillName}`);
            return;
        }
        
        // 檢查cost屬性
        if (typeof config.cost === 'undefined') {
            console.error(`技能 ${skillName} 缺少cost屬性`);
            return;
        }
        
        // 檢查冷卻時間
        if (skill.cooldown > 0) {
            this.showMessage(`技能冷卻中，還需 ${Math.ceil(skill.cooldown / 1000)} 秒`);
            return;
        }
        
        // 檢查金幣（價格跟著押注走）
        const skillCost = this.skillCost(skillName.toUpperCase());
        if (this.coins < skillCost) {
            this.showMessage('金幣不足！');
            return;
        }
        
        // 扣除金幣
        this.coins -= skillCost;
        
        // 執行技能
        switch (skillName) {
            case 'freeze':
                this.activateFreeze();
                break;
            case 'bomb':
                this.activateBomb();
                break;
            case 'laser':
                this.activateLaser();
                break;
            case 'net':
                this.activateNet();
                break;
        }
        
        // 設置冷卻時間
        skill.cooldown = config.cooldown;
        
        this.updateUI();
    }
    
    activateFreeze() {
        this.skills.freeze.active = true;
        this.skills.freeze.duration = GAME_CONFIG.SPECIAL_SKILLS.FREEZE.duration;
        
        // 冰凍所有魚（訪客通知主機，冰凍整個魚場）
        if (typeof Net !== 'undefined' && Net.isGuest()) Net.localFreeze();
        this.fishManager.fishes.forEach(fish => {
            fish.freeze(GAME_CONFIG.SPECIAL_SKILLS.FREEZE.duration);
        });
        
        this.showMessage('冰凍技能啟動！');
        Utils.createIceEffect();
    }

    getVisibleSkillTargets() {
        return this.fishManager.fishes.filter(fish => this.isLaserTargetValid(fish));
    }

    getSkillImpactPoint() {
        const target = this.autoLaserTarget && this.isLaserTargetValid(this.autoLaserTarget)
            ? this.autoLaserTarget
            : this.acquireLaserTarget('auto');
        if (target) return { x: target.x, y: target.y };
        return { x: this.canvas.width / 2, y: this.canvas.height * 0.55 };
    }

    // 技能：把技能花的錢平分到每條被打到的魚上當押注
    applySkillDamage(fish, damage, stake = 0) {
        if (!fish || fish.isDead) return;
        const hitResult = this.fishManager.hitFish(fish, damage, false, stake);
        if (hitResult.score > 0) {
            this.addScore(hitResult.score);
        }
        if (hitResult.killed && hitResult.coins > 0) {
            this.coins += hitResult.coins;
            this.totalWinAmount += hitResult.coins;
            this.showCoinReward(fish.x, fish.y, hitResult.coins);
            this.handleFishCaught(fish, hitResult.score, hitResult.coins, {
                alreadyRemoved: true,
                scoreAlreadyAdded: true,
                coinsAlreadyAdded: true
            });
        }
    }
    
    // 技能、道具價格跟著押注走：押注 5 是原價，押越大越貴
    betScale() {
        return Math.max(1, this.currentBet / 5);
    }

    skillCost(cfgKey) {
        return Math.round((GAME_CONFIG.SPECIAL_SKILLS[cfgKey]?.cost || 0) * this.betScale());
    }

    itemCost(cfgKey) {
        return Math.round((GAME_CONFIG.ITEMS[cfgKey]?.cost || 0) * this.betScale());
    }

    activateBomb() {
        const bombRadius = Math.max(220, GAME_CONFIG.SPECIAL_SKILLS.BOMB.radius);
        const impact = this.getSkillImpactPoint();
        
        // 創建爆炸效果
        Utils.createExplosion(impact.x, impact.y);
        
        // 傷害範圍內的魚
        const hits = this.fishManager.fishes.filter(fish => Utils.getDistance(fish.x, fish.y, impact.x, impact.y) <= bombRadius);
        const stake = this.skillCost('BOMB') / Math.max(1, hits.length);
        hits.forEach(fish => this.applySkillDamage(fish, Math.max(90, this.currentBet * 18), stake));
        
        this.showMessage('爆彈技能啟動！');
    }
    
    activateLaser() {
        this.skills.laser.active = true;
        this.skills.laser.duration = GAME_CONFIG.SPECIAL_SKILLS.LASER.duration;
        
        this.fireLaser();
    }
    
    fireLaser() {
        const targets = this.getVisibleSkillTargets()
            .sort((a, b) => b.score - a.score)
            .slice(0, 6);
        
        const stake = this.skillCost('LASER') / Math.max(1, targets.length);
        targets.forEach(target => {
            this.createLockOnLaserEffect(this.cannon.x, this.cannon.y, target, 1.8);
            this.applySkillDamage(target, Math.max(120, this.currentBet * 22), stake);
        });
        
        this.skills.laser.active = false;
        this.showMessage('雷射發射！');
    }
    
    activateNet() {
        const netRadius = Math.max(240, GAME_CONFIG.SPECIAL_SKILLS.NET.radius);
        const impact = this.getSkillImpactPoint();
        
        // 創建捕魚網效果
        Utils.createNetEffect(impact.x, impact.y, netRadius);
        
        // 捕獲範圍內的魚
        const hits = this.fishManager.fishes.filter(fish => Utils.getDistance(fish.x, fish.y, impact.x, impact.y) <= netRadius);
        const stake = this.skillCost('NET') / Math.max(1, hits.length);
        hits.forEach(fish => this.applySkillDamage(fish, Math.max(70, this.currentBet * 12), stake));
        
        this.showMessage('捕魚網展開！');
    }
    
    // 新增：使用道具
    useItem(itemName) {
        console.log('=== 使用道具函數被調用 ===');
        console.log(`道具名稱: ${itemName}`);
        console.log(`當前遊戲狀態: ${this.gameState}`);
        console.log(`當前金幣: ${this.coins}`);
        
        // 檢查GAME_CONFIG是否存在
        if (!GAME_CONFIG || !GAME_CONFIG.ITEMS) {
            console.error('GAME_CONFIG.ITEMS 未定義');
            this.showMessage('道具系統未正確載入');
            return;
        }
        
        // 將小駝峰命名轉換為大寫下劃線格式
        let configKey;
        switch (itemName) {
            case 'doubleScore':
                configKey = 'DOUBLE_SCORE';
                break;
            case 'luckyShot':
                configKey = 'LUCKY_SHOT';
                break;
            case 'rapidFire':
                configKey = 'RAPID_FIRE';
                break;
            default:
                configKey = itemName.toUpperCase();
        }
        
        const config = GAME_CONFIG.ITEMS[configKey];
        console.log(`尋找配置: ${configKey}`);
        console.log(`找到的配置:`, config);
        
        if (!config) {
            console.error(`道具配置不存在: ${itemName} -> ${configKey}`);
            this.showMessage(`找不到 ${itemName} 的配置`);
            return;
        }
        
        // 檢查cost屬性
        if (typeof config.cost === 'undefined') {
            console.error(`道具 ${itemName} 缺少cost屬性`);
            this.showMessage(`${itemName} 缺少價格信息`);
            return;
        }
        
        console.log(`道具配置:`, config);
        console.log(`當前金幣: ${this.coins}, 需要金幣: ${config.cost}`);
        
        // 有商城買的道具卡就先用卡，沒有才扣金幣
        // 道具卡抵原價（押注 5 的價格），押注更高要補差額
        const fullCost = this.itemCost(configKey);
        const hasCard = typeof Meta !== 'undefined' && Meta.cards(itemName) > 0;
        const pay = hasCard ? Math.max(0, fullCost - config.cost) : fullCost;
        if (this.coins < pay) {
            this.showMessage('金幣不足！');
            return;
        }
        if (hasCard) Meta.useCard(itemName);
        this.coins -= pay;
        console.log(`扣除金幣後餘額: ${this.coins}`);
        
        // 執行道具效果
        console.log(`開始執行道具效果: ${itemName}`);
        switch (itemName) {
            case 'doubleScore':
                this.items.doubleScore.active = true;
                this.items.doubleScore.duration = config.duration;
                console.log('雙倍得分啟動！持續時間:', config.duration);
                this.showMessage('雙倍得分啟動！');
                break;
            case 'luckyShot':
                this.items.luckyShot.active = true;
                this.items.luckyShot.uses = config.uses;
                console.log('幸運一擊啟動！次數:', config.uses);
                this.showMessage('幸運一擊啟動！');
                break;
            case 'rapidFire':
                this.items.rapidFire.active = true;
                this.items.rapidFire.duration = config.duration;
                this.autoShootInterval = 55;
                if (this.cannon && typeof this.cannon.setRapidFire === 'function') {
                    this.cannon.setRapidFire(true);
                    console.log('連發模式啟動！持續時間:', config.duration);
                    console.log('炮台射速已調整為:', this.cannon.fireRate);
                    this.showMessage('連發模式啟動！');
                } else {
                    console.error('炮台對象不存在或缺少setRapidFire方法');
                    this.showMessage('連發模式啟動失敗');
                }
                break;
            default:
                console.error(`未知的道具類型: ${itemName}`);
                this.showMessage(`未知的道具類型: ${itemName}`);
                return;
        }
        
        console.log('道具效果執行完成，更新UI');
        this.updateUI();
        console.log('=== 道具使用完成 ===');
    }
    
    // 新增：生成BOSS
    spawnBoss() {
        const bossTypes = GAME_CONFIG.BOSS_SYSTEM.BOSS_TYPES;
        const bossType = bossTypes[Math.floor(Math.random() * bossTypes.length)];
        const side = Utils.randomInt(0, 3);
        const margin = bossType.size + 30;
        const spawnPoints = [
            { x: -margin, y: Utils.random(margin, this.canvas.height - margin), vx: bossType.speed },
            { x: this.canvas.width + margin, y: Utils.random(margin, this.canvas.height - margin), vx: -bossType.speed },
            { x: Utils.random(margin, this.canvas.width - margin), y: -margin, vy: bossType.speed },
            { x: Utils.random(margin, this.canvas.width - margin), y: this.canvas.height + margin, vy: -bossType.speed }
        ];
        const spawn = spawnPoints[side];

        const boss = new Fish(spawn.x, spawn.y, {
            name: bossType.name,
            size: bossType.size,
            speed: bossType.speed,
            color: bossType.color,
            score: bossType.score,
            health: bossType.health,
            catchRate: 0.15,
            special: 'boss'
        });
        boss.isBoss = true;
        boss.health = bossType.health;
        boss.maxHealth = bossType.health;
        boss.centerX = Utils.random(this.canvas.width * 0.24, this.canvas.width * 0.76);
        boss.centerY = Utils.random(this.canvas.height * 0.25, this.canvas.height * 0.78);
        boss.movementType = Math.random() < 0.72 ? 0 : 1;
        boss.vx = spawn.vx || Utils.random(-bossType.speed * 0.7, bossType.speed * 0.7);
        boss.vy = spawn.vy || Utils.random(-bossType.speed * 0.7, bossType.speed * 0.7);
        boss.angle = Utils.getAngle(0, 0, boss.vx, boss.vy);
        // 先快速游進畫面（原本速度 0.2 要游 20 秒以上才進得來，期間完全打不到）
        boss.bossEntering = true;
        boss.bossEnterFrames = 0;
        this.fishManager.addBoss(boss);
        
        this.bossSystem.activeBoss = boss;
        this.bossSystem.bossHealth = bossType.health;
        this.bossSystem.maxBossHealth = bossType.health;
        
        if (typeof FX !== 'undefined') FX.bossWarning(bossType.name);
        
        this.scheduleNextBossSpawn();
    }
    
    // 新增：檢查彩金
    // 每捕到一條魚抽一次彩金，押注越大機率越高；三個獎池對應上方三塊彩金牌
    checkJackpot() {
        const bet = this.currentBet || 1;
        const grand = this.jackpot.amount;
        const pools = [
            { id: 'grand', chance: 4e-7, amount: grand, title: ['GRAND', '巨獎彩金'] },
            { id: 'major', chance: 3e-6, amount: grand * 0.18 + 1000, title: ['MAJOR', '大獎彩金'] },
            { id: 'mini', chance: 2e-5, amount: grand * 0.035 + 200, title: ['MINI', '迷你彩金'] }
        ];
        const pool = pools.find(p => Math.random() < p.chance * bet);
        if (!pool) return false;

        const winAmount = Math.floor(pool.amount);
        this.coins += winAmount;
        this.totalWinAmount += winAmount;
        this.jackpot.lastWin = winAmount;
        if (typeof FX !== 'undefined') {
            const tgt = FX.balanceTarget();
            FX.reward(tgt.x, tgt.y - 140, winAmount, { big: true, title: pool.title });
        }
        // 開出的獎池從獎池裡扣掉，巨獎直接重置
        if (pool.id === 'grand') this.jackpot.amount = GAME_CONFIG.JACKPOT_SYSTEM.BASE_AMOUNT;
        else this.jackpot.amount = Math.max(GAME_CONFIG.JACKPOT_SYSTEM.BASE_AMOUNT, grand - winAmount);
        if (this.jpDisplay) this.jpDisplay = {};
        return true;
    }
    
    // 新增：顯示消息
    showMessage(message, duration = 2000) {
        const stage = document.getElementById('gameArea') || document.body;
        stage.querySelectorAll('.game-message').forEach(el => el.remove());
        const messageDiv = document.createElement('div');
        messageDiv.className = 'game-message';
        messageDiv.textContent = message;
        messageDiv.style.animationDuration = `${duration}ms`;
        stage.appendChild(messageDiv);
        setTimeout(() => messageDiv.remove(), duration);
    }
    
    // 新增：處理魚類被捕獲
    handleFishCaught(fish, scoreOverride = null, coinsOverride = null, options = {}) {
        if (!fish || fish._rewardHandled) return;
        fish._rewardHandled = true;
        const net = typeof Net !== 'undefined' ? Net : null;
        const remoteSeat = net && net.isHost() ? net.remoteSeat : null;

        // 檢查特殊能力
        if (fish.special) {
            const specialEffect = fish.triggerSpecialAbility();
            if (specialEffect) {
                this.handleSpecialEffect(specialEffect, fish);
            }
        }
        
        // 多人模式：訪客打死的魚，獎勵送給那位玩家
        if (remoteSeat !== null) {
            net.creditKill(remoteSeat, fish, coinsOverride !== null ? coinsOverride : Math.floor(fish.score / 2));
            if (!options.alreadyRemoved) this.fishManager.removeFish(fish);
            return;
        }

        // 計算得分
        let score = scoreOverride !== null ? scoreOverride : fish.score;
        
        // 道具效果：雙倍得分
        if (!options.scoreAlreadyAdded && this.items.doubleScore.active) {
            score *= 2;
        }
        
        // 添加得分
        if (!options.scoreAlreadyAdded) {
            this.addScore(score);
        }
        
        // 獲得金幣
        const coinReward = coinsOverride !== null ? coinsOverride : Math.floor(score / 2);
        if (net && net.isHost()) net.creditKill(net.mySeat, fish, coinReward);
        if (!options.coinsAlreadyAdded) {
            this.coins += coinReward;
            this.totalWinAmount += coinReward;
            if (coinReward > 0 && typeof FX !== 'undefined') FX.reward(fish.x, fish.y, coinReward);
        }
        
        // 更新統計
        this.stats.fishCaught++;
        this.stats.combo++;
        this.comboTimer = this.comboTimeLimit;
        
        // 檢查彩金
        this.checkJackpot();
        
        // 移除魚類
        if (!options.alreadyRemoved) {
            this.fishManager.removeFish(fish);
        }
        
 
        // 創建粒子效果
        const particles = Utils.createParticles(fish.x, fish.y, 8, fish.color);
        this.particles.push(...particles);
    }
    
    // 新增：處理特殊效果
    handleSpecialEffect(effect, fish) {
        // 打死這條魚的人押多少（訪客打死的看他的押注）
        const remote = typeof Net !== 'undefined' && Net.isHost() && Net.remoteSeat !== null;
        const killerBet = remote ? (Net.players[Net.remoteSeat]?.b || 1) : this.currentBet;
        switch (effect.type) {
            case 'explosion':
                // 爆炸：附近的魚各用打死者的押注再抽一次捕獲，不是白送
                Utils.createExplosion(fish.x, fish.y);
                this.fishManager.fishes.filter(other => other !== fish && !other.isDead && !other.isBoss
                    && Utils.getDistance(fish.x, fish.y, other.x, other.y) <= effect.radius)
                    .forEach(other => {
                        const result = this.fishManager.hitFish(other, effect.damage, false, killerBet);
                        if (result.killed) this.handleFishCaught(other, result.score, result.coins, { alreadyRemoved: true });
                    });
                break;
                
            case 'freeze':
                // 冰凍效果
                this.fishManager.fishes.forEach(otherFish => {
                    otherFish.freeze(effect.duration);
                });
                Utils.createIceEffect();
                this.showMessage('所有魚類被冰凍！');
                break;
                
            case 'multiplier':
                // 倍數效果（訪客擊殺時只影響那位玩家，這裡不套用到主機）
                if (typeof Net !== 'undefined' && Net.isHost() && Net.remoteSeat !== null) break;
                this.items.doubleScore.active = true;
                this.items.doubleScore.duration = Math.max(this.items.doubleScore.duration || 0, 3000);
                this.showMessage(`3 秒內贏分 ${effect.value} 倍！`);
                break;
                
            case 'jackpot':
                // 彩金效果：押注的 20 倍
                effect.amount = killerBet * 20;
                if (typeof Net !== 'undefined' && Net.isHost() && Net.remoteSeat !== null) {
                    Net.sendBonus(Net.remoteSeat, effect.amount, fish.x, fish.y);
                    break;
                }
                this.coins += effect.amount;
                if (typeof FX !== 'undefined') FX.reward(fish.x, fish.y, effect.amount, { big: true, title: ['JACKPOT', '彩金獎勵'] });
                break;
        }
    }
    
    // 重寫：更新UI方法，包含新功能
    updateUI() {
        const setText = (id, value) => {
            const el = document.getElementById(id);
            if (el && el.textContent !== value) el.textContent = value;
        };
        // 金幣餘額做滾動顯示
        if (this.displayCoins === undefined || Math.abs(this.displayCoins - this.coins) > 1e6) this.displayCoins = this.coins;
        const diff = this.coins - this.displayCoins;
        this.displayCoins += Math.abs(diff) < 1 ? diff : diff * 0.18;
        setText('coinsValue', Utils.formatNumber(Math.round(this.displayCoins)));
        setText('scoreValue', String(this.score));
        setText('damageValue', String(Math.ceil(this.getLaserDamage(this.autoShoot ? 'auto' : 'manual'))));

        const betInput = document.getElementById('currentBet');
        if (betInput && document.activeElement !== betInput && Number(betInput.value) !== this.currentBet) {
            betInput.value = this.currentBet;
        }
        const minBet = GAME_CONFIG.BET_SYSTEM?.MIN_BET || 1;
        const maxBet = GAME_CONFIG.BET_SYSTEM?.MAX_BET || 1000;
        const dec = document.getElementById('decreaseBet');
        const inc = document.getElementById('increaseBet');
        if (dec) dec.disabled = this.currentBet <= minBet;
        if (inc) inc.disabled = this.currentBet >= maxBet;
        document.getElementById('playerSeat')?.classList.toggle('broke', this.coins < this.currentBet);

        this.updateAutoShootButton();

        const cfgKeys = { freeze: 'FREEZE', bomb: 'BOMB', laser: 'LASER', net: 'NET' };
        Object.keys(this.skills).forEach(name => {
            const btn = document.getElementById(`${name}Btn`);
            if (!btn) return;
            const skill = this.skills[name];
            const config = GAME_CONFIG.SPECIAL_SKILLS[cfgKeys[name]] || {};
            const cooling = skill.cooldown > 0;
            const skillCost = this.skillCost(cfgKeys[name]);
            btn.disabled = cooling || (skillCost && this.coins < skillCost);
            const costEl = btn.querySelector('.cost');
            if (costEl && costEl.textContent !== String(skillCost)) costEl.textContent = skillCost;
            btn.classList.toggle('cooling', cooling);
            const cd = btn.querySelector('.cd');
            if (cd) {
                const pct = cooling ? Math.min(100, skill.cooldown / (skill.maxCooldown || 1) * 100) : 0;
                cd.style.setProperty('--p', pct);
                cd.textContent = cooling ? Math.ceil(skill.cooldown / 1000) : '';
            }
        });

        const itemCfg = { doubleScore: 'DOUBLE_SCORE', luckyShot: 'LUCKY_SHOT', rapidFire: 'RAPID_FIRE' };
        Object.keys(this.items).forEach(name => {
            const btn = document.getElementById(`${name}Btn`);
            if (!btn) return;
            const item = this.items[name];
            const config = GAME_CONFIG.ITEMS[itemCfg[name]] || {};
            btn.classList.toggle('active', !!item.active);
            const cards = typeof Meta !== 'undefined' ? Meta.cards(name) : 0;
            const fullCost = this.itemCost(itemCfg[name]);
            const pay = cards > 0 ? Math.max(0, fullCost - (config.cost || 0)) : fullCost;
            btn.disabled = !item.active && pay > 0 && this.coins < pay;
            btn.classList.toggle('has-card', !item.active && cards > 0);
            const cost = btn.querySelector('.cost');
            if (cost) {
                const text = item.active
                    ? (item.duration > 0 ? `${Math.ceil(item.duration / 1000)}s` : item.uses > 0 ? `${item.uses}次` : '')
                    : cards > 0 ? `卡×${cards}` : String(fullCost);
                if (cost.textContent !== text) cost.textContent = text;
            }
        });

        this.updateJackpotDisplay();
        this.updateBossBar();
    }

    updateBossBar() {
        const bar = document.getElementById('bossBar');
        if (!bar) return;
        const boss = this.fishManager?.fishes.find(f => f.isBoss && !f.isDead && !f.fleeing);
        bar.classList.toggle('hidden', !boss);
        SFX.setTrack(boss ? 'bgm_boss' : 'bgm');
        if (boss) {
            const name = document.getElementById('bossName');
            if (name.textContent !== boss.name) name.textContent = boss.name;
            document.getElementById('bossHp').style.width = Math.max(0, boss.health / boss.maxHealth * 100) + '%';
        }
    }
    
    // 新增：更新彩金顯示
    updateJackpotDisplay() {
        const grand = this.jackpot.amount;
        const targets = { jpMini: grand * 0.035 + 200, jpMajor: grand * 0.18 + 1000, jpGrand: grand };
        this.jpDisplay = this.jpDisplay || {};
        // 其他玩家也在押注：獎池每秒都慢慢往上長
        this.jackpot.amount += 0.08 + Math.random() * 0.25;
        Object.entries(targets).forEach(([id, value]) => {
            const shown = this.jpDisplay[id] ?? value;
            // 只往上滾到目標值，中獎重置後才會掉下來
            const next = value < shown - 1 ? value : shown + Math.max(0, value - shown) * 0.1;
            this.jpDisplay[id] = next;
            const el = document.getElementById(id);
            const text = Utils.formatNumber(Math.floor(this.jpDisplay[id]));
            if (el && el.textContent !== text) el.textContent = text;
        });
    }
    
    // 新增：更新連擊顯示
    updateComboDisplay() {
        const comboDisplay = document.getElementById('comboDisplay');
        if (comboDisplay) {
            comboDisplay.remove();
        }
    }
} 
