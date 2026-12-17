// 魚類管理器
class FishManager {
    constructor(canvas) {
        this.canvas = canvas;
        this.fishes = [];
        this.fishGroups = [];
        this.spawnTimer = 0;
        this.spawnInterval = 70;
        this.maxFish = GAME_CONFIG.MAX_FISH_COUNT;
        this.minFish = GAME_CONFIG.MIN_FISH_COUNT;
        
        // 魚群管理
        this.groupSpawnTimer = 0;
        this.groupSpawnInterval = 420;
        
        // 特殊魚類
        this.bossSpawnTimer = 0;
        this.bossSpawnInterval = Utils.randomInt(1500, 4200);
        this.currentBoss = null;
        
        // 統計數據
        this.totalFishSpawned = 0;
        this.totalFishKilled = 0;
        this.fishKilledByType = new Array(GAME_CONFIG.FISH_TYPES.length).fill(0);
        
        // 難度調整
        this.difficultyLevel = 1;
        this.difficultyTimer = 0;
        this.difficultyInterval = 3600; // 60秒
        
        // 初始化魚群
        this.initializeFishes();
    }

    initializeFishes() {
        // 多人模式的訪客不自己生魚，魚群跟著主機同步
        if (typeof Net !== 'undefined' && Net.isGuest()) return;
        // 生成大量初始魚群
        for (let i = 0; i < this.minFish + 6; i++) {
            this.spawnRandomFish();
            // 開場就讓魚分布在畫面中
            const fish = this.fishes[this.fishes.length - 1];
            if (fish && fish.swimPath) {
                const steps = Utils.randomInt(150, 900);
                fish.x += fish.swimPath.vx * steps;
                fish.y += fish.swimPath.vy * steps;
            }
        }
        
        // 立即生成少量魚群，保持畫面有層次但不雜亂
        for (let i = 0; i < 2; i++) {
            setTimeout(() => {
                this.spawnFishGroup();
            }, i * 500);
        }
    }

    update() {
        if (typeof Net !== 'undefined' && Net.isGuest()) {
            Net.updateGuestFish();
            return;
        }
        // 更新所有魚類
        this.updateFishes();
        
        // 更新魚群
        this.updateFishGroups();
        
        // 處理魚類生成
        this.handleSpawning();
        
        // 更新難度
        this.updateDifficulty();
        
        // 清理死亡的魚
        this.cleanupDeadFishes();
        
        // 更新統計
        this.updateStats();
    }

    updateFishes() {
        for (let i = this.fishes.length - 1; i >= 0; i--) {
            const fish = this.fishes[i];
            fish.update();
            
            // 檢查特殊行為
            const specialResult = fish.specialBehavior();
            if (specialResult) {
                // 如果魚產生了新的魚（如鯨魚），添加到魚群
                if (Array.isArray(specialResult)) {
                    this.fishes.push(...specialResult);
                }
            }
            
            // 移除應該被清理的魚
            if (fish.shouldRemove) {
                this.fishes.splice(i, 1);
            }
        }
    }

    updateFishGroups() {
        for (let i = this.fishGroups.length - 1; i >= 0; i--) {
            const group = this.fishGroups[i];
            group.update();
            
            if (group.shouldRemove) {
                this.fishGroups.splice(i, 1);
            }
        }
    }

    handleSpawning() {
        this.spawnTimer++;
        this.groupSpawnTimer++;
        this.bossSpawnTimer++;
        
        // 常規魚類生成
        if (this.spawnTimer >= this.spawnInterval && this.fishes.length < this.maxFish) {
            this.spawnRandomFish();
            this.spawnTimer = 0;
        }
        
        // 魚群生成
        if (this.groupSpawnTimer >= this.groupSpawnInterval) {
            this.spawnFishGroup();
            this.groupSpawnTimer = 0;
        }
        
        // Boss魚隨機生成
        // 舊的「大王魷魚」BOSS 已停用：BOSS 只由 game.spawnBoss 生成（招財錦鯉王、機甲戰艦、雷霆機甲）
        if (this.bossSpawnTimer >= this.bossSpawnInterval) {
            this.bossSpawnTimer = 0;
            this.bossSpawnInterval = Utils.randomInt(1500, 4200);
        }
    }

    spawnRandomFish() {
        const type = this.getRandomFishType();
        const position = this.getRandomSpawnPosition();
        
        const fish = new Fish(position.x, position.y, type);
        this.configureFishEntry(fish, position);
        this.fishes.push(fish);
        this.totalFishSpawned++;
    }

    spawnFishGroup() {
        // 只讓小魚成群，沿同一路徑游過畫面（直線、V 字或圓陣）
        const groupType = Utils.randomInt(0, 2);
        const fishType = Utils.randomInt(0, 2);
        const fishCount = Utils.randomInt(5, 8);
        const fromLeft = Math.random() < 0.5;
        const startX = fromLeft ? -80 : this.canvas.width + 80;
        const startY = Utils.random(this.canvas.height * 0.18, this.canvas.height * 0.7);
        const endY = Utils.clamp(startY + Utils.random(-160, 160), 80, this.canvas.height - 180);
        const dir = Math.atan2(endY - startY, (fromLeft ? this.canvas.width + 80 : -80) - startX);
        const speed = GAME_CONFIG.FISH_TYPES[fishType].speed * 1.1;
        const ux = Math.cos(dir), uy = Math.sin(dir);
        const spacing = 34 + fishType * 8;
        const amp = Utils.random(0.15, 0.45);
        const freq = Utils.random(0.012, 0.02);

        for (let i = 0; i < fishCount; i++) {
            let back = 0, side = 0;
            if (groupType === 0) { back = i * spacing; }
            else if (groupType === 1) { back = Math.ceil(i / 2) * spacing; side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * spacing * 0.6; }
            else { const a = i / fishCount * Math.PI * 2; back = spacing * 1.4 + Math.cos(a) * spacing * 1.4; side = Math.sin(a) * spacing * 1.4; }
            const fish = new Fish(startX - ux * back - uy * side, startY - uy * back + ux * side, fishType);
            fish.setSwimPath(ux * speed, uy * speed, amp, freq, 0);
            this.fishes.push(fish);
        }
        this.totalFishSpawned += fishCount;
    }

    spawnBossFish() {
        // 選擇BOSS類型魚類索引
        const bossTypeIndices = [];
        GAME_CONFIG.FISH_TYPES.forEach((type, index) => {
            if (type.special === 'boss') {
                bossTypeIndices.push(index);
            }
        });
        
        const bossTypeIndex = bossTypeIndices.length > 0 ? 
            bossTypeIndices[Utils.randomInt(0, bossTypeIndices.length - 1)] : 
            4; // 默認使用鯊魚索引
            
        const position = this.getRandomSpawnPosition();
        
        const boss = new Fish(position.x, position.y, bossTypeIndex);
        boss.isBoss = true;
        boss.health = boss.score * 2; // Boss有更多血量
        boss.maxHealth = boss.health;
        this.configureFishEntry(boss, position);
        
        this.currentBoss = boss;
        this.fishes.push(boss);
        this.totalFishSpawned++;
        
        // Boss出現特效
        if (typeof FX !== 'undefined') FX.bossWarning(boss.name);
    }

    getRandomFishType() {
        // 根據難度調整魚類類型概率
        const fishTypes = GAME_CONFIG.FISH_TYPES;
        const weights = [];
        
        // 為每種魚類分配權重
        fishTypes.forEach((fishType, index) => {
            let weight = 0;
            
            // 普通魚類權重
            if (index <= 5) {
                weight = 50 - index * 8 - this.difficultyLevel;
            }
            // 特殊魚類權重（較低）
            else if (fishType.special) {
                switch (fishType.special) {
                    case 'explosion':
                    case 'freeze':
                    case 'multiplier':
                        weight = 2 + this.difficultyLevel * 0.5;
                        break;
                    case 'boss':
                        weight = 0.5 + this.difficultyLevel * 0.2;
                        break;
                    case 'jackpot':
                        weight = 0.1 + this.difficultyLevel * 0.1;
                        break;
                }
            }
            
            weights.push(Math.max(weight, 0));
        });
        
        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        let random = Math.random() * totalWeight;
        
        for (let i = 0; i < weights.length; i++) {
            random -= weights[i];
            if (random <= 0) {
                return i; // 返回索引而不是對象
            }
        }
        
        return 0; // 默認第一種魚的索引
    }

    getRandomSpawnPosition() {
        const side = Utils.randomInt(0, 3); // 0: 左, 1: 右, 2: 上, 3: 下
        const margin = 50;
        
        switch (side) {
            case 0: // 左側
                return {
                    x: -margin,
                    y: Utils.random(margin, this.canvas.height - margin)
                };
            case 1: // 右側
                return {
                    x: this.canvas.width + margin,
                    y: Utils.random(margin, this.canvas.height - margin)
                };
            case 2: // 上側
                return {
                    x: Utils.random(margin, this.canvas.width - margin),
                    y: -margin
                };
            case 3: // 下側
                return {
                    x: Utils.random(margin, this.canvas.width - margin),
                    y: this.canvas.height + margin
                };
        }
    }

    getRandomPlayfieldPoint() {
        return {
            x: Utils.random(this.canvas.width * 0.18, this.canvas.width * 0.82),
            y: Utils.random(this.canvas.height * 0.22, this.canvas.height * 0.82)
        };
    }

    configureFishEntry(fish, spawnPosition) {
        if (!fish.isBoss) {
            // 一般魚：從一側游進、以緩和弧線穿越畫面、從對側離開
            const W = this.canvas.width, H = this.canvas.height;
            const pad = fish.radius * 1.6 + 30;
            const fromLeft = Math.random() < 0.5;
            fish.x = fromLeft ? -pad : W + pad;
            fish.y = Utils.random(H * 0.12, H * 0.72);
            const endX = fromLeft ? W + pad : -pad;
            const endY = Utils.clamp(fish.y + Utils.random(-220, 220), H * 0.1, H * 0.75);
            const d = Math.hypot(endX - fish.x, endY - fish.y);
            const speed = (fish.speed || 1) * Utils.random(0.9, 1.25);
            fish.setSwimPath((endX - fish.x) / d * speed, (endY - fish.y) / d * speed,
                Utils.random(0.1, 0.5), Utils.random(0.008, 0.02), Math.random() * 6);
            return;
        }
        const target = this.getRandomPlayfieldPoint();
        const dx = target.x - spawnPosition.x;
        const dy = target.y - spawnPosition.y;
        const distance = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const speed = fish.speed || 1;

        fish.vx = (dx / distance) * speed;
        fish.vy = (dy / distance) * speed;
        fish.angle = Utils.getAngle(0, 0, fish.vx, fish.vy);
        fish.centerX = target.x;
        fish.centerY = target.y;
        fish.orbitRadius = Utils.random(45, 95);
        fish.movementType = Math.random() < 0.68 ? 0 : Utils.randomInt(1, 2);
    }

    configureFishGroupEntry(group, spawnPosition) {
        const target = this.getRandomPlayfieldPoint();
        const dx = target.x - spawnPosition.x;
        const dy = target.y - spawnPosition.y;
        group.direction = Math.atan2(dy, dx);

        group.fishes.forEach(fish => {
            this.configureFishEntry(fish, spawnPosition);
        });
    }

    updateDifficulty() {
        this.difficultyTimer++;
        
        if (this.difficultyTimer >= this.difficultyInterval) {
            this.difficultyLevel++;
            this.difficultyTimer = 0;
            
            // 調整生成間隔
            this.spawnInterval = Math.max(45, this.spawnInterval - 6);
            this.groupSpawnInterval = Math.max(260, this.groupSpawnInterval - 24);
            this.bossSpawnInterval = Math.max(900, this.bossSpawnInterval - 60);
            
            // 增加最大魚數量
            this.maxFish = Math.min(25, this.maxFish + 1);
            
            console.log(`難度提升到等級 ${this.difficultyLevel}`);
        }
    }

    cleanupDeadFishes() {
        for (let i = this.fishes.length - 1; i >= 0; i--) {
            const fish = this.fishes[i];
            // 魚死亡後立即移除，不等待動畫完成
            if (fish.isDead) {
                if (typeof FX !== 'undefined') FX.addDying(fish);
                // 更新統計
                this.totalFishKilled++;
                this.fishKilledByType[fish.type]++;
                
                // 如果是Boss魚，清除Boss狀態
                if (fish === this.currentBoss) {
                    this.currentBoss = null;
                }
                
                this.fishes.splice(i, 1);
            }
        }
    }

    updateStats() {
        // 更新魚類統計信息
        // 這裡可以添加更多統計邏輯
    }

    draw(ctx) {
        // 繪製所有魚類
        this.fishes.forEach(fish => {
            fish.draw(ctx);
        });
        
        // 繪製魚群效果
        this.fishGroups.forEach(group => {
            group.draw(ctx);
        });
    }

    drawBossHealthBar(ctx, boss) {
        const barWidth = 100;
        const barHeight = 8;
        const x = boss.x - barWidth / 2;
        const y = boss.y - boss.radius - 20;
        
        // 背景
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(x, y, barWidth, barHeight);
        
        // 血量
        const healthPercent = boss.health / boss.maxHealth;
        const healthWidth = barWidth * healthPercent;
        
        const healthColor = healthPercent > 0.6 ? '#00FF00' : 
                           healthPercent > 0.3 ? '#FFFF00' : '#FF0000';
        
        ctx.fillStyle = healthColor;
        ctx.fillRect(x, y, healthWidth, barHeight);
        
        // 邊框
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, barWidth, barHeight);
    }

    // 碰撞檢測
    checkBulletCollisions(bullets) {
        const collisions = [];
        
        bullets.forEach(bullet => {
            this.fishes.forEach(fish => {
                if (!fish.isDead && !this.isFishOutOfScreen(fish) && bullet.checkCollision(fish)) {
                    // 檢查是否可以擊中這條魚
                    if (bullet.hit(fish)) {
                        collisions.push({ bullet, fish });
                    }
                }
            });
        });
        
        return collisions;
    }

    // 新增：檢查魚是否在螢幕外
    isFishOutOfScreen(fish) {
        const margin = 50; // 增加邊距，確保魚明顯離開螢幕才不能被擊中
        return (
            fish.x + fish.radius < -margin ||
            fish.x - fish.radius > this.canvas.width + margin ||
            fish.y + fish.radius < -margin ||
            fish.y - fish.radius > this.canvas.height + margin
        );
    }

    // 擊中魚類
    // 捕魚機規則：每發子彈押多少（stake），就依魚的倍率決定捕獲機率
    // 捕獲機率 = 回報率 ÷ 倍率，捕到拿「倍率 × 押注」，所以長期平均拿回約 RTP 成
    // 傷害只影響血條外觀，傷害再高也不會更容易捕到
    hitFish(fish, damage, guaranteedKill = false, stake = 0, luck = 1) {
        // 訪客：擊殺由主機判定
        if (typeof Net !== 'undefined' && Net.isGuest()) return Net.guestHit(fish, damage, stake, guaranteedKill ? 3 : luck);
        const miss = { score: 0, coins: 0, killed: false, fish };
        if (!fish || fish.isDead) return miss;

        const odds = this.fishOdds(fish);
        const rtp = GAME_CONFIG.PAYOUT_SYSTEM?.RTP || 0.92;
        const chance = stake > 0 ? Math.min(1, rtp / odds * luck) : 0;
        const killed = guaranteedKill || Math.random() < chance;

        if (killed) {
            fish.die();
            const coinReward = Math.max(1, Math.round(odds * (stake || 0)));
            fish.lastPayoutTier = odds >= 50 ? 'MEGA' : odds >= 20 ? 'SUPER' : odds >= 10 ? 'BIG' : 'NORMAL';
            return { score: fish.score, coins: coinReward, killed: true, fish };
        }

        // 沒捕到：血條往下掉，但永遠留一點，捕獲只看機率
        // 每發扣的血量跟捕獲機率成正比，平均打到該捕的發數時血條剛好見底，不會卡在底部
        if (damage > 0) {
            const floor = Math.max(1, fish.maxHealth * 0.04);
            const drop = fish.maxHealth * Math.max(chance, 0.002) * 0.85;
            fish.health = Math.max(floor, fish.health - drop);
            fish.hitFlash = 8;
        }
        return { score: Math.floor(fish.score * 0.1), coins: 0, killed: false, fish };
    }

    // 魚的倍率：捕到可拿押注的幾倍
    fishOdds(fish) {
        if (fish.isBoss) return fish.odds || GAME_CONFIG.PAYOUT_SYSTEM?.BOSS_ODDS || 200;
        return (GAME_CONFIG.PAYOUT_SYSTEM?.ODDS || [])[fish.type] || 2;
    }

    // 計算金幣獎勵
    calculateCoinReward(fish) {
        const payout = GAME_CONFIG.PAYOUT_SYSTEM || {};
        const typeMultipliers = payout.TYPE_MULTIPLIERS || [];
        const baseMultiplier = payout.BASE_MULTIPLIER || 1;
        const typeMultiplier = typeMultipliers[fish.type] || 2.5;
        const tier = this.pickPayoutTier();
        let coinReward = Math.floor(Math.max(2, fish.score) * baseMultiplier * typeMultiplier * tier.multiplier);

        if (fish.isBoss) {
            coinReward = Math.floor(coinReward * (payout.BOSS_MULTIPLIER || 3));
        }

        const difficultyBonus = 1 + (this.difficultyLevel - 1) * 0.25;
        coinReward = Math.floor(coinReward * difficultyBonus);
        fish.lastPayoutTier = tier.name;

        return coinReward;
    }

    pickPayoutTier() {
        const tiers = GAME_CONFIG.PAYOUT_SYSTEM?.RANDOM_TIERS || [{ name: 'NORMAL', multiplier: 1, weight: 1 }];
        const totalWeight = tiers.reduce((total, tier) => total + tier.weight, 0);
        let roll = Math.random() * totalWeight;

        for (const tier of tiers) {
            roll -= tier.weight;
            if (roll <= 0) return tier;
        }

        return tiers[tiers.length - 1];
    }

    // 獲取最近的魚（用於自動瞄準）
    getClosestFish(x, y, maxDistance = 200) {
        let closestFish = null;
        let closestDistance = maxDistance;
        
        this.fishes.forEach(fish => {
            if (!fish.isDead && !this.isFishOutOfScreen(fish)) {
                const distance = Utils.getDistance(x, y, fish.x, fish.y);
                if (distance < closestDistance) {
                    closestFish = fish;
                    closestDistance = distance;
                }
            }
        });
        
        return closestFish;
    }

    // 獲取指定範圍內的所有魚
    getFishesInRange(x, y, range) {
        return this.fishes.filter(fish => {
            if (fish.isDead || this.isFishOutOfScreen(fish)) return false;
            const distance = Utils.getDistance(x, y, fish.x, fish.y);
            return distance <= range;
        });
    }

    // 獲取統計信息
    getStats() {
        return {
            totalFishSpawned: this.totalFishSpawned,
            totalFishKilled: this.totalFishKilled,
            fishKilledByType: this.fishKilledByType,
            aliveFishCount: this.fishes.filter(f => !f.isDead).length,
            difficultyLevel: this.difficultyLevel,
            currentBoss: this.currentBoss
        };
    }

    // 清理所有魚類
    clearAllFishes() {
        this.fishes = [];
        this.fishGroups = [];
        this.currentBoss = null;
    }

    // 新增：添加BOSS
    addBoss(boss) {
        this.currentBoss = boss;
        this.fishes.push(boss);
    }
    
    // 新增：移除魚類
    removeFish(fish) {
        const index = this.fishes.indexOf(fish);
        if (index > -1) {
            if (fish.isDead && typeof FX !== 'undefined') FX.addDying(fish);
            this.fishes.splice(index, 1);
            
            // 如果是BOSS，清除BOSS狀態
            if (fish === this.currentBoss) {
                this.currentBoss = null;
            }
        }
    }
    
    // 新增：檢查是否有活躍的BOSS
    hasActiveBoss() {
        return this.currentBoss !== null && this.fishes.includes(this.currentBoss);
    }
    
    // 新增：獲取BOSS
    getBoss() {
        return this.currentBoss;
    }
    
    // 新增：生成特殊魚類
    spawnSpecialFish(specialType) {
        const fishTypes = GAME_CONFIG.FISH_TYPES;
        const specialFishIndex = fishTypes.findIndex(type => type.special === specialType);
        
        if (specialFishIndex !== -1) {
            const position = this.getRandomSpawnPosition();
            const fish = new Fish(position.x, position.y, specialFishIndex);
            this.fishes.push(fish);
            return fish;
        }
        
        return null;
    }
    
    // 新增：獲取特定類型的魚類
    getFishesByType(fishType) {
        return this.fishes.filter(fish => fish.type === fishType);
    }
    
    // 新增：獲取特殊魚類
    getSpecialFishes() {
        return this.fishes.filter(fish => fish.special);
    }
    
    // 新增：冰凍所有魚類
    freezeAllFishes(duration) {
        this.fishes.forEach(fish => {
            fish.freeze(duration);
        });
    }
    
    // 新增：解除所有魚類的冰凍狀態
    unfreezeAllFish() {
        this.fishes.forEach(fish => {
            if (fish.unfreeze) {
                fish.unfreeze();
            }
        });
    }
    
    // 新增：獲取範圍內的魚類（用於技能）
    getFishesInRadius(centerX, centerY, radius) {
        return this.fishes.filter(fish => {
            const distance = Utils.getDistance(fish.x, fish.y, centerX, centerY);
            return distance <= radius;
        });
    }

    // 重置管理器
    reset() {
        this.clearAllFishes();
        this.totalFishSpawned = 0;
        this.totalFishKilled = 0;
        this.fishKilledByType = new Array(GAME_CONFIG.FISH_TYPES.length).fill(0);
        this.difficultyLevel = 1;
        this.difficultyTimer = 0;
        this.spawnTimer = 0;
        this.groupSpawnTimer = 0;
        this.bossSpawnTimer = 0;
        this.spawnInterval = 120;
        this.groupSpawnInterval = 600;
        this.bossSpawnInterval = Utils.randomInt(1500, 4200);
        this.maxFish = GAME_CONFIG.MAX_FISH_COUNT;
        
        this.initializeFishes();
    }
}

// 魚群類
class FishGroup {
    constructor(x, y, type, fishType, fishCount) {
        this.x = x;
        this.y = y;
        this.type = type; // 0: 圓形, 1: 直線, 2: V字形
        this.fishType = fishType;
        this.fishCount = fishCount;
        this.fishes = [];
        this.shouldRemove = false;
        
        // 移動參數
        this.speed = 0.5;
        this.direction = Utils.random(0, Math.PI * 2);
        this.formation = this.createFormation();
        
        this.createFishes();
    }

    createFormation() {
        const positions = [];
        
        switch (this.type) {
            case 0: // 圓形
                for (let i = 0; i < this.fishCount; i++) {
                    const angle = (Math.PI * 2 / this.fishCount) * i;
                    const radius = 50;
                    positions.push({
                        x: Math.cos(angle) * radius,
                        y: Math.sin(angle) * radius
                    });
                }
                break;
                
            case 1: // 直線
                for (let i = 0; i < this.fishCount; i++) {
                    positions.push({
                        x: i * 40 - (this.fishCount - 1) * 20,
                        y: 0
                    });
                }
                break;
                
            case 2: // V字形
                for (let i = 0; i < this.fishCount; i++) {
                    const side = i < this.fishCount / 2 ? -1 : 1;
                    const index = i < this.fishCount / 2 ? i : i - Math.floor(this.fishCount / 2);
                    positions.push({
                        x: side * index * 30,
                        y: Math.abs(index) * 20
                    });
                }
                break;
        }
        
        return positions;
    }

    createFishes() {
        for (let i = 0; i < this.fishCount; i++) {
            const formationPos = this.formation[i];
            const fish = new Fish(
                this.x + formationPos.x,
                this.y + formationPos.y,
                this.fishType
            );
            
            // 設置魚群標記
            fish.inGroup = true;
            fish.groupIndex = i;
            fish.groupParent = this;
            
            this.fishes.push(fish);
        }
    }

    update() {
        // 更新魚群中心位置
        this.x += Math.cos(this.direction) * this.speed;
        this.y += Math.sin(this.direction) * this.speed;
        
        // 更新魚群中每條魚的目標位置
        for (let i = 0; i < this.fishes.length; i++) {
            const fish = this.fishes[i];
            if (!fish.isDead) {
                const formationPos = this.formation[i];
                const targetX = this.x + formationPos.x;
                const targetY = this.y + formationPos.y;
                
                // 讓魚游向目標位置
                const dx = targetX - fish.x;
                const dy = targetY - fish.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance > 5) {
                    fish.vx = (dx / distance) * fish.speed;
                    fish.vy = (dy / distance) * fish.speed;
                }
            }
        }
        
        // 檢查魚群是否應該被移除
        const aliveFishes = this.fishes.filter(fish => !fish.isDead);
        if (aliveFishes.length === 0) {
            this.shouldRemove = true;
        }
    }

    draw(ctx) {
        // 繪製魚群連接線（可選）
        if (this.fishes.length > 1) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            
            for (let i = 0; i < this.fishes.length - 1; i++) {
                const fish1 = this.fishes[i];
                const fish2 = this.fishes[i + 1];
                
                if (!fish1.isDead && !fish2.isDead) {
                    ctx.beginPath();
                    ctx.moveTo(fish1.x, fish1.y);
                    ctx.lineTo(fish2.x, fish2.y);
                    ctx.stroke();
                }
            }
            
            ctx.restore();
        }
    }
} 
