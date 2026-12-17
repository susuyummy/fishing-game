// 機台風格表現層：素材載入、魚的精靈繪製、音效、金幣/大獎/BOSS/魚潮演出。
// 素材來源與授權見 CREDITS.md。

// 魚種 → 逐格游動序列圖（assets/images/fish2d，每張 24 格、頭朝右的俯視圖，游動時整張旋轉）
const FISH_ART = {
    sprites: {
        neon: { scale: 4.4 },
        flying: { scale: 3.6 },
        koi: { scale: 3.6 },
        lionfish: { scale: 2.6 },
        penguin: { scale: 2.6 },
        lobster: { scale: 3.0 },
        jelly: { scale: 2.8 },
        turtle: { scale: 2.4 },
        squid: { scale: 2.4 },
        phoenix: { scale: 2.6 },
        luckykoi: { scale: 1.7 },
        mecha: { scale: 1.6 },
        thunder: { scale: 1.6 }
    },
    frames: 24,
    byType: ['neon', 'flying', 'koi', 'lionfish', 'penguin', 'lobster', 'jelly', 'turtle', 'squid', 'phoenix'],
    goldTypes: [],
    iceTypes: [],
    bosses: { '招財錦鯉王': 'luckykoi', '機甲戰艦': 'mecha', '雷霆機甲': 'thunder' },
    goldBosses: []
};

const SCENES = ['coral', 'cave', 'bones'];

class GameAssets {
    static images = {};
    static sprites = {};
    static ready = false;
    static started = false;
    static loadPromise = null;
    static scene = 'coral';
    static nextScene = null;
    static sweepX = null;
    static bubbles = [];
    static time = 0;

    static load(onProgress) {
        if (onProgress) this.onProgress = onProgress;
        if (this.loadPromise) {
            if (this.ready && onProgress) onProgress(1);
            return this.loadPromise;
        }
        this.started = true;

        const list = [];
        Object.keys(FISH_ART.sprites).forEach(name => {
            list.push([`fish:${name}`, `assets/images/fish2d/${name}.png`]);
        });
        SCENES.forEach(name => list.push([`bg:${name}`, `assets/images/bg/${name}.jpg`]));
        ['coin', 'bubble_a', 'bubble_b', 'bubble_c'].forEach(name => list.push([`fx:${name}`, `assets/images/fx/${name}.png`]));
        ['cannon_gold', 'cannon_purple', 'cannon_base'].forEach(name => list.push([`art:${name}`, `assets/images/art/${name}.png`]));

        let done = 0;
        const total = list.length;
        this.loadPromise = Promise.all(list.map(([key, src]) => new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
                this.images[key] = img;
                done++;
                if (this.onProgress) this.onProgress(done / total);
                resolve();
            };
            img.onerror = () => {
                console.warn('素材載入失敗', src);
                done++;
                if (this.onProgress) this.onProgress(done / total);
                resolve();
            };
            img.src = src;
        }))).then(() => {
            this.buildSprites();
            this.ready = true;
        });
        return this.loadPromise;
    }

    static tinted(img, color, mode = 'source-atop', alpha = 1) {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = mode;
        g.globalAlpha = alpha;
        g.fillStyle = color;
        g.fillRect(0, 0, c.width, c.height);
        return c;
    }

    static goldVersion(img) {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.filter = 'grayscale(1) brightness(1.7) contrast(1.25)';
        g.drawImage(img, 0, 0);
        g.filter = 'none';
        g.globalCompositeOperation = 'multiply';
        const grad = g.createLinearGradient(0, 0, c.width * 0.6, c.height);
        grad.addColorStop(0, '#fffbe0');
        grad.addColorStop(0.4, '#ffd84a');
        grad.addColorStop(1, '#f0a000');
        g.fillStyle = grad;
        g.fillRect(0, 0, c.width, c.height);
        g.globalCompositeOperation = 'screen';
        g.fillStyle = 'rgba(120, 70, 0, 0.25)';
        g.fillRect(0, 0, c.width, c.height);
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(img, 0, 0);
        return c;
    }

    static buildStrip(img) {
        return {
            img,
            fw: img.width / FISH_ART.frames,
            fh: img.height,
            red: this.tinted(img, 'rgba(255, 40, 40, 1)'),
            ice: this.tinted(img, 'rgba(120, 220, 255, 1)'),
            white: this.tinted(img, '#ffffff'),
            shadow: this.tinted(img, '#001428'),
            gold: this.goldVersion(img)
        };
    }

    static buildSprites() {
        Object.entries(FISH_ART.sprites).forEach(([name, meta]) => {
            const right = this.images[`fish:${name}`];
            if (!right) return;
            const strip = this.buildStrip(right);
            this.sprites[name] = { ...meta, frames: FISH_ART.frames, R: strip, L: strip };
        });
    }

    static spriteKeyFor(fish) {
        if (fish.isBoss && FISH_ART.bosses[fish.name]) return FISH_ART.bosses[fish.name];
        return FISH_ART.byType[fish.type] || 'neon';
    }

    static isGold(fish) {
        return FISH_ART.goldTypes.includes(fish.type) || FISH_ART.goldBosses.includes(fish.name);
    }

    // ---------- 背景 ----------
    static setScene(name) {
        this.scene = name;
    }

    static drawScene(ctx, canvas, name) {
        const img = this.images[`bg:${name}`];
        if (!img) {
            ctx.fillStyle = '#05305f';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            return;
        }
        // 背景緩慢呼吸平移，增加水下感
        const t = this.time;
        const zoom = 1.04 + Math.sin(t * 0.00025) * 0.012;
        const w = canvas.width * zoom;
        const h = canvas.height * zoom;
        const ox = (canvas.width - w) / 2 + Math.sin(t * 0.0003) * 8;
        const oy = (canvas.height - h) / 2 + Math.cos(t * 0.00022) * 5;
        ctx.drawImage(img, ox, oy, w, h);
    }

    static drawBackground(ctx, canvas) {
        this.time = performance.now();
        const t = this.time;

        this.drawScene(ctx, canvas, this.scene);
        if (this.nextScene && this.sweepX !== null) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(this.sweepX, 0, canvas.width - this.sweepX + 2, canvas.height);
            ctx.clip();
            this.drawScene(ctx, canvas, this.nextScene);
            ctx.restore();
        }

        // 水面光束
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) {
            const baseX = canvas.width * (0.08 + i * 0.17) + Math.sin(t * 0.0004 + i * 1.7) * 60;
            const spread = 90 + Math.sin(t * 0.0007 + i) * 30;
            const alpha = 0.05 + (Math.sin(t * 0.0009 + i * 2.1) + 1) * 0.025;
            const grad = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.85);
            grad.addColorStop(0, `rgba(170, 240, 255, ${alpha * 1.6})`);
            grad.addColorStop(1, 'rgba(170, 240, 255, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(baseX - 30, -10);
            ctx.lineTo(baseX + 30, -10);
            ctx.lineTo(baseX + spread + 120, canvas.height * 0.85);
            ctx.lineTo(baseX - spread + 120, canvas.height * 0.85);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // 氣泡
        this.updateBubbles(canvas);
        this.bubbles.forEach(b => {
            const img = this.images[b.key];
            if (!img) return;
            ctx.globalAlpha = b.alpha;
            ctx.drawImage(img, b.x + Math.sin(b.phase) * 6, b.y, b.size, b.size);
        });
        ctx.globalAlpha = 1;

        // 暗角
        const vignette = ctx.createRadialGradient(
            canvas.width / 2, canvas.height * 0.48, canvas.height * 0.35,
            canvas.width / 2, canvas.height * 0.5, canvas.width * 0.72
        );
        vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vignette.addColorStop(1, 'rgba(0, 8, 30, 0.55)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 魚潮浪牆
        if (this.nextScene && this.sweepX !== null) this.drawWaveWall(ctx, canvas, this.sweepX, t);
        return true;
    }

    static updateBubbles(canvas) {
        if (this.bubbles.length < 26 && Math.random() < 0.18) {
            const keys = ['fx:bubble_a', 'fx:bubble_b', 'fx:bubble_c'];
            this.bubbles.push({
                key: keys[Math.floor(Math.random() * 3)],
                x: Math.random() * canvas.width,
                y: canvas.height + 20,
                size: 6 + Math.random() * 16,
                speed: 0.6 + Math.random() * 1.4,
                phase: Math.random() * 6,
                alpha: 0.35 + Math.random() * 0.4
            });
        }
        this.bubbles.forEach(b => {
            b.y -= b.speed;
            b.phase += 0.05;
        });
        this.bubbles = this.bubbles.filter(b => b.y > -30);
    }

    static drawWaveWall(ctx, canvas, x, t) {
        ctx.save();
        // 浪牆主體
        const grad = ctx.createLinearGradient(x - 140, 0, x + 40, 0);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.6, 'rgba(180, 240, 255, 0.55)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x - 140, 0);
        for (let y = 0; y <= canvas.height; y += 20) {
            ctx.lineTo(x + Math.sin(y * 0.035 + t * 0.012) * 18, y);
        }
        ctx.lineTo(x - 140, canvas.height);
        ctx.closePath();
        ctx.fill();
        // 浪花泡沫
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 40; i++) {
            const y = (i * 37 + t * 0.2) % canvas.height;
            const r = 3 + ((i * 13) % 9);
            ctx.beginPath();
            ctx.arc(x + Math.sin(y * 0.035 + t * 0.012) * 18 + ((i * 29) % 40) - 10, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    // ---------- 魚 ----------
    // 呼叫時 ctx 已平移到魚的位置（未旋轉）。opts: { spin, alpha, flash, scale }
    static drawFish(ctx, fish, opts = {}) {
        if (!this.ready) return false;
        const sprite = this.sprites[this.spriteKeyFor(fish)];
        if (!sprite) return false;

        // 俯視圖：直接朝游動方向旋轉，不需要左右翻面
        let rot = fish.angle || 0;
        const strip = sprite.R;
        if (opts.spin) rot += opts.spin;

        const t = fish.animationTime || 0;
        const speed = fish.isFrozen ? 0 : (fish.fleeing ? 3 : 1.4);
        if (fish._frameClock === undefined) fish._frameClock = Math.random() * FISH_ART.frames;
        if (!opts.spin) fish._frameClock += speed * 0.4;
        const frame = Math.floor(fish._frameClock) % FISH_ART.frames;
        const sx = frame * strip.fw;

        const scale = opts.scale || 1;
        const w = fish.radius * sprite.scale * scale * (fish.isBoss ? 1.25 : 1);
        const h = w * strip.fh / strip.fw;
        const gold = this.isGold(fish);
        const base = gold ? strip.gold : strip.img;
        const draw = (src) => ctx.drawImage(src, sx, 0, strip.fw, strip.fh, -w / 2, -h / 2, w, h);

        ctx.save();
        if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
        if ((fish.special || fish.isBoss) && !opts.spin) this.drawAura(ctx, fish, w, gold);

        // 陰影（投在海底）
        ctx.save();
        ctx.translate(w * 0.05 + 10, h * 0.18 + 18);
        ctx.rotate(rot);
        ctx.globalAlpha *= 0.3;
        draw(strip.shadow);
        ctx.restore();

        ctx.rotate(rot);
        draw(base);
        if (FISH_ART.iceTypes.includes(fish.type) && !fish.isFrozen) {
            ctx.globalAlpha = 0.35 + Math.sin(t * 0.8) * 0.1;
            draw(strip.ice);
            ctx.globalAlpha = 1;
        }
        if (fish.isFrozen) {
            ctx.globalAlpha = 0.55;
            draw(strip.ice);
        }
        if (fish.hitFlash > 0) {
            ctx.globalAlpha = Math.min(fish.isBoss || fish.radius > 80 ? 0.35 : 0.6, fish.hitFlash / 8);
            draw(strip.red);
        }
        if (opts.flash) {
            ctx.globalAlpha = opts.flash;
            draw(strip.white);
        }
        ctx.restore();
        return true;
    }

    static drawAura(ctx, fish, w, gold) {
        const t = performance.now() * 0.001;
        const r = w * 0.46;
        const color = gold || fish.isBoss ? '255, 200, 40' : fish.special === 'freeze' ? '120, 220, 255' : '255, 90, 60';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
        glow.addColorStop(0, `rgba(${color}, 0.28)`);
        glow.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(t * 1.2);
        ctx.strokeStyle = `rgba(${color}, 0.7)`;
        ctx.lineWidth = 3;
        ctx.setLineDash([r * 0.32, r * 0.18]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    static paytableRows() {
        const payout = GAME_CONFIG.PAYOUT_SYSTEM || {};
        return GAME_CONFIG.FISH_TYPES.map((type, index) => ({
            name: type.name,
            sprite: FISH_ART.byType[index],
            ice: FISH_ART.iceTypes.includes(index),
            gold: FISH_ART.goldTypes.includes(index),
            value: (payout.ODDS || [])[index] || 2,
            special: type.special
        }));
    }
}

// ---------- 音效 ----------
class SFX {
    static ctx = null;
    static buffers = {};
    static enabled = true;
    static musicEnabled = true;
    static musicNode = null;
    static musicGain = null;
    static lastPlay = {};
    static files = {
        bgm: 'bgm.mp3', bgm_boss: 'bgm_boss.mp3', shoot: 'shoot.mp3', hit: 'hit.mp3', coin: 'coin.mp3', coins: 'coins.mp3',
        bigwin: 'bigwin.mp3', explode: 'explode.mp3', boss: 'boss.mp3', click: 'click.mp3', freeze: 'freeze.ogg', chips: 'chips.mp3'
    };
    static track = 'bgm';
    // 舊程式的音效名稱對應
    static alias = {
        laserFire: 'shoot', cannonFire: 'shoot', lightning: 'shoot', bulletExplosion: 'explode',
        bossSpawn: 'boss', chainReaction: 'explode', upgrade: 'chips', gameOver: 'explode'
    };
    static minGap = { shoot: 70, hit: 60, coin: 45, coins: 120, explode: 120 };

    // 音量 0~1，記在瀏覽器裡（預設 0.4，比以前小聲）
    static volume = (() => {
        const v = parseFloat(localStorage.getItem('fishVolume'));
        return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.4;
    })();

    static setVolume(v) {
        this.volume = Math.min(1, Math.max(0, v));
        localStorage.setItem('fishVolume', String(this.volume));
        if (this.master) this.master.gain.value = this.volume;
    }

    static init() {
        if (this.ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        Object.entries(this.files).forEach(([name, file]) => {
            fetch(`assets/audio/${file}`)
                .then(r => r.arrayBuffer())
                .then(buf => this.ctx.decodeAudioData(buf))
                .then(decoded => {
                    this.buffers[name] = decoded;
                    if (name === this.track && this.wantMusic) this.startMusic();
                })
                .catch(() => {});
        });
    }

    static unlock() {
        this.init();
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    static play(name, volume = 0.5) {
        name = this.alias[name] || name;
        if (!this.enabled || !this.ctx || !this.buffers[name]) return;
        const now = performance.now();
        if (this.minGap[name] && now - (this.lastPlay[name] || 0) < this.minGap[name]) return;
        this.lastPlay[name] = now;
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers[name];
        src.playbackRate.value = name === 'coin' ? 0.95 + Math.random() * 0.15 : 1;
        const gain = this.ctx.createGain();
        gain.gain.value = volume;
        src.connect(gain).connect(this.master);
        src.start();
    }

    static startMusic() {
        this.wantMusic = true;
        const buffer = this.buffers[this.track];
        if (!this.musicEnabled || !this.ctx || !buffer || this.musicNode) return;
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.26;
        this.musicNode = this.ctx.createBufferSource();
        this.musicNode.buffer = buffer;
        this.musicNode.loop = true;
        this.musicNode.connect(this.musicGain).connect(this.master);
        this.musicNode.start();
    }

    // 切換背景音樂（'bgm' 一般、'bgm_boss' BOSS 出場時）
    static setTrack(track) {
        if (this.track === track) return;
        this.track = track;
        if (this.musicNode) {
            this.stopMusic();
            this.startMusic();
        }
    }

    static stopMusic() {
        if (this.musicNode) {
            try { this.musicNode.stop(); } catch (e) { /* 已停止 */ }
            this.musicNode = null;
        }
    }

    static setMusic(on) {
        this.musicEnabled = on;
        if (on) this.startMusic(); else this.stopMusic();
    }
}

// ---------- 表演特效 ----------
class FX {
    static game = null;
    static coins = [];
    static popups = [];
    static dying = [];
    static wheels = [];
    static shake = 0;
    static bigWinTimer = null;

    static attach(game) {
        this.game = game;
    }

    static stage() {
        return document.getElementById('gameArea');
    }

    static balanceTarget() {
        const el = document.getElementById('balancePlate');
        if (!el) return { x: 640, y: 700 };
        let x = el.offsetLeft + 30;
        let y = el.offsetTop + el.offsetHeight / 2;
        let p = el.offsetParent;
        while (p && p.id !== 'gameArea') {
            x += p.offsetLeft;
            y += p.offsetTop;
            p = p.offsetParent;
        }
        return { x, y };
    }

    static addDying(fish) {
        if (fish._fxDying) return;
        fish._fxDying = true;
        if (typeof Net !== 'undefined') Net.noteDeath(fish);
        this.dying.push({ fish, t: 0, x: fish.x, y: fish.y });
        if (fish.isBoss || fish.type >= 8) this.shake = Math.max(this.shake, 14);
    }

    // 捕獲獎勵：金幣噴發 + 數字 + （大額）賞金盤 / 大獎畫面
    static reward(x, y, amount, opts = {}) {
        if (!amount || amount <= 0) return;
        const bet = Math.max(1, this.game ? this.game.currentBet : 1);
        const ratio = amount / bet;
        const count = Utils.clamp(Math.round(Math.sqrt(amount) * 0.9), 3, opts.big ? 40 : 22);
        this.coinBurst(x, y, count);
        const size = amount >= 1000 ? 44 : amount >= 200 ? 36 : 28;
        this.popup(x, y - 20, '+' + Utils.formatNumber(amount), size);

        const big = amount >= Math.max(600, bet * 60) || opts.big;
        if (big) {
            this.bigWin(amount, opts.title);
        } else if (amount >= Math.max(150, bet * 18)) {
            this.prizeWheel(amount);
            SFX.play('coins', 0.6);
        } else {
            SFX.play('coins', 0.35);
        }
        if (ratio > 0) this.pulseBalance();
    }

    static coinBurst(x, y, count) {
        const target = this.balanceTarget();
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 2 + Math.random() * 5;
            this.coins.push({
                x, y,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp - 3,
                t: 0,
                delay: i * 2,
                hold: 26 + Math.random() * 14,
                spin: Math.random() * Math.PI,
                size: 22 + Math.random() * 10,
                tx: target.x + (Math.random() - 0.5) * 30,
                ty: target.y,
                fly: null
            });
        }
    }

    static popup(x, y, text, size = 30, color = 'gold') {
        this.popups.push({ x, y, text, size, color, t: 0 });
    }

    static prizeWheel(amount) {
        const target = this.balanceTarget();
        this.wheels.push({ x: target.x - 150, y: target.y - 110, amount, t: 0 });
    }

    static pulseBalance() {
        const el = document.getElementById('balancePlate');
        if (!el) return;
        el.classList.remove('pulse');
        void el.offsetWidth;
        el.classList.add('pulse');
    }

    static bigWin(amount, title) {
        const box = document.getElementById('bigWin');
        if (!box) return;
        const bet = Math.max(1, this.game ? this.game.currentBet : 1);
        const ratio = amount / bet;
        let t1 = 'BIG WIN', t2 = '大獎';
        if (ratio >= 400 || amount >= 8000) { t1 = 'MEGA WIN'; t2 = '巨獎'; }
        else if (ratio >= 150 || amount >= 3000) { t1 = 'SUPER WIN'; t2 = '超級大獎'; }
        if (title) { t1 = title[0]; t2 = title[1]; }
        document.getElementById('bigWinTitle').textContent = t1;
        document.getElementById('bigWinSub').textContent = t2;
        const amountEl = document.getElementById('bigWinAmount');
        box.classList.remove('hidden');
        box.classList.remove('show');
        void box.offsetWidth;
        box.classList.add('show');
        SFX.play('bigwin', 0.8);
        SFX.play('coins', 0.8);

        const start = performance.now();
        const dur = 1800;
        clearInterval(this.bigWinTimer);
        this.bigWinTimer = setInterval(() => {
            const p = Math.min(1, (performance.now() - start) / dur);
            amountEl.textContent = Utils.formatNumber(Math.floor(amount * (1 - Math.pow(1 - p, 3))));
            if (Math.random() < 0.5) this.coinRain(3);
            if (p >= 1) clearInterval(this.bigWinTimer);
        }, 50);
        clearTimeout(this.bigWinHide);
        const hide = () => {
            box.classList.remove('show');
            box.classList.add('hidden');
            clearInterval(this.bigWinTimer);
            amountEl.textContent = Utils.formatNumber(amount);
        };
        this.bigWinHide = setTimeout(hide, 3400);
        box.onclick = hide;
    }

    static coinRain(n) {
        const target = this.balanceTarget();
        for (let i = 0; i < n; i++) {
            this.coins.push({
                x: 200 + Math.random() * 880, y: -30,
                vx: (Math.random() - 0.5) * 2, vy: 3 + Math.random() * 4,
                t: 0, delay: 0, hold: 50 + Math.random() * 30,
                spin: Math.random() * 6, size: 26 + Math.random() * 14,
                tx: target.x, ty: target.y, fly: null, rain: true
            });
        }
    }

    // BOSS 出場：暗場、光圈、BOSS 放大登場、美術標題底圖
    static bossWarning(name) {
        const box = document.getElementById('bossWarning');
        if (!box) return;
        const splat = { '招財錦鯉王': 'red', '機甲戰艦': 'blue', '雷霆機甲': 'purple' }[name] || 'purple';
        document.getElementById('bossWarningName').textContent = name;
        document.getElementById('bossIntroSplat').src = `assets/images/art/boss_splat_${splat}.png`;
        const key = FISH_ART.bosses[name];
        const fishEl = document.getElementById('bossIntroFish');
        const sprite = key && GameAssets.sprites[key];
        if (sprite && sprite.R) {
            const frames = sprite.frames || 24;
            const ratio = sprite.R.fw / sprite.R.fh;
            const w = Math.min(560, 300 * ratio);
            fishEl.style.width = `${w}px`;
            fishEl.style.height = `${w / ratio}px`;
            fishEl.style.backgroundImage = `url('assets/images/fish2d/${key}.png')`;
            fishEl.style.backgroundSize = `${frames * 100}% 100%`;
            fishEl.style.animationTimingFunction = `cubic-bezier(.2, 1.4, .4, 1), steps(${frames})`;
            fishEl.style.display = '';
        } else {
            fishEl.style.display = 'none';
        }
        box.classList.remove('hidden', 'show');
        void box.offsetWidth;
        box.classList.add('show');
        SFX.play('boss', 0.8);
        clearTimeout(this.bossHide);
        this.bossHide = setTimeout(() => box.classList.add('hidden'), 3400);
    }

    static banner(id, ms = 2200) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('hidden', 'show');
        void el.offsetWidth;
        el.classList.add('show');
        setTimeout(() => el.classList.add('hidden'), ms);
    }

    static update() {
        // 死亡中的魚
        this.dying.forEach(d => d.t++);
        this.dying = this.dying.filter(d => d.t < 46);

        // 金幣
        this.coins.forEach(c => {
            if (c.delay > 0) { c.delay--; return; }
            c.t++;
            c.spin += 0.25;
            if (!c.fly) {
                c.x += c.vx;
                c.y += c.vy;
                c.vx *= 0.93;
                c.vy = c.vy * 0.93 + (c.rain ? 0.25 : 0.12);
                if (c.t > c.hold) c.fly = { sx: c.x, sy: c.y, p: 0 };
            } else {
                c.fly.p += 0.045;
                const e = c.fly.p * c.fly.p;
                const midX = (c.fly.sx + c.tx) / 2;
                const midY = Math.min(c.fly.sy, c.ty) - 80;
                const u = 1 - c.fly.p;
                c.x = u * u * c.fly.sx + 2 * u * c.fly.p * midX + e * c.tx;
                c.y = u * u * c.fly.sy + 2 * u * c.fly.p * midY + e * c.ty;
                if (c.fly.p >= 1) {
                    c.done = true;
                    SFX.play('coin', 0.25);
                }
            }
        });
        this.coins = this.coins.filter(c => !c.done);
        if (this.coins.length > 260) this.coins.splice(0, this.coins.length - 260);

        this.popups.forEach(p => p.t++);
        this.popups = this.popups.filter(p => p.t < 70);
        this.wheels.forEach(w => w.t++);
        this.wheels = this.wheels.filter(w => w.t < 130);
        this.shake *= 0.88;
    }

    static drawDying(ctx) {
        this.dying.forEach(d => {
            const p = d.t / 46;
            ctx.save();
            ctx.translate(d.x, d.y);
            const flash = d.t < 18 ? (Math.floor(d.t / 3) % 2 ? 0.85 : 0.15) : 0;
            GameAssets.drawFish(ctx, d.fish, {
                spin: p * Math.PI * 3,
                alpha: p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4,
                flash,
                scale: 1 + Math.sin(p * Math.PI) * 0.15
            });
            ctx.restore();
        });
    }

    static drawCoin(ctx, x, y, size, spin) {
        const img = GameAssets.images['fx:coin'];
        const sx = Math.max(0.12, Math.abs(Math.cos(spin)));
        if (img) {
            ctx.drawImage(img, x - size * sx / 2, y - size / 2, size * sx, size);
        } else {
            ctx.fillStyle = '#ffcc33';
            ctx.beginPath();
            ctx.ellipse(x, y, size * sx / 2, size / 2, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    static drawOverlay(ctx) {
        // 賞金盤
        this.wheels.forEach(w => {
            const appear = Math.min(1, w.t / 12);
            const fade = w.t > 110 ? 1 - (w.t - 110) / 20 : 1;
            const r = 62 * (0.6 + appear * 0.4);
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.translate(w.x, w.y);
            ctx.save();
            ctx.rotate(w.t * 0.08);
            const grad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
            grad.addColorStop(0, '#fff7c2');
            grad.addColorStop(0.55, '#ffbf1f');
            grad.addColorStop(1, '#a35a00');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff1a8';
            ctx.lineWidth = 3;
            for (let i = 0; i < 16; i++) {
                ctx.rotate(Math.PI / 8);
                ctx.beginPath();
                ctx.moveTo(r * 0.72, 0);
                ctx.lineTo(r * 0.95, 0);
                ctx.stroke();
            }
            ctx.restore();
            ctx.fillStyle = 'rgba(80, 20, 0, 0.75)';
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
            ctx.fill();
            this.goldText(ctx, Utils.formatNumber(w.amount), 0, 2, w.amount >= 10000 ? 22 : 28);
            ctx.restore();
        });

        // 金幣
        this.coins.forEach(c => {
            if (c.delay > 0) return;
            this.drawCoin(ctx, c.x, c.y, c.size, c.spin);
        });

        // 數字
        this.popups.forEach(p => {
            const t = p.t;
            const s = t < 8 ? 0.4 + t / 8 * 0.9 : t < 14 ? 1.3 - (t - 8) / 6 * 0.3 : 1;
            const alpha = t > 50 ? 1 - (t - 50) / 20 : 1;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(p.x, p.y - Math.max(0, t - 14) * 0.7);
            ctx.scale(s, s);
            this.goldText(ctx, p.text, 0, 0, p.size, p.color);
            ctx.restore();
        });
    }

    static goldText(ctx, text, x, y, size, color = 'gold') {
        ctx.font = `900 ${size}px "Arial Black", "Microsoft JhengHei", "PingFang TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, size * 0.2);
        ctx.strokeStyle = color === 'gold' ? '#5a2300' : '#002a55';
        ctx.strokeText(text, x, y);
        const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
        if (color === 'gold') {
            g.addColorStop(0, '#fffbe0');
            g.addColorStop(0.45, '#ffd84a');
            g.addColorStop(1, '#ff9100');
        } else {
            g.addColorStop(0, '#ffffff');
            g.addColorStop(1, '#7fe3ff');
        }
        ctx.fillStyle = g;
        ctx.fillText(text, x, y);
    }

    // 鎖定準星
    static drawLock(ctx, fish) {
        if (!fish || fish.isDead) return;
        const t = performance.now() * 0.004;
        const r = Math.max(34, Math.min(110, fish.radius * 1.15));
        ctx.save();
        ctx.translate(fish.x, fish.y);
        ctx.strokeStyle = 'rgba(255, 70, 70, 0.95)';
        ctx.lineWidth = 3;
        ctx.shadowColor = 'rgba(255, 40, 40, 0.9)';
        ctx.shadowBlur = 10;
        ctx.rotate(t);
        for (let i = 0; i < 4; i++) {
            ctx.rotate(Math.PI / 2);
            ctx.beginPath();
            ctx.arc(0, 0, r, -0.45, 0.45);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(r + 6, 0);
            ctx.lineTo(r - 10, 0);
            ctx.stroke();
        }
        ctx.restore();
    }
}
