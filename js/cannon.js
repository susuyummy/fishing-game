// 炮台類
class Cannon {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.level = 0;
        
        // 調試信息（已移除）
        
        // 確保GAME_CONFIG和CANNON_LEVELS存在
        if (!GAME_CONFIG || !GAME_CONFIG.CANNON_LEVELS) {
            console.error('GAME_CONFIG 或 CANNON_LEVELS 未定義');
            // 使用默認值
            this.levelData = {
                power: 5,
                cost: 1,
                color: '#87CEEB',
                name: '初級炮'
            };
        } else {
            this.levelData = GAME_CONFIG.CANNON_LEVELS[this.level];
        }
        
        // 確保levelData存在
        if (!this.levelData) {
            console.error('炮台等級數據不存在，使用默認值');
            this.levelData = {
                power: 5,
                cost: 1,
                color: '#87CEEB',
                name: '初級炮'
            };
        }
        
        this.power = this.levelData.power;
        this.cost = this.levelData.cost;
        this.color = this.levelData.color;
        
        // 傷害將由賭注決定，不再使用等級系統
        this.basePower = this.power;
        
        // 瞄準相關
        this.targetX = 0;
        this.targetY = 0;
        this.angle = 0;
        this.aimAngle = 0;
        this.aimSpeed = 0.1;
        
        // 發射相關
        this.lastFireTime = 0;
        this.fireRate = 100; // 毫秒 - 大幅提高射擊速度
        this.isReloading = false;
        this.reloadTime = 0;
        
        // 動畫相關
        this.fireAnimation = 0;
        this.recoilAnimation = 0;
        this.glowIntensity = 0;
        
        // 瞄準線
        this.showAimLine = true;
        this.aimLineLength = 200;
        
        // 自動瞄準
        this.autoAim = false;
        this.autoAimTarget = null;
        
        // 特效
        this.muzzleFlash = 0;
        this.barrelHeat = 0;
        
        // 升級效果
        this.upgradeAnimation = 0;
        this.justUpgraded = false;
    }

    update() {
        const currentTime = Date.now();
        
        // 更新瞄準角度
        this.updateAiming();
        
        // 更新動畫
        this.updateAnimations();
        
        // 更新重載狀態
        if (this.isReloading) {
            this.reloadTime += 16; // 假設60fps
            if (this.reloadTime >= this.fireRate) {
                this.isReloading = false;
                this.reloadTime = 0;
            }
        }
        
        // 冷卻炮管熱度
        if (this.barrelHeat > 0) {
            this.barrelHeat -= 0.01;
        }
        
        // 自動瞄準邏輯
        if (this.autoAim && this.autoAimTarget) {
            this.updateAutoAim();
        }
        
        // 升級動畫
        if (this.justUpgraded) {
            this.upgradeAnimation += 0.05;
            if (this.upgradeAnimation >= 1) {
                this.justUpgraded = false;
                this.upgradeAnimation = 0;
            }
        }
    }

    updateAiming() {
        // 平滑瞄準
        const targetAngle = Utils.getAngle(this.x, this.y, this.targetX, this.targetY);
        const angleDiff = targetAngle - this.aimAngle;
        
        // 處理角度環繞
        let adjustedDiff = angleDiff;
        if (adjustedDiff > Math.PI) {
            adjustedDiff -= Math.PI * 2;
        } else if (adjustedDiff < -Math.PI) {
            adjustedDiff += Math.PI * 2;
        }
        
        this.aimAngle += adjustedDiff * this.aimSpeed;
        this.angle = this.aimAngle;
    }

    updateAnimations() {
        // 發射動畫
        if (this.fireAnimation > 0) {
            this.fireAnimation -= 0.1;
        }
        
        // 後坐力動畫
        if (this.recoilAnimation > 0) {
            this.recoilAnimation -= 0.05;
        }
        
        // 槍口閃光
        if (this.muzzleFlash > 0) {
            this.muzzleFlash -= 0.1;
        }
        
        // 發光效果
        this.glowIntensity = Math.sin(Date.now() * 0.003) * 0.5 + 0.5;
    }

    updateAutoAim() {
        if (this.autoAimTarget && !this.autoAimTarget.isDead) {
            // 預測目標位置
            const predictTime = 30; // 幀數
            const predictedX = this.autoAimTarget.x + this.autoAimTarget.vx * predictTime;
            const predictedY = this.autoAimTarget.y + this.autoAimTarget.vy * predictTime;
            
            this.setTarget(predictedX, predictedY);
        } else {
            this.autoAimTarget = null;
            this.autoAim = false;
        }
    }

    setTarget(x, y) {
        this.targetX = x;
        this.targetY = y;
    }

    canFire() {
        return !this.isReloading && Date.now() - this.lastFireTime >= this.fireRate;
    }

    fire() {
        if (!this.canFire()) {
            return null;
        }
        
        this.lastFireTime = Date.now();
        this.isReloading = true;
        this.reloadTime = 0;
        
        // 觸發動畫
        this.fireAnimation = 1;
        this.recoilAnimation = 1;
        this.muzzleFlash = 1;
        this.barrelHeat = Math.min(this.barrelHeat + 0.2, 1);
        
        if (GAME_CONFIG.AUTO_LIGHTNING_MODE) {
            // 閃電模式：發射閃電攻擊
            this.fireLightning();
            return null; // 不產生炮彈
        } else {
            // 傳統模式：發射炮彈
            const barrelLength = 60;
            const barrelX = this.x + Math.cos(this.angle) * barrelLength;
            const barrelY = this.y + Math.sin(this.angle) * barrelLength;
            
            const bullet = new Bullet(barrelX, barrelY, this.angle, this.power, this.level);
            
            // 特效
            Utils.createRipple(barrelX, barrelY);
            Utils.playSound('cannonFire');
            Utils.vibrate(50);
            
            return bullet;
        }
    }

    fireLaser(targetX, targetY) {
        if (!this.canFire()) {
            return null;
        }

        this.setTarget(targetX, targetY);
        this.angle = Utils.getAngle(this.x, this.y, targetX, targetY);
        this.aimAngle = this.angle;
        this.lastFireTime = Date.now();
        this.isReloading = true;
        this.reloadTime = 0;
        this.fireAnimation = 1;
        this.recoilAnimation = 1;
        this.muzzleFlash = 1;
        this.barrelHeat = Math.min(this.barrelHeat + 0.32, 1);

        const barrelLength = 88;
        const muzzle = {
            x: this.x + Math.cos(this.angle) * barrelLength,
            y: this.y + Math.sin(this.angle) * barrelLength
        };

        Utils.createRipple(muzzle.x, muzzle.y);
        Utils.playSound('laserFire');
        Utils.vibrate(70);
        return muzzle;
    }

    // 新增：發射閃電攻擊
    fireLightning() {
        // 創建閃電炮口特效
        this.createLightningMuzzleFlash();
        
        // 觸發閃電攻擊事件
        const event = new CustomEvent('lightningFired', {
            detail: {
                cannonX: this.x,
                cannonY: this.y,
                targetX: this.targetX,
                targetY: this.targetY,
                power: this.power,
                level: this.level
            }
        });
        document.dispatchEvent(event);
        
        // 閃電音效和震動
        Utils.playSound('lightning');
        Utils.vibrate(100);
    }

    // 新增：創建閃電炮口特效
    createLightningMuzzleFlash() {
        const barrelLength = 60;
        const barrelX = this.x + Math.cos(this.angle) * barrelLength;
        const barrelY = this.y + Math.sin(this.angle) * barrelLength;
        
        // 主閃光
        const flash = Utils.createElement('div', 'lightning-muzzle-flash');
        flash.style.position = 'absolute';
        flash.style.left = (barrelX - 40) + 'px';
        flash.style.top = (barrelY - 40) + 'px';
        flash.style.width = '80px';
        flash.style.height = '80px';
        flash.style.background = `radial-gradient(circle, #FFFFFF 0%, #00FFFF 30%, #87CEEB 60%, transparent 100%)`;
        flash.style.borderRadius = '50%';
        flash.style.pointerEvents = 'none';
        flash.style.zIndex = '75';
        flash.style.filter = 'drop-shadow(0 0 30px #00FFFF) brightness(3)';
        flash.style.animation = 'lightningFlash 0.4s ease-out';
        
        document.getElementById('gameArea').appendChild(flash);
        
        setTimeout(() => {
            Utils.removeElement(flash);
        }, 400);
        
        // 創建電弧效果
        this.createElectricArc(barrelX, barrelY);
    }

    // 新增：創建電弧效果
    createElectricArc(centerX, centerY) {
        for (let i = 0; i < 8; i++) {
            const arc = Utils.createElement('div', 'electric-arc');
            const angle = (Math.PI * 2 / 8) * i;
            const length = Utils.random(30, 60);
            const endX = centerX + Math.cos(angle) * length;
            const endY = centerY + Math.sin(angle) * length;
            
            // 創建閃電弧線
            Utils.createChainLightning(centerX, centerY, endX, endY, 0.8, 0);
        }
    }

    upgrade() {
        if (!GAME_CONFIG || !GAME_CONFIG.CANNON_LEVELS) {
            console.error('無法升級：GAME_CONFIG.CANNON_LEVELS 未定義');
            return false;
        }
        
        if (this.level < GAME_CONFIG.CANNON_LEVELS.length - 1) {
            this.level++;
            this.levelData = GAME_CONFIG.CANNON_LEVELS[this.level];
            
            // 確保levelData存在
            if (!this.levelData) {
                console.error('升級失敗：等級數據不存在');
                this.level--; // 回退等級
                return false;
            }
            
            this.power = this.levelData.power;
            this.cost = this.levelData.cost;
            this.color = this.levelData.color;
            
            // 升級效果
            this.justUpgraded = true;
            this.upgradeAnimation = 0;
            
            // 提升性能
            this.fireRate = Math.max(200, this.fireRate - 50);
            this.aimSpeed = Math.min(0.2, this.aimSpeed + 0.02);
            
            Utils.playSound('upgrade');
            Utils.createExplosion(this.x, this.y);
            
            return true;
        }
        return false;
    }

    getUpgradeCost() {
        if (!GAME_CONFIG || !GAME_CONFIG.CANNON_LEVELS) {
            console.error('無法計算升級費用：GAME_CONFIG.CANNON_LEVELS 未定義');
            return 1000; // 返回默認費用
        }
        
        if (this.level < GAME_CONFIG.CANNON_LEVELS.length - 1) {
            const nextLevel = GAME_CONFIG.CANNON_LEVELS[this.level + 1];
            if (!nextLevel || typeof nextLevel.cost === 'undefined') {
                console.error('下一級炮台數據不存在或缺少cost屬性');
                return 1000;
            }
            return nextLevel.cost * 1000;
        }
        return 0;
    }

    canUpgrade(playerScore) {
        return this.level < GAME_CONFIG.CANNON_LEVELS.length - 1 && 
               playerScore >= this.getUpgradeCost();
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        this.drawCabinetTurret(ctx);
        ctx.restore();
    }

    // 依押注決定炮台配色
    getTierColors() {
        const bet = this.power || 1;
        if (bet >= 500) return ['#ffe680', '#ff9d00', '#8a3b00', '255, 190, 40'];
        if (bet >= 100) return ['#ffb3ff', '#c63bff', '#4b0a7a', '220, 90, 255'];
        if (bet >= 20) return ['#b8ffcf', '#18c46a', '#04502a', '60, 255, 150'];
        return ['#d9f6ff', '#3aa8ff', '#08356e', '80, 200, 255'];
    }

    // 美術炮台：底座圓盤 + 依押注換外型（押注 50 以上換金色炮台），炮口朝上的圖整張旋轉
    drawArtTurret(ctx) {
        const imgs = (typeof GameAssets !== 'undefined') ? GameAssets.images : {};
        const base = imgs['art:cannon_base'];
        const gun = (this.power || 1) >= 50 ? imgs['art:cannon_gold'] : imgs['art:cannon_purple'];
        if (!base || !gun) return false;
        const glow = this.getTierColors()[3];
        const recoil = this.recoilAnimation * 10;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(0, 10, 20, 0, 10, 100);
        halo.addColorStop(0, `rgba(${glow}, 0.35)`);
        halo.addColorStop(1, `rgba(${glow}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 10, 100, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.rotate(Date.now() * 0.0004);
        ctx.drawImage(base, -80, -78, 160, 156);
        ctx.restore();

        ctx.save();
        ctx.rotate(this.angle + Math.PI / 2);
        ctx.translate(0, recoil);
        const w = gun === imgs['art:cannon_gold'] ? 150 : 128;
        const h = w * gun.height / gun.width;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(gun, -w / 2, -h * 0.62, w, h);
        ctx.shadowColor = 'transparent';
        if (this.muzzleFlash > 0) {
            ctx.globalCompositeOperation = 'lighter';
            const flash = ctx.createRadialGradient(0, -h * 0.62, 0, 0, -h * 0.62, 50);
            flash.addColorStop(0, `rgba(255,255,255,${this.muzzleFlash})`);
            flash.addColorStop(0.4, `rgba(${glow}, ${this.muzzleFlash * 0.8})`);
            flash.addColorStop(1, `rgba(${glow}, 0)`);
            ctx.fillStyle = flash;
            ctx.beginPath();
            ctx.arc(0, -h * 0.62, 50, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        return true;
    }

    drawCabinetTurret(ctx) {
        if (this.drawArtTurret(ctx)) return;
        const [light, mid, dark, glow] = this.getTierColors();
        const t = Date.now() * 0.003;
        const recoil = this.recoilAnimation * 10;

        // 底座光環
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 96);
        halo.addColorStop(0, `rgba(${glow}, 0.35)`);
        halo.addColorStop(1, `rgba(${glow}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 96, Math.PI, 0);
        ctx.fill();
        ctx.restore();

        // 金屬底座（半圓）
        const baseGrad = ctx.createLinearGradient(0, -64, 0, 30);
        baseGrad.addColorStop(0, '#fff2b3');
        baseGrad.addColorStop(0.35, '#e0a420');
        baseGrad.addColorStop(1, '#5e3500');
        ctx.fillStyle = baseGrad;
        ctx.beginPath();
        ctx.arc(0, 18, 70, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#3b1f00';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 底座內圈
        ctx.fillStyle = '#0b1f3a';
        ctx.beginPath();
        ctx.arc(0, 18, 54, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        // 底座燈珠
        for (let i = 0; i < 9; i++) {
            const a = Math.PI + (i + 0.5) * Math.PI / 9;
            const on = Math.floor(t * 2 + i) % 3 === 0;
            ctx.fillStyle = on ? '#fff6b0' : '#b36b00';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 62, 18 + Math.sin(a) * 62, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // 炮管
        ctx.save();
        ctx.rotate(this.angle + Math.PI / 2);
        ctx.translate(0, recoil);
        const barrelGrad = ctx.createLinearGradient(-20, 0, 20, 0);
        barrelGrad.addColorStop(0, dark);
        barrelGrad.addColorStop(0.3, light);
        barrelGrad.addColorStop(0.55, mid);
        barrelGrad.addColorStop(1, dark);
        ctx.fillStyle = barrelGrad;
        ctx.strokeStyle = '#1c0d00';
        ctx.lineWidth = 2.5;
        // 主管
        ctx.beginPath();
        ctx.moveTo(-17, -4);
        ctx.lineTo(-13, -74);
        ctx.lineTo(13, -74);
        ctx.lineTo(17, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 金色箍環
        [-22, -50].forEach(y => {
            ctx.fillStyle = '#ffd34d';
            ctx.fillRect(-17, y - 5, 34, 8);
            ctx.strokeRect(-17, y - 5, 34, 8);
        });
        // 炮口
        ctx.fillStyle = '#ffd34d';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-19, -88, 38, 16, 5) : ctx.rect(-19, -88, 38, 16);
        ctx.fill();
        ctx.stroke();
        // 能量核心
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const core = ctx.createLinearGradient(0, -80, 0, -10);
        core.addColorStop(0, `rgba(${glow}, ${0.9 + Math.sin(t * 3) * 0.1})`);
        core.addColorStop(1, `rgba(${glow}, 0.1)`);
        ctx.fillStyle = core;
        ctx.fillRect(-5, -80, 10, 70);
        if (this.muzzleFlash > 0) {
            const flash = ctx.createRadialGradient(0, -92, 0, 0, -92, 46);
            flash.addColorStop(0, `rgba(255,255,255,${this.muzzleFlash})`);
            flash.addColorStop(0.4, `rgba(${glow}, ${this.muzzleFlash * 0.8})`);
            flash.addColorStop(1, `rgba(${glow}, 0)`);
            ctx.fillStyle = flash;
            ctx.beginPath();
            ctx.arc(0, -92, 46, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        ctx.restore();

        // 轉塔
        const hub = ctx.createRadialGradient(-8, -6, 4, 0, 0, 30);
        hub.addColorStop(0, light);
        hub.addColorStop(0.5, mid);
        hub.addColorStop(1, dark);
        ctx.fillStyle = hub;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd34d';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.ellipse(-8, -10, 9, 5, -0.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // 新增：繪製連續電擊指示器
    drawContinuousLightningIndicator(ctx) {
        const time = Date.now() * 0.005;
        
        // 電擊光環
        ctx.save();
        ctx.globalAlpha = 0.6 + Math.sin(time) * 0.3;
        ctx.strokeStyle = '#00FFFF';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -time * 20;
        ctx.beginPath();
        ctx.arc(0, 0, 80, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        
        // 電弧環繞效果
        for (let i = 0; i < 6; i++) {
            const angle = (time + i * Math.PI / 3) % (Math.PI * 2);
            const radius = 70;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            
            ctx.save();
            ctx.globalAlpha = 0.4 + Math.sin(time * 2 + i) * 0.2;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        
        // 中心電擊核心
        ctx.save();
        ctx.globalAlpha = 0.8 + Math.sin(time * 3) * 0.2;
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 15);
        gradient.addColorStop(0, '#FFFFFF');
        gradient.addColorStop(0.5, '#00FFFF');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    drawBase(ctx) {
        const time = Date.now() * 0.004;

        ctx.save();
        ctx.shadowColor = '#00E5FF';
        ctx.shadowBlur = 18 + this.glowIntensity * 16;

        const outer = ctx.createRadialGradient(0, 0, 6, 0, 0, 48);
        outer.addColorStop(0, '#FFFFFF');
        outer.addColorStop(0.18, '#7DF9FF');
        outer.addColorStop(0.48, this.color);
        outer.addColorStop(1, '#09142F');
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#FFE87A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0, 255, 255, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -time * 18;
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < 6; i++) {
            const angle = time + i * Math.PI / 3;
            const x = Math.cos(angle) * 30;
            const y = Math.sin(angle) * 30;
            ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#00FFFF';
            ctx.beginPath();
            ctx.arc(x, y, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = '#07111F';
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFD84D';
        ctx.font = 'bold 17px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((this.level + 1).toString(), 0, 1);
        ctx.restore();
    }

    drawBarrel(ctx) {
        ctx.save();
        ctx.rotate(this.angle);
        
        // 後坐力效果
        if (this.recoilAnimation > 0) {
            ctx.translate(-this.recoilAnimation * 10, 0);
        }
        
        ctx.shadowColor = '#00E5FF';
        ctx.shadowBlur = 12 + this.barrelHeat * 18;

        const barrelGradient = ctx.createLinearGradient(0, -16, 0, 16);
        barrelGradient.addColorStop(0, '#F8FBFF');
        barrelGradient.addColorStop(0.18, '#8DDCFF');
        barrelGradient.addColorStop(0.5, this.color);
        barrelGradient.addColorStop(0.82, '#1B2A48');
        barrelGradient.addColorStop(1, '#060914');

        ctx.fillStyle = barrelGradient;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(60, -12);
        ctx.quadraticCurveTo(78, -7, 78, 0);
        ctx.quadraticCurveTo(78, 7, 60, 12);
        ctx.lineTo(0, 15);
        ctx.quadraticCurveTo(-8, 0, 0, -15);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#FFE87A';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // 炮管熱度效果
        if (this.barrelHeat > 0) {
            const heatGradient = ctx.createLinearGradient(10, -14, 75, 14);
            heatGradient.addColorStop(0, `rgba(255, 255, 255, ${this.barrelHeat * 0.1})`);
            heatGradient.addColorStop(0.5, `rgba(0, 255, 255, ${this.barrelHeat * 0.38})`);
            heatGradient.addColorStop(1, `rgba(255, 0, 180, ${this.barrelHeat * 0.18})`);
            
            ctx.fillStyle = heatGradient;
            ctx.beginPath();
            ctx.moveTo(8, -10);
            ctx.lineTo(68, -7);
            ctx.quadraticCurveTo(76, 0, 68, 7);
            ctx.lineTo(8, 10);
            ctx.closePath();
            ctx.fill();
        }

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1;
        for (let i = 14; i < 62; i += 12) {
            ctx.beginPath();
            ctx.moveTo(i, -11);
            ctx.lineTo(i + 5, 11);
            ctx.stroke();
        }
        
        // 炮口
        const muzzleGradient = ctx.createRadialGradient(72, 0, 0, 72, 0, 15);
        muzzleGradient.addColorStop(0, '#FFFFFF');
        muzzleGradient.addColorStop(0.25, '#00FFFF');
        muzzleGradient.addColorStop(0.62, '#183B71');
        muzzleGradient.addColorStop(1, '#050912');
        ctx.fillStyle = muzzleGradient;
        ctx.beginPath();
        ctx.arc(72, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = '#FFE87A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(72, 0, 13, 0, Math.PI * 2);
        ctx.stroke();
        
        // 槍口閃光
        if (this.muzzleFlash > 0) {
            const flashGradient = ctx.createRadialGradient(76, 0, 0, 76, 0, 46);
            flashGradient.addColorStop(0, `rgba(255, 255, 255, ${this.muzzleFlash})`);
            flashGradient.addColorStop(0.35, `rgba(0, 255, 255, ${this.muzzleFlash * 0.75})`);
            flashGradient.addColorStop(1, 'transparent');
            
            ctx.fillStyle = flashGradient;
            ctx.beginPath();
            ctx.arc(76, 0, 46, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
    }

    drawAimLine(ctx) {
        ctx.save();
        ctx.strokeStyle = `rgba(0, 255, 255, 0.38)`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 12]);
        
        const endX = Math.cos(this.angle) * this.aimLineLength;
        const endY = Math.sin(this.angle) * this.aimLineLength;
        
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        
        // 瞄準點
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(endX, endY, 4, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
    }

    drawUpgradeEffect(ctx) {
        const scale = 1 + this.upgradeAnimation * 0.5;
        const alpha = 1 - this.upgradeAnimation;
        
        ctx.save();
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        
        // 升級光環
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 50);
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(0.8, this.color + '80');
        gradient.addColorStop(1, 'transparent');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, 50, 0, Math.PI * 2);
        ctx.fill();
        
        // 星星效果
        for (let i = 0; i < 8; i++) {
            const angle = (Math.PI * 2 / 8) * i + this.upgradeAnimation * Math.PI;
            const x = Math.cos(angle) * 40;
            const y = Math.sin(angle) * 40;
            
            ctx.fillStyle = '#FFD700';
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            this.drawStar(ctx, 5);
            ctx.restore();
        }
        
        ctx.restore();
    }

    drawStar(ctx, size) {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
            const x = Math.cos(angle) * size;
            const y = Math.sin(angle) * size;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
            
            const innerAngle = ((i + 0.5) * Math.PI * 2) / 5 - Math.PI / 2;
            const innerX = Math.cos(innerAngle) * size * 0.5;
            const innerY = Math.sin(innerAngle) * size * 0.5;
            ctx.lineTo(innerX, innerY);
        }
        ctx.closePath();
        ctx.fill();
    }

    setAutoAim(target) {
        this.autoAim = true;
        this.autoAimTarget = target;
    }

    disableAutoAim() {
        this.autoAim = false;
        this.autoAimTarget = null;
    }

    toggleAimLine() {
        this.showAimLine = !this.showAimLine;
    }

    getReloadProgress() {
        if (!this.isReloading) return 1;
        return this.reloadTime / this.fireRate;
    }

    getHeatLevel() {
        return this.barrelHeat;
    }
    
    // 新增：重置射速（用於連發模式結束）
    resetFireRate() {
        this.fireRate = 100; // 恢復默認射速（已大幅提高）
    }
    
    // 新增：設置連發模式
    setRapidFire(enabled) {
        if (enabled) {
            this.fireRate = 50; // 連發模式下射速更快
        } else {
            this.resetFireRate();
        }
    }
    
    // 設置炮台傷害（基於賭注）
    setPower(betAmount) {
        this.power = betAmount;
    }
} 
