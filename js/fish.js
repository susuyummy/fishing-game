// 魚類基礎類
class Fish {
    constructor(x, y, type) {
        this.id = Math.random().toString(36).substr(2, 9); // 唯一ID
        this.x = x;
        this.y = y;
        
        // 處理type參數 - 可能是索引或對象
        if (typeof type === 'number') {
            this.type = type;
            this.typeData = GAME_CONFIG.FISH_TYPES[type];
        } else if (typeof type === 'object' && type !== null) {
            this.typeData = type;
            this.type = GAME_CONFIG.FISH_TYPES.indexOf(type);
        } else {
            // 默認使用第一種魚
            this.type = 0;
            this.typeData = GAME_CONFIG.FISH_TYPES[0];
        }
        
        // 確保typeData存在
        if (!this.typeData) {
            console.warn('魚類類型數據不存在，使用默認值', 'type:', type, 'GAME_CONFIG:', GAME_CONFIG);
            this.typeData = {
                name: '小魚',
                size: 20,
                speed: 1,
                color: '#FFB6C1',
                score: 2,
                health: 1,
                catchRate: 0.8
            };
        }
        
        // 調試信息（已移除）
        
        this.radius = this.typeData.size;
        this.speed = this.typeData.speed;
        this.color = this.typeData.color;
        this.score = this.typeData.score;
        this.name = this.typeData.name;
        this.health = this.typeData.health || 1; // 血量系統
        this.maxHealth = this.health;
        this.catchRate = this.typeData.catchRate || 0.5; // 捕獲率
        this.special = this.typeData.special || null; // 特殊能力
        
        // 移動相關
        this.vx = Utils.random(-this.speed, this.speed);
        this.vy = Utils.random(-this.speed, this.speed);
        this.angle = Utils.getAngle(0, 0, this.vx, this.vy);
        
        // 動畫相關
        this.animationTime = 0;
        this.swimCycle = 0;
        this.isDead = false;
        this.deathAnimation = 0;
        
        // 移動模式
        this.movementType = Utils.randomInt(0, 2); // 0: 直線, 1: 曲線, 2: 圓形
        this.movementTimer = 0;
        this.centerX = x;
        this.centerY = y;
        this.orbitRadius = Utils.random(50, 100);
        this.orbitSpeed = Utils.random(0.01, 0.03);
        
        // 特殊效果
        this.glowIntensity = 0;
        this.glowDirection = 1;
        
        // 邊界檢查
        this.outOfBounds = false;
        this.timeOutOfBounds = 0;
        
        // 新增：生命值系統 - 增加生命值讓魚更耐打
        this.isInvulnerable = false;
        this.invulnerabilityTimer = 0;
        
        // 生成時的特殊效果
        if (this.special) {
            this.glowIntensity = 0.5;
        }
    }

    setSwimPath(vx, vy, amp, freq, phase) {
        this.swimPath = { vx, vy, amp, freq, phase, t: 0, entered: false };
        this.vx = vx;
        this.vy = vy;
        this.angle = Utils.getAngle(0, 0, vx, vy);
    }

    updateSwimPath() {
        const p = this.swimPath;
        p.t++;
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const nx = -p.vy / speed, ny = p.vx / speed;
        const wave = Math.sin(p.t * p.freq + p.phase) * p.amp;
        this.vx = p.vx + nx * wave;
        this.vy = p.vy + ny * wave;
        this.x += this.vx;
        this.y += this.vy;
        this.animationTime += 0.1;
        // 轉向平滑
        const target = Utils.getAngle(0, 0, this.vx, this.vy);
        let diff = target - this.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.angle += diff * 0.15;

        const pad = this.radius * 2 + 80;
        const W = 1280, H = 720;
        const inside = this.x > -10 && this.x < W + 10 && this.y > -10 && this.y < H + 10;
        if (inside) p.entered = true;
        const farOut = this.x < -pad || this.x > W + pad || this.y < -pad || this.y > H + pad;
        if ((p.entered && farOut) || p.t > 6000) this.shouldRemove = true;
    }

    update() {
        if (this.hitFlash > 0) this.hitFlash--;
        if (this.isInvulnerable && --this.invulnerabilityTimer <= 0) {
            this.isInvulnerable = false;
        }

        if (this.swimPath && !this.isDead && !this.fleeing) {
            if (this.isFrozen) {
                this.freezeTimer -= 16;
                if (this.freezeTimer <= 0) this.unfreeze();
                return;
            }
            this.updateSwimPath();
            return;
        }

        // 魚潮：被浪推出畫面 / 魚陣直線游過
        if (this.fleeing || this.tideFish) {
            if (this.fleeing) {
                this.vx = Math.min(this.vx - 0.6, -2);
                this.vy *= 0.9;
            }
            this.x += this.vx;
            this.y += this.vy;
            this.animationTime += this.fleeing ? 0.3 : 0.1;
            this.angle = Utils.getAngle(0, 0, this.vx, this.vy);
            if (this.x < -this.radius * 3 - 60 || this.x > 1280 + this.radius * 3 + 400) this.shouldRemove = true;
            return;
        }

        if (this.isDead) {
            this.updateDeathAnimation();
            return;
        }

        if (this.isFrozen) {
            this.freezeTimer -= 16;
            if (this.freezeTimer <= 0) {
                this.unfreeze();
            }
            this.animationTime += 0.02;
            this.glowIntensity = Math.min(1, this.glowIntensity + 0.03);
            return;
        }

        this.animationTime += 0.1;
        this.swimCycle = Math.sin(this.animationTime * 2) * 0.1;
        this.movementTimer += 0.016; // 假設60fps
        

        // 更新發光效果
        this.glowIntensity += this.glowDirection * 0.02;
        if (this.glowIntensity >= 1) {
            this.glowIntensity = 1;
            this.glowDirection = -1;
        } else if (this.glowIntensity <= 0) {
            this.glowIntensity = 0;
            this.glowDirection = 1;
        }

        // BOSS 出場：先快速游進畫面，到中間一帶再慢下來
        if (this.bossEntering) {
            const dx = this.centerX - this.x, dy = this.centerY - this.y;
            const d = Math.hypot(dx, dy);
            const W = 1280, H = 720, r = this.radius * 0.6;
            const inside = this.x > r && this.x < W - r && this.y > r && this.y < H - r;
            if (d < 30 || (inside && this.bossEnterFrames > 90) || ++this.bossEnterFrames > 600) {
                this.bossEntering = false;
            } else {
                const v = 2.4;
                this.vx = dx / d * v;
                this.vy = dy / d * v;
                this.x += this.vx;
                this.y += this.vy;
                this.angle = Utils.getAngle(0, 0, this.vx, this.vy);
                return;
            }
            const sp = this.speed || 0.3;
            this.vx = dx / (d || 1) * sp;
            this.vy = dy / (d || 1) * sp;
        }

        // 根據移動模式更新位置
        switch (this.movementType) {
            case 0:
                this.updateLinearMovement();
                break;
            case 1:
                this.updateCurvedMovement();
                break;
            case 2:
                this.updateCircularMovement();
                break;
        }

        // 更新角度
        this.angle = Utils.getAngle(0, 0, this.vx, this.vy);

        // 邊界檢查
        this.checkBounds();
    }

    updateLinearMovement() {
        this.x += this.vx;
        this.y += this.vy;
        
        // 偶爾改變方向
        if (Math.random() < 0.001) {
            this.vx += Utils.random(-0.2, 0.2);
            this.vy += Utils.random(-0.2, 0.2);
            this.vx = Utils.clamp(this.vx, -this.speed, this.speed);
            this.vy = Utils.clamp(this.vy, -this.speed, this.speed);
        }
    }

    updateCurvedMovement() {
        // 正弦波移動
        const baseX = this.centerX + this.movementTimer * this.speed * 50;
        const baseY = this.centerY + Math.sin(this.movementTimer * 2) * 100;
        
        this.vx = (baseX - this.x) * 0.02;
        this.vy = (baseY - this.y) * 0.02;
        
        this.x += this.vx;
        this.y += this.vy;
    }

    updateCircularMovement() {
        // 圓形軌道移動
        const targetX = this.centerX + Math.cos(this.movementTimer * this.orbitSpeed) * this.orbitRadius;
        const targetY = this.centerY + Math.sin(this.movementTimer * this.orbitSpeed) * this.orbitRadius;
        
        this.vx = (targetX - this.x) * 0.05;
        this.vy = (targetY - this.y) * 0.05;
        
        this.x += this.vx;
        this.y += this.vy;
    }

    checkBounds() {
        const margin = 50;
        const canvas = document.getElementById('gameCanvas');
        const bounds = {
            left: -margin,
            right: canvas.width + margin,
            top: -margin,
            bottom: canvas.height + margin
        };

        if (this.x < bounds.left || this.x > bounds.right || 
            this.y < bounds.top || this.y > bounds.bottom) {
            
            if (!this.outOfBounds) {
                this.outOfBounds = true;
                this.timeOutOfBounds = 0;
            }
            this.timeOutOfBounds++;
            
            // 如果超出邊界太久，調整方向
            if (this.timeOutOfBounds > 60) { // 1秒 (60fps)
                this.adjustDirection();
                this.timeOutOfBounds = 0;
            }
        } else {
            this.outOfBounds = false;
            this.timeOutOfBounds = 0;
        }
    }

    adjustDirection() {
        const canvas = document.getElementById('gameCanvas');
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        
        // 朝向畫面中心
        const angleToCenter = Utils.getAngle(this.x, this.y, centerX, centerY);
        this.vx = Math.cos(angleToCenter) * this.speed;
        this.vy = Math.sin(angleToCenter) * this.speed;
    }

    draw(ctx) {
        ctx.save();
        
        if (this.isDead) {
            this.drawDeathAnimation(ctx);
        } else {
            this.drawAlive(ctx);
        }
        
        ctx.restore();
    }

    drawAlive(ctx) {
        ctx.translate(this.x, this.y);
        if (typeof GameAssets !== 'undefined' && GameAssets.drawFish(ctx, this)) {
            return;
        }
        ctx.rotate(this.angle);
        ctx.scale(1 + this.swimCycle * 0.08, 1 - this.swimCycle * 0.03);
        
        // 受傷閃爍效果

        if (typeof GameAssets !== 'undefined' && GameAssets.drawFish(ctx, this)) {
            return;
        }
        
        // 發光效果
        if (this.type >= 3) { // 金魚、鯊魚、鯨魚有發光效果
            const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, this.radius * 2);
            gradient.addColorStop(0, this.color);
            gradient.addColorStop(0.5, this.color + '80');
            gradient.addColorStop(1, 'transparent');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius * 2 * this.glowIntensity, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.shadowColor = this.color;
        ctx.shadowBlur = this.special ? 18 : 8;

        // 魚身
        const bodyGradient = ctx.createLinearGradient(-this.radius, -this.radius, this.radius, this.radius);
        bodyGradient.addColorStop(0, '#FFFFFF');
        bodyGradient.addColorStop(0.12, this.color);
        bodyGradient.addColorStop(0.62, this.color);
        bodyGradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
        ctx.fillStyle = bodyGradient;
        ctx.beginPath();
        ctx.ellipse(0, 0, this.radius, this.radius * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = Math.max(1, this.radius * 0.06);
        ctx.stroke();
        
        // 魚尾
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.moveTo(-this.radius * 0.8, 0);
        ctx.quadraticCurveTo(-this.radius * 1.45, -this.radius * (0.48 + this.swimCycle), -this.radius * 1.65, -this.radius * 0.3);
        ctx.lineTo(-this.radius * 1.18, 0);
        ctx.quadraticCurveTo(-this.radius * 1.45, this.radius * (0.48 - this.swimCycle), -this.radius * 1.65, this.radius * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();
        
        // 魚鰭
        ctx.globalAlpha *= 0.85;
        ctx.beginPath();
        ctx.ellipse(this.radius * 0.2, -this.radius * 0.5, 
                   this.radius * 0.3, this.radius * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.beginPath();
        ctx.ellipse(this.radius * 0.2, this.radius * 0.5, 
                   this.radius * 0.3, this.radius * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // 高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(this.radius * 0.15, -this.radius * 0.22, this.radius * 0.46, this.radius * 0.16, -0.12, 0, Math.PI * 2);
        ctx.fill();
        
        // 眼睛
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(this.radius * 0.3, -this.radius * 0.2, this.radius * 0.15, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = 'black';
        ctx.beginPath();
        ctx.arc(this.radius * 0.35, -this.radius * 0.2, this.radius * 0.08, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(this.radius * 0.38, -this.radius * 0.23, this.radius * 0.035, 0, Math.PI * 2);
        ctx.fill();
        
        // 鱗片紋理
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(-this.radius * 0.3 + i * this.radius * 0.3, 0, 
                   this.radius * 0.2, 0, Math.PI * 2);
            ctx.stroke();
        }
        
    }

    drawDeathAnimation(ctx) {
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle + this.deathAnimation);
        ctx.globalAlpha = 1 - this.deathAnimation;
        
        // 死亡時的魚身
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, this.radius, this.radius * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // X標記
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-this.radius * 0.3, -this.radius * 0.3);
        ctx.lineTo(this.radius * 0.3, this.radius * 0.3);
        ctx.moveTo(this.radius * 0.3, -this.radius * 0.3);
        ctx.lineTo(-this.radius * 0.3, this.radius * 0.3);
        ctx.stroke();
    }

    updateDeathAnimation() {
        this.deathAnimation += 0.05;
        this.y += 1; // 下沉效果
        
        if (this.deathAnimation >= 1) {
            this.shouldRemove = true;
        }
    }

    // 修改：受到傷害而不是直接死亡
    takeDamage(damage) {
        if (this.isDead || this.isInvulnerable) return { killed: false, particles: [] };
        
        this.health -= damage;
        
        if (this.health <= 0) {
            return this.die();
        } else {
            // 受傷但未死亡，進入短暫無敵狀態
            this.isInvulnerable = true;
            this.invulnerabilityTimer = 5;
            this.hitFlash = 8; // 大幅縮短無敵時間到約0.08秒
            
            // 創建受傷效果
            const particles = Utils.createParticles(this.x, this.y, 3, this.color);
            return { killed: false, particles: particles };
        }
    }

    die() {
        if (!this.isDead) {
            this.isDead = true;
            
            // 簡化死亡特效，減少性能消耗
            Utils.createScoreFloat(this.x, this.y, this.score);
            
            // 減少粒子數量
            const particles = Utils.createParticles(this.x, this.y, 3, this.color);
            return { killed: true, particles: particles };
        }
        return { killed: false, particles: [] };
    }

    // 檢查是否被子彈擊中
    checkCollision(bullet) {
        return Utils.circleCollision(this, bullet);
    }

    // 獲取魚的價值（基於類型和大小）
    getValue() {
        return this.score;
    }

    // 特殊魚類的特殊行為
    specialBehavior() {
        switch (this.type) {
            case 4: // 鯊魚 - 快速游動
                if (Math.random() < 0.005) {
                    this.speed *= 2;
                    setTimeout(() => {
                        this.speed = this.typeData.speed;
                    }, 1000);
                }
                break;
            case 5: // 鯨魚 - 產生小魚
                if (Math.random() < 0.001) {
                    return this.spawnSmallFish();
                }
                break;
        }
        return null;
    }

    spawnSmallFish() {
        const smallFish = [];
        for (let i = 0; i < 3; i++) {
            const angle = (Math.PI * 2 / 3) * i;
            const distance = this.radius + 30;
            const x = this.x + Math.cos(angle) * distance;
            const y = this.y + Math.sin(angle) * distance;
            smallFish.push(new Fish(x, y, 0)); // 產生小魚
        }
        return smallFish;
    }

    // 觸發連鎖反應
    triggerChainReaction(damage, chainCount = 0, excludeIds = [], allFishes = []) {
        if (chainCount >= GAME_CONFIG.MAX_CHAIN_COUNT) return [];
        
        const chainTargets = [];
        const range = GAME_CONFIG.CHAIN_REACTION_RANGE * (1 - chainCount * 0.2); // 範圍遞減
        const chainDamage = damage * Math.pow(GAME_CONFIG.CHAIN_DAMAGE_DECAY, chainCount);
        
        if (chainDamage < 1) return []; // 傷害太低，停止連鎖
        
        // 找到範圍內的魚 - 減少連鎖目標數量
        const targets = Utils.findChainTargets(
            this.x, this.y, 
            allFishes, 
            range, 
            2, // 減少每次最多連鎖2條魚
            [...excludeIds, this.id]
        );
        
        targets.forEach(target => {
            // 創建閃電特效 - 傳遞連鎖等級
            Utils.createChainLightning(
                this.x, this.y, 
                target.x, target.y, 
                1 - chainCount * 0.1, // 減少強度衰減
                chainCount // 傳遞連鎖等級
            );
            
            // 延遲造成傷害，增加延遲時間避免卡頓
            setTimeout(() => {
                if (!target.isDead) {
                    const killed = this.dealChainDamage(target, chainDamage);
                    if (killed) {
                        chainTargets.push({
                            fish: target,
                            damage: chainDamage,
                            chainCount: chainCount + 1
                        });
                        
                        // 進一步延遲下一級連鎖，避免同時處理
                        setTimeout(() => {
                            const nextChain = target.triggerChainReaction(
                                chainDamage, 
                                chainCount + 1, 
                                [...excludeIds, this.id, target.id],
                                allFishes
                            );
                            chainTargets.push(...nextChain);
                        }, 50); // 額外延遲
                    }
                }
            }, 150 + chainCount * 50); // 增加延遲時間
        });
        
        return chainTargets;
    }

    // 造成連鎖傷害
    dealChainDamage(target, damage) {
        const result = target.takeDamage(damage);
        return result.killed;
    }

    // 冰凍效果
    freeze(duration = 3000) {
        this.isFrozen = true;
        this.freezeTimer = duration;
    }
    
    // 解除冰凍效果
    unfreeze() {
        this.isFrozen = false;
        this.freezeTimer = 0;
    }
    
    // 檢查是否被捕獲（基於捕獲率）
    checkCatch() {
        return Math.random() < this.catchRate;
    }
    
    // 觸發特殊能力
    triggerSpecialAbility() {
        switch (this.special) {
            case 'explosion':
                return { type: 'explosion', radius: 100, damage: this.score };
            case 'freeze':
                return { type: 'freeze', duration: 5000 };
            case 'multiplier':
                return { type: 'multiplier', value: 2 };
            case 'jackpot':
                return { type: 'jackpot', amount: this.score * 10 };
            default:
                return null;
        }
    }

    // 獲取邊界框（用於碰撞檢測）
    getBounds() {
        return {
            x: this.x - this.radius,
            y: this.y - this.radius,
            width: this.radius * 2,
            height: this.radius * 2
        };
    }

    // 檢查是否在螢幕內
    isOnScreen(canvas, margin = 50) {
        return this.x > -this.radius - margin && 
               this.x < canvas.width + this.radius + margin &&
               this.y > -this.radius - margin && 
               this.y < canvas.height + this.radius + margin;
    }
} 
